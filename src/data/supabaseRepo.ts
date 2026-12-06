/**
 * Supabase 읽기·쓰기 (동해온)
 *
 * 화면(UI)은 `src/types.ts`의 모양만 알고, 서버 행(row) ↔ 화면 모델 변환은 모두 여기서 한다.
 * 권한은 서버 RLS가 최종 판정한다 — 여기서 하는 검사는 "화면을 다르게 보여 주기 위한" 보조일 뿐이다.
 */

import type { RealtimeChannel } from '@supabase/supabase-js';

import { requireSupabase, supabase, type StudentNumber } from '../lib/supabase';
import { extractAllergens } from './allergens';
import { buildDishItems } from './meals';
import { sanitizeGrades } from '../utils/audience';
import type { StoredSchoolFile } from './attachments';
import { normalizeSourceUrl, readSourceLinkUrl, safeSourceUrl, sourceLinkPayload } from './newsletterSource';
import { clearPendingRegistration, loadPendingRegistration } from './pendingRegistration';
import type {
  AcademicEvent,
  Assignment,
  ChatMessage,
  ChatRole,
  ChecklistItem,
  ClassTimetable,
  ExamScope,
  Meal,
  Newsletter,
  NoticeAttachment,
  NoticeCategory,
  PrincipalMessage,
  QaItem,
  SchoolNotice,
  TimetableChangeKind,
  TimetableSlot,
  TimetableOverride,
  Weekday,
} from '../types';

/* ------------------------------------------------------------------ *
 * 서버 행 타입 (0001·0002 스키마)
 * ------------------------------------------------------------------ */

export type AppRole = 'principal' | 'vice_principal' | 'homeroom_teacher' | 'subject_teacher' | 'student' | 'parent';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface ProfileRow {
  id: string;
  school_id: string | null;
  role: AppRole;
  display_name: string;
  grade: number | null;
  class_no: number | null;
  student_seq: number | null;
  subject: string | null;
  requested_class_id: string | null;
  status: ApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  can_manage_timetable: boolean;
  created_at: string;
  updated_at: string;
}

export interface MembershipRow {
  id: string;
  school_id: string;
  class_id: string | null;
  profile_id: string;
  role: AppRole;
  status: ApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  created_at: string;
}

export interface ClassRow {
  id: string;
  school_id: string;
  academic_year: number;
  semester: number;
  grade: number;
  class_no: number;
  label: string | null;
  homeroom_teacher_id: string | null;
}

export interface SchoolRow {
  id: string;
  name: string;
  region: string | null;
  office_code: string | null;
  school_code: string | null;
}

interface NoticeRow {
  id: string;
  school_id: string;
  class_id: string | null;
  scope: 'school' | 'class';
  category: string;
  title: string;
  body: string;
  attachments: unknown;
  is_pinned: boolean;
  published_at: string | null;
  author_id: string | null;
  created_at: string;
  /** 0005 이후 — 없으면 undefined */
  target_grades?: number[] | null;
  apply_deadline?: string | null;
  apply_method?: string | null;
}

interface PrincipalMessageRow {
  id: string;
  school_id: string;
  title: string;
  body: string;
  author_name: string;
  published_on: string;
  published_at: string | null;
  is_active: boolean;
}

interface AssessmentRow {
  id: string;
  class_id: string;
  subject: string;
  kind: string;
  title: string;
  description: string;
  due_date: string | null;
  created_at: string;
}

interface ExamScopeRow {
  id: string;
  class_id: string;
  exam_name: string;
  subject: string;
  scope: string;
  exam_date: string | null;
  created_at: string;
}

interface TimetableOverrideRow {
  id: string;
  class_id: string;
  date: string;
  period: number;
  kind: TimetableChangeKind;
  subject: string | null;
  teacher_name: string | null;
  room: string | null;
  note: string | null;
  author_id: string | null;
  created_at: string;
}

interface MessageRow {
  id: string;
  class_id: string;
  author_id: string;
  body: string;
  created_at: string;
  deleted_at: string | null;
  profiles?: { display_name: string | null; role: AppRole | null } | null;
}

interface TeacherProfileRow {
  id: string;
  display_name: string;
  subject: string | null;
  role: AppRole;
  status: ApprovalStatus;
  can_manage_timetable: boolean;
}

/* ------------------------------------------------------------------ *
 * 공통 유틸
 * ------------------------------------------------------------------ */

function unwrap<T>(result: { data: T | null; error: unknown }): T {
  if (result.error) throw result.error;
  // select는 배열, single은 객체 — null은 호출 쪽에서 다룬다
  return result.data as T;
}

const NOTICE_CATEGORIES: NoticeCategory[] = ['학사', '행사', '안전', '일반'];

function toNoticeCategory(value: string): NoticeCategory {
  return (NOTICE_CATEGORIES as string[]).includes(value) ? (value as NoticeCategory) : '일반';
}

function isoDate(value: string | null | undefined): string {
  if (!value) return '';
  return value.slice(0, 10);
}

function ddayFromDate(date: string): number {
  if (!date) return 0;
  const target = new Date(`${date}T00:00:00`);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

function timeFromTimestamp(value: string): string {
  const date = new Date(value);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function weekdayFromDate(value: string): Weekday | null {
  const day = new Date(`${value}T00:00:00`).getDay();
  const map: Record<number, Weekday> = { 1: 'mon', 2: 'tue', 3: 'wed', 4: 'thu', 5: 'fri' };
  return map[day] ?? null;
}

/** jsonb 첨부 → 화면 첨부 (형식이 다르면 버린다) */
function toAttachments(value: unknown): NoticeAttachment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item, index) => {
    if (!item || typeof item !== 'object') return [];
    const record = item as Record<string, unknown>;
    const name = typeof record.name === 'string' ? record.name : null;
    if (!name) return [];
    const format = record.format === 'HWP' ? 'HWP' : 'PDF';
    const sizeLabel = typeof record.sizeLabel === 'string' ? record.sizeLabel : '';
    const path = typeof record.path === 'string' && record.path.length > 0 ? record.path : undefined;
    return [{ id: typeof record.id === 'string' ? record.id : `att-${index}`, name, format, sizeLabel, path }];
  });
}

/* ------------------------------------------------------------------ *
 * 세션 · 프로필
 * ------------------------------------------------------------------ */

export async function fetchProfile(userId: string): Promise<ProfileRow | null> {
  const { data, error } = await requireSupabase()
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (error) throw error;
  return (data as ProfileRow | null) ?? null;
}

export async function fetchMemberships(userId: string): Promise<MembershipRow[]> {
  const { data, error } = await requireSupabase()
    .from('memberships')
    .select('*')
    .eq('profile_id', userId)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return (data as MembershipRow[] | null) ?? [];
}

export async function fetchClass(classId: string): Promise<ClassRow | null> {
  const { data, error } = await requireSupabase().from('classes').select('*').eq('id', classId).maybeSingle();
  if (error) throw error;
  return (data as ClassRow | null) ?? null;
}

export async function fetchSchool(schoolId: string): Promise<SchoolRow | null> {
  const { data, error } = await requireSupabase().from('schools').select('*').eq('id', schoolId).maybeSingle();
  if (error) throw error;
  return (data as SchoolRow | null) ?? null;
}

/** 교사·관리자가 열람·관리할 수 있는 반 목록 (RLS가 걸러 준다) */
export async function fetchVisibleClasses(): Promise<ClassRow[]> {
  const { data, error } = await requireSupabase()
    .from('classes')
    .select('*')
    .order('grade', { ascending: true })
    .order('class_no', { ascending: true });
  if (error) throw error;
  return (data as ClassRow[] | null) ?? [];
}

export function classLabel(row: ClassRow): string {
  return row.label ?? `${row.grade}학년 ${row.class_no}반`;
}

/* ------------------------------------------------------------------ *
 * 가입 · 승인
 * ------------------------------------------------------------------ */

export interface StudentRegistrationInput {
  name: string;
  studentNumber: StudentNumber;
  email: string;
  userId: string;
}

/**
 * 가입 직후 프로필 + 소속(pending)을 만든다.
 * 1) 학교 ID·반을 클라이언트에서 알 수 있으면 0001 RLS 그대로 직접 insert
 *    (`profiles_insert_self` / `memberships_insert_self`)
 * 2) 아니면 `0003`의 `register_student` RPC가 학교 코드로 학교·반을 찾아 원자적으로 만든다
 */
export async function registerStudent(input: StudentRegistrationInput): Promise<ProfileRow> {
  const client = requireSupabase();
  const { name, studentNumber, userId } = input;

  const direct = await tryDirectStudentRegistration(input).catch((error) => ({ error }));
  if ('profile' in direct) return direct.profile;

  const { data, error } = await client.rpc('register_student', {
    p_school_code: null,
    p_grade: studentNumber.grade,
    p_class_no: studentNumber.classNo,
    p_student_seq: studentNumber.studentSeq,
    p_display_name: name,
  });

  if (!error && data) {
    const profile = Array.isArray(data) ? data[0] : data;
    return profile as ProfileRow;
  }

  // RPC도 없고 직접 insert도 안 되면, 왜 안 됐는지 알려 준다.
  const directMessage = 'error' in direct ? String((direct.error as { message?: string })?.message ?? '') : '';
  throw Object.assign(new Error(`가입 정보를 저장하지 못했어요. ${directMessage}`.trim()), {
    code: error?.code,
    message: error?.message ?? directMessage,
    cause: error ?? ('error' in direct ? direct.error : undefined),
  });
}

async function tryDirectStudentRegistration(
  input: StudentRegistrationInput,
): Promise<{ profile: ProfileRow }> {
  const client = requireSupabase();
  const { name, studentNumber, userId } = input;

  // 학교 ID는 환경변수로 줄 수 있다 (EXPO_PUBLIC_SCHOOL_ID). 없으면 RPC 경로를 쓴다.
  const schoolId = (process.env.EXPO_PUBLIC_SCHOOL_ID ?? '').trim();
  if (!schoolId) throw new Error('direct registration disabled (no school id)');

  const { data: classRows, error: classError } = await client
    .from('classes')
    .select('*')
    .eq('school_id', schoolId)
    .eq('grade', studentNumber.grade)
    .eq('class_no', studentNumber.classNo)
    .order('academic_year', { ascending: false })
    .order('semester', { ascending: false })
    .limit(1);
  if (classError) throw classError;
  const cls = (classRows as ClassRow[] | null)?.[0];
  if (!cls) throw new Error('class not found');

  const profilePayload = {
    id: userId,
    school_id: schoolId,
    role: 'student' as const,
    status: 'pending' as const,
    display_name: name,
    grade: studentNumber.grade,
    class_no: studentNumber.classNo,
    student_seq: studentNumber.studentSeq,
    requested_class_id: cls.id,
    approved_by: null,
  };

  const { data: profileData, error: profileError } = await client
    .from('profiles')
    .insert(profilePayload)
    .select('*')
    .single();
  if (profileError) throw profileError;

  const { error: membershipError } = await client.from('memberships').insert({
    school_id: schoolId,
    class_id: cls.id,
    profile_id: userId,
    role: 'student' as const,
    status: 'pending' as const,
  });
  if (membershipError) {
    // 프로필만 남으면 RLS상 어차피 반 데이터를 볼 수 없지만, 다음 로그인 때 다시 시도할 수 있게 알린다.
    throw membershipError;
  }

  return { profile: profileData as ProfileRow };
}

/** 이메일 확인 후 첫 로그인 때, 아직 프로필이 없으면 저장해 둔 가입 정보로 등록한다 */
export async function completePendingRegistration(userId: string, email?: string | null): Promise<ProfileRow | null> {
  const existing = await fetchProfile(userId);
  if (existing) return existing;
  const pending = await loadPendingRegistration();
  if (!pending) return null;
  // 다른 계정(예: 관리자가 만든 계정)으로 로그인했을 때 엉뚱한 가입을 만들지 않는다.
  if (email && pending.email.toLowerCase() !== email.toLowerCase()) return null;
  if (pending.kind === 'student') {
    await registerStudent({ userId, name: pending.name, studentNumber: pending.studentNumber, email: pending.email });
  } else if (pending.kind === 'parent') {
    await registerParent({
      userId,
      name: pending.name,
      email: pending.email,
      childGrade: pending.childGrade,
      childClassNo: pending.childClassNo,
      relationship: pending.relationship,
    });
  } else {
    await registerTeacher({ userId, name: pending.name, subject: pending.subject, email: pending.email });
  }
  await clearPendingRegistration();
  return fetchProfile(userId);
}

export interface TeacherRegistrationInput {
  name: string;
  subject: string;
  email: string;
  userId: string;
}

/** 교사 자가 가입 — 승인 대기(pending) 교과 교사 프로필을 만든다. 승인은 교장·교감 몫. */
export async function registerTeacher(input: TeacherRegistrationInput): Promise<ProfileRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('register_teacher', {
    p_school_code: null,
    p_display_name: input.name,
    p_subject: input.subject,
  });
  if (error) throw error;
  const profile = Array.isArray(data) ? data[0] : data;
  return profile as ProfileRow;
}

export interface PendingStudentItem {
  membershipId: string;
  profileId: string;
  name: string;
  classLabel: string;
  grade: number | null;
  classNo: number | null;
  studentSeq: number | null;
  requestedAt: string;
}

export interface PendingParentItem {
  profileId: string;
  name: string;
  requestedClassId: string | null;
  classLabel: string;
  requestedAt: string;
}

export interface ClassStudentOption {
  profileId: string;
  name: string;
  classId: string;
  classLabel: string;
  studentSeq: number | null;
}

export interface OpenMessageReport {
  id: string;
  messageId: string;
  reason: string;
  detail: string | null;
  createdAt: string;
  body: string | null;
  roomId: string | null;
}

/**
 * 학부모 자가 가입 — 0007(`register_parent`)이 적용된 서버에서만 프로필·소속을 만든다.
 * 미적용 서버에서는 RPC가 없어 오류가 나고, 앱은 "0007 적용 후 연결" 안내를 보여 준다.
 */
export interface ParentRegistrationInput {
  userId: string;
  name: string;
  email: string;
  childGrade: number;
  childClassNo: number;
  relationship: string;
}

export async function registerParent(input: ParentRegistrationInput): Promise<ProfileRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('register_parent', {
    p_display_name: input.name,
    p_child_grade: input.childGrade,
    p_child_class_no: input.childClassNo,
    p_relationship: input.relationship,
  });
  if (error) throw error;
  const profile = Array.isArray(data) ? data[0] : data;
  if (!profile) throw new Error('학부모 계정 정보를 받지 못했어요.');
  return profile as ProfileRow;
}

/* ------------------------------------------------------------------ *
 * 개인정보 — 계정 탈퇴 요청 · 만 14세 미만 보호자 동의 (0008)
 *   미적용 서버에서는 RPC가 없어 오류가 난다. 화면은 기기 저장 폴백을 쓴다.
 * ------------------------------------------------------------------ */

export async function requestAccountDeletion(reason?: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('request_account_deletion', { p_reason: reason ?? null });
  if (error) throw error;
}

export async function recordGuardianConsent(input: {
  relationship?: string;
  note?: string;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('record_guardian_consent', {
    p_relationship: input.relationship ?? '보호자',
    p_note: input.note ?? null,
  });
  if (error) throw error;
}

/** 담임이 승인할 학생 (담임 반) · 교장·교감은 학교 전체 */
export async function fetchPendingStudents(): Promise<PendingStudentItem[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('memberships')
    .select(
      'id, class_id, profile_id, status, created_at, classes!memberships_class_id_fkey(label, grade, class_no), profiles!memberships_profile_id_fkey(display_name, grade, class_no, student_seq, status)',
    )
    .eq('role', 'student')
    .eq('status', 'pending')
    .order('created_at', { ascending: true });
  if (error) throw error;

  type Row = {
    id: string;
    class_id: string | null;
    profile_id: string;
    created_at: string;
    classes?: { label: string | null; grade: number; class_no: number } | null;
    profiles?: { display_name: string | null; grade: number | null; class_no: number | null; student_seq: number | null; status: ApprovalStatus } | null;
  };

  return ((data as unknown as Row[] | null) ?? [])
    .filter((row) => row.profiles && row.profiles.status === 'pending')
    .map((row) => ({
      membershipId: row.id,
      profileId: row.profile_id,
      name: row.profiles?.display_name ?? '이름 없음',
      classLabel: row.classes?.label ?? (row.classes ? `${row.classes.grade}학년 ${row.classes.class_no}반` : '반 미지정'),
      grade: row.profiles?.grade ?? null,
      classNo: row.profiles?.class_no ?? null,
      studentSeq: row.profiles?.student_seq ?? null,
      requestedAt: row.created_at,
    }));
}

/** 교장·교감이 승인할 교사 */
export async function fetchPendingTeachers(): Promise<
  { profileId: string; name: string; subject: string | null; requestedAt: string }[]
> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .select('id, display_name, subject, role, status, created_at')
    .in('role', ['homeroom_teacher', 'subject_teacher'])
    .eq('status', 'pending')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return ((data as (TeacherProfileRow & { created_at: string })[] | null) ?? []).map((row) => ({
    profileId: row.id,
    name: row.display_name,
    subject: row.subject,
    requestedAt: row.created_at,
  }));
}

/** 학생 승인/거절 — membership과 profile 상태를 함께 바꾸는 RPC (0003) */
export async function decideStudentMembership(membershipId: string, approve: boolean): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('approve_student_membership', {
    p_membership_id: membershipId,
    p_approve: approve,
  });
  if (error) throw error;
}

function classLabelFromEmbed(
  classes: { label: string | null; grade: number; class_no: number } | { label: string | null; grade: number; class_no: number }[] | null | undefined,
): { idLabel: string } {
  const row = Array.isArray(classes) ? classes[0] : classes;
  if (!row) return { idLabel: '반 미지정' };
  return { idLabel: row.label ?? `${row.grade}학년 ${row.class_no}반` };
}

/** 담임·교장·교감이 승인할 학부모. 자녀 연결 전이라 학생 목록과 따로 읽는다. */
export async function fetchPendingParents(): Promise<PendingParentItem[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .select('id, display_name, requested_class_id, created_at, classes!profiles_requested_class_id_fkey(label, grade, class_no)')
    .eq('role', 'parent')
    .eq('status', 'pending')
    .order('created_at', { ascending: true });
  if (error) throw error;

  type Row = {
    id: string;
    display_name: string | null;
    requested_class_id: string | null;
    created_at: string;
    classes?: { label: string | null; grade: number; class_no: number } | { label: string | null; grade: number; class_no: number }[] | null;
  };
  return ((data as unknown as Row[] | null) ?? []).map((row) => ({
    profileId: row.id,
    name: row.display_name ?? '이름 없음',
    requestedClassId: row.requested_class_id,
    classLabel: classLabelFromEmbed(row.classes).idLabel,
    requestedAt: row.created_at,
  }));
}

/** 자녀로 고를 수 있는, 승인된 학생 */
export async function fetchApprovedClassStudents(): Promise<ClassStudentOption[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('memberships')
    .select(
      'class_id, profile_id, classes!memberships_class_id_fkey(label, grade, class_no), profiles!memberships_profile_id_fkey(display_name, student_seq, status, role)',
    )
    .eq('role', 'student')
    .eq('status', 'approved');
  if (error) throw error;

  type Row = {
    class_id: string | null;
    profile_id: string;
    classes?: { label: string | null; grade: number; class_no: number } | { label: string | null; grade: number; class_no: number }[] | null;
    profiles?:
      | { display_name: string | null; student_seq: number | null; status: ApprovalStatus; role: string }
      | { display_name: string | null; student_seq: number | null; status: ApprovalStatus; role: string }[]
      | null;
  };
  return ((data as unknown as Row[] | null) ?? []).flatMap((row) => {
    if (!row.class_id) return [];
    const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    if (!profile || profile.role !== 'student' || profile.status !== 'approved') return [];
    return [{
      profileId: row.profile_id,
      name: profile.display_name ?? '이름 없음',
      classId: row.class_id,
      classLabel: classLabelFromEmbed(row.classes).idLabel,
      studentSeq: profile.student_seq,
    }];
  });
}

/** 학부모 승인/거절 — 0015 `approve_parent_link`. 함수가 없으면 화면이 안내만 한다. */
export async function decideParentLink(input: {
  parentId: string;
  studentId: string | null;
  approve: boolean;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.rpc('approve_parent_link', {
    p_parent_id: input.parentId,
    p_student_id: input.studentId,
    p_approve: input.approve,
    p_relationship: '보호자',
  });
  if (!error) return;
  const code = (error as { code?: string }).code ?? '';
  const message = (error.message ?? '').toLowerCase();
  if (code === 'PGRST202' || message.includes('could not find the function') || message.includes('approve_parent_link')) {
    throw new Error('학부모 승인 함수가 아직 없어요. 0015를 적용한 뒤에 승인할 수 있어요.');
  }
  throw error;
}

/** 열린 메시지 신고. 반 신고는 지금 정책으로 보이고, 방 신고는 0014 적용 후 검토할 수 있다. */
export async function fetchOpenMessageReports(): Promise<OpenMessageReport[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('message_reports')
    .select('id, message_id, reason, detail, created_at, status, messages!message_reports_message_id_fkey(body, room_id, deleted_at)')
    .eq('status', 'open')
    .order('created_at', { ascending: false })
    .limit(40);
  if (error) throw error;

  type MessageEmbed = { body: string | null; room_id: string | null; deleted_at: string | null };
  type Row = {
    id: string;
    message_id: string;
    reason: string;
    detail: string | null;
    created_at: string;
    messages?: MessageEmbed | MessageEmbed[] | null;
  };
  return ((data as unknown as Row[] | null) ?? []).map((row) => {
    const message = Array.isArray(row.messages) ? row.messages[0] : row.messages;
    return {
      id: row.id,
      messageId: row.message_id,
      reason: row.reason,
      detail: row.detail,
      createdAt: row.created_at,
      body: message?.deleted_at ? null : (message?.body ?? null),
      roomId: message?.room_id ?? null,
    };
  });
}

/** 신고 처리. hide면 글을 숨긴 뒤 resolved, 아니면 글은 두고 dismissed. */
export async function resolveMessageReport(input: {
  reportId: string;
  messageId: string;
  reviewerId: string;
  hide: boolean;
}): Promise<void> {
  if (input.hide) await softDeleteMessage(input.messageId, input.reviewerId);
  const client = requireSupabase();
  const { error } = await client
    .from('message_reports')
    .update({
      status: input.hide ? 'resolved' : 'dismissed',
      reviewed_by: input.reviewerId,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', input.reportId);
  if (error) throw error;
}

/** 교사 승인/거절 — 교장·교감은 profiles.status를 직접 바꿀 수 있다 (RLS + 트리거 허용) */
export async function decideTeacherProfile(profileId: string, approve: boolean, approverId: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('profiles')
    .update({
      status: approve ? 'approved' : 'rejected',
      approved_by: approverId,
      approved_at: new Date().toISOString(),
    })
    .eq('id', profileId);
  if (error) throw error;
}

/** 시간표 관리자 권한 위임/회수 (0002 RPC, 교장·교감 전용) */
export async function setTimetableManager(profileId: string, enabled: boolean): Promise<ProfileRow> {
  const client = requireSupabase();
  const { data, error } = await client.rpc('set_timetable_manager', {
    target_profile: profileId,
    enabled,
  });
  if (error) throw error;
  const profile = Array.isArray(data) ? data[0] : data;
  return profile as ProfileRow;
}

export interface TeacherMember {
  profileId: string;
  name: string;
  subject: string;
  role: AppRole;
  canManageTimetable: boolean;
  homeroomClass: string | null;
  classes: string[];
}

/** 같은 학교 선생님 목록 (시간표 관리자 권한 화면) */
export async function fetchTeacherMembers(): Promise<TeacherMember[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .select('id, display_name, subject, role, status, can_manage_timetable')
    .in('role', ['homeroom_teacher', 'subject_teacher'])
    .eq('status', 'approved')
    .order('display_name', { ascending: true });
  if (error) throw error;

  const teachers = (data as TeacherProfileRow[] | null) ?? [];
  if (teachers.length === 0) return [];

  const ids = teachers.map((teacher) => teacher.id);
  const { data: membershipData, error: membershipError } = await client
    .from('memberships')
    .select('profile_id, class_id, role, status, classes!memberships_class_id_fkey(label, grade, class_no)')
    .in('profile_id', ids)
    .eq('status', 'approved');
  if (membershipError) throw membershipError;

  type Row = {
    profile_id: string;
    class_id: string | null;
    role: AppRole;
    classes?: { label: string | null; grade: number; class_no: number } | null;
  };
  const byTeacher = new Map<string, { homeroom: string | null; classes: string[] }>();
  for (const row of (membershipData as unknown as Row[] | null) ?? []) {
    const label = row.classes?.label ?? (row.classes ? `${row.classes.grade}학년 ${row.classes.class_no}반` : null);
    if (!label) continue;
    const entry = byTeacher.get(row.profile_id) ?? { homeroom: null, classes: [] };
    entry.classes.push(label);
    if (row.role === 'homeroom_teacher' && !entry.homeroom) entry.homeroom = label;
    byTeacher.set(row.profile_id, entry);
  }

  return teachers.map((teacher) => ({
    profileId: teacher.id,
    name: teacher.display_name,
    subject: teacher.subject ?? '교과',
    role: teacher.role,
    canManageTimetable: teacher.can_manage_timetable,
    homeroomClass: byTeacher.get(teacher.id)?.homeroom ?? null,
    classes: byTeacher.get(teacher.id)?.classes ?? [],
  }));
}

/* ------------------------------------------------------------------ *
 * 학교 콘텐츠 — 공지 · 교장 말씀 · 수행평가 · 시험범위
 * ------------------------------------------------------------------ */

export async function fetchNotices(): Promise<SchoolNotice[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('notices')
    .select('*')
    .order('is_pinned', { ascending: false })
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return ((data as NoticeRow[] | null) ?? []).map((row) => {
    const grades = sanitizeGrades(row.target_grades);
    return {
      id: row.id,
      title: row.title,
      summary: row.body.replace(/\s+/g, ' ').slice(0, 90),
      content: row.body,
      attachments: toAttachments(row.attachments),
      category: toNoticeCategory(row.category),
      date: isoDate(row.published_at ?? row.created_at),
      isNew: Date.now() - new Date(row.published_at ?? row.created_at).getTime() < 3 * 86_400_000,
      targetGrades: grades.length > 0 ? grades : null,
      applyDeadline: row.apply_deadline ?? null,
      applyMethod: row.apply_method ?? null,
    };
  });
}

export async function fetchPrincipalMessage(): Promise<PrincipalMessage | null> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('principal_messages')
    .select('*')
    .eq('is_active', true)
    .order('published_on', { ascending: false })
    .limit(1);
  if (error) throw error;
  const row = ((data as PrincipalMessageRow[] | null) ?? [])[0];
  if (!row) return null;
  return { date: row.published_on, author: row.author_name, title: row.title, message: row.body };
}

export async function fetchAssessments(classId: string): Promise<Assignment[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('assessments')
    .select('*')
    .eq('class_id', classId)
    .order('due_date', { ascending: true, nullsFirst: false });
  if (error) throw error;
  return ((data as AssessmentRow[] | null) ?? []).map((row) => ({
    id: row.id,
    subject: row.subject,
    title: row.title,
    due: row.due_date ?? '',
    kind: row.kind === '과제' ? '과제' : '수행평가',
    dday: ddayFromDate(row.due_date ?? ''),
    description: row.description || undefined,
  }));
}

export async function fetchExamScopes(classId: string): Promise<ExamScope[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('exam_scopes')
    .select('*')
    .eq('class_id', classId)
    .order('subject', { ascending: true });
  if (error) throw error;
  return ((data as ExamScopeRow[] | null) ?? []).map((row) => ({
    id: row.id,
    subject: row.subject,
    range: row.scope,
    note: row.exam_name || undefined,
  }));
}

/* ------------------------------------------------------------------ *
 * 시간표 변경
 * ------------------------------------------------------------------ */

export function mapOverrideRow(row: TimetableOverrideRow, timetable?: ClassTimetable): TimetableOverride {
  const date = isoDate(row.date);
  const weekday = weekdayFromDate(date) ?? 'mon';
  const base = timetable?.slots.find((slot) => slot.day === weekday && slot.period === row.period);
  return {
    id: row.id,
    date,
    day: weekday,
    period: row.period,
    kind: row.kind,
    originalSubject: base?.subject ?? '수업 없음',
    subject: row.subject ?? undefined,
    teacher: row.teacher_name ?? undefined,
    room: row.room ?? undefined,
    reason: row.note ?? undefined,
    source: 'admin',
    createdAt: row.created_at,
  };
}

export async function fetchTimetableOverrides(
  from: string,
  to: string,
  timetable?: ClassTimetable,
  classId?: string | null,
): Promise<TimetableOverride[]> {
  const client = requireSupabase();
  let query = client
    .from('timetable_overrides')
    .select('*')
    .gte('date', from)
    .lte('date', to);
  if (classId) query = query.eq('class_id', classId);
  const { data, error } = await query
    .order('date', { ascending: true })
    .order('period', { ascending: true });
  if (error) throw error;
  return ((data as TimetableOverrideRow[] | null) ?? []).map((row) => mapOverrideRow(row, timetable));
}

export interface TimetableOverrideInsert {
  classId: string;
  date: string;
  period: number;
  kind: TimetableChangeKind;
  subject?: string;
  teacher?: string;
  room?: string;
  reason?: string;
  authorId: string;
}

export async function insertTimetableOverride(
  input: TimetableOverrideInsert,
  timetable?: ClassTimetable,
): Promise<TimetableOverride> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('timetable_overrides')
    .upsert(
      {
        class_id: input.classId,
        date: input.date,
        period: input.period,
        kind: input.kind,
        subject: input.subject ?? null,
        teacher_name: input.teacher ?? null,
        room: input.room ?? null,
        note: input.reason ?? null,
        author_id: input.authorId,
      },
      { onConflict: 'class_id,date,period' },
    )
    .select('*')
    .single();
  if (error) throw error;
  return mapOverrideRow(data as TimetableOverrideRow, timetable);
}

export async function deleteTimetableOverride(id: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('timetable_overrides').delete().eq('id', id);
  if (error) throw error;
}

/* ------------------------------------------------------------------ *
 * 반 톡
 * ------------------------------------------------------------------ */

type MessageJoinRow = Omit<MessageRow, 'profiles'> & {
  profiles?: { display_name: string | null; role: AppRole | null } | { display_name: string | null; role: AppRole | null }[] | null;
};

function mapMessageRow(row: MessageJoinRow, myId: string): ChatMessage {
  const profile = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
  const role: ChatRole = profile?.role === 'homeroom_teacher' || profile?.role === 'subject_teacher' ? 'teacher' : 'student';
  return {
    id: row.id,
    authorId: row.author_id,
    authorName: profile?.display_name ?? (row.author_id === myId ? '나' : '학생'),
    role,
    text: row.body,
    createdAt: timeFromTimestamp(row.created_at),
    isMine: row.author_id === myId,
  };
}

export async function fetchMessages(classId: string, myId: string): Promise<ChatMessage[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('messages')
    .select('*, profiles!messages_author_id_fkey(display_name, role)')
    .eq('class_id', classId)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) throw error;
  return ((data as MessageJoinRow[] | null) ?? []).map((row) => mapMessageRow(row, myId));
}

export async function insertMessage(input: { classId: string; authorId: string; body: string }): Promise<ChatMessage> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('messages')
    .insert({ class_id: input.classId, author_id: input.authorId, body: input.body })
    .select('*, profiles!messages_author_id_fkey(display_name, role)')
    .single();
  if (error) throw error;
  return mapMessageRow(data as MessageJoinRow, input.authorId);
}

/** 관리자 모드 메시지 삭제 — deleted_at만 찍어 목록에서 사라지게 한다 (교사는 0003 정책으로 허용) */
export async function softDeleteMessage(id: string, deletedBy: string): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('messages')
    .update({ deleted_at: new Date().toISOString(), deleted_by: deletedBy })
    .eq('id', id);
  if (error) throw error;
}

export const REPORT_REASONS = ['욕설·비하', '성희롱', '개인정보 노출', '스팸·광고', '기타'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export async function reportMessage(input: {
  messageId: string;
  reporterId: string;
  reason: string;
  detail?: string;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('message_reports').insert({
    message_id: input.messageId,
    reporter_id: input.reporterId,
    reason: REPORT_REASONS.includes(input.reason as ReportReason) ? input.reason : '기타',
    detail: input.detail ?? null,
  });
  if (error) throw error;
}

export async function blockAuthor(input: { blockerId: string; blockedId: string }): Promise<void> {
  const client = requireSupabase();
  const { error } = await client
    .from('user_blocks')
    .upsert({ blocker_id: input.blockerId, blocked_id: input.blockedId }, { onConflict: 'blocker_id,blocked_id' });
  if (error) throw error;
}

/* ------------------------------------------------------------------ *
 * 공지 Q&A (notice_questions — 0013)
 * 표가 아직 없는 서버는 MissingTableError. 호출부는 샘플로 대체하지 않는다.
 * ------------------------------------------------------------------ */

export class MissingTableError extends Error {
  readonly table: string;

  constructor(table: string) {
    super('질문 표가 아직 서버에 없어요. 0013 적용 후에 저장돼요.');
    this.name = 'MissingTableError';
    this.table = table;
  }
}

type ProfileName = { display_name: string | null } | { display_name: string | null }[] | null;

type NoticeQuestionJoinRow = {
  id: string;
  class_id: string;
  author_id: string;
  body: string;
  created_at: string;
  answer: string | null;
  answered_at: string | null;
  author: ProfileName;
  answerer: ProfileName;
};

function profileName(value: ProfileName): string | null {
  const row = Array.isArray(value) ? value[0] : value;
  const name = row?.display_name?.trim();
  return name ? name : null;
}

function formatQaStamp(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function mapNoticeQuestion(row: NoticeQuestionJoinRow, myId: string, classLabel?: string): QaItem {
  const answerText = row.answer?.trim();
  return {
    id: row.id,
    classId: row.class_id,
    classLabel,
    authorId: row.author_id,
    authorLabel: profileName(row.author) ?? (row.author_id === myId ? '나' : '학생'),
    question: row.body,
    createdAt: formatQaStamp(row.created_at),
    isMine: row.author_id === myId,
    answer: answerText
      ? {
          author: profileName(row.answerer) ?? '선생님',
          text: answerText,
          createdAt: row.answered_at ? formatQaStamp(row.answered_at) : '',
        }
      : undefined,
  };
}

const QUESTION_SELECT =
  'id, class_id, author_id, body, created_at, answer, answered_at, author:profiles!notice_questions_author_id_fkey(display_name), answerer:profiles!notice_questions_answered_by_fkey(display_name)';

function throwIfMissingQuestionTable(error: { code?: string; message?: string; details?: string | null } | null): void {
  if (isMissingTableError(error, 'notice_questions') || isMissingTableError(error, 'notice_question_reports')) {
    throw new MissingTableError('notice_questions');
  }
}

export async function fetchNoticeQuestions(classId: string, myId: string): Promise<QaItem[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('notice_questions')
    .select(QUESTION_SELECT)
    .eq('class_id', classId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) {
    throwIfMissingQuestionTable(error);
    throw error;
  }
  return ((data as NoticeQuestionJoinRow[] | null) ?? []).map((row) => mapNoticeQuestion(row, myId));
}

/**
 * 담당 교사·학교 관리자용 — 내가 답할 수 있는 반들의 질문(답변 포함)을 최근 순으로 읽는다.
 * 반 목록은 `fetchVisibleClasses()`(0012 RLS: 관리자는 학교 전체, 그 외는 승인 소속 반)에서 온다.
 */
export async function fetchTeacherQuestions(input: {
  classIds: string[];
  myId: string;
  classLabels?: Record<string, string>;
}): Promise<QaItem[]> {
  if (input.classIds.length === 0) return [];
  const client = requireSupabase();
  const { data, error } = await client
    .from('notice_questions')
    .select(QUESTION_SELECT)
    .in('class_id', input.classIds)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) {
    throwIfMissingQuestionTable(error);
    throw error;
  }
  return ((data as NoticeQuestionJoinRow[] | null) ?? []).map((row) =>
    mapNoticeQuestion(row, input.myId, input.classLabels?.[row.class_id]),
  );
}

/**
 * 교사·관리자 답변 저장. `answer`·`answered_by`·`answered_at`은 0013의 CHECK가 한 덩어리로 요구한다.
 * 0013 트리거는 답변 주체가 본인일 때만 통과시키므로 `answeredBy`는 로그인 사용자여야 한다.
 */
export async function answerNoticeQuestion(input: {
  id: string;
  answer: string;
  answeredBy: string;
  myId: string;
  classLabels?: Record<string, string>;
}): Promise<QaItem> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('notice_questions')
    .update({
      answer: input.answer,
      answered_by: input.answeredBy,
      answered_at: new Date().toISOString(),
    })
    .eq('id', input.id)
    .select(QUESTION_SELECT);
  if (error) {
    throwIfMissingQuestionTable(error);
    throw error;
  }
  const row = (data as NoticeQuestionJoinRow[] | null)?.[0];
  if (!row) throw new Error('답변을 저장하지 못했어요. 담당 반 질문인지 확인해 주세요.');
  return mapNoticeQuestion(row, input.myId, input.classLabels?.[row.class_id]);
}

/** 답변 지우기 — 질문은 남기고 `answer` 세 칸만 비운다. */
export async function clearNoticeQuestionAnswer(input: {
  id: string;
  myId: string;
  classLabels?: Record<string, string>;
}): Promise<QaItem> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('notice_questions')
    .update({ answer: null, answered_by: null, answered_at: null })
    .eq('id', input.id)
    .select(QUESTION_SELECT);
  if (error) {
    throwIfMissingQuestionTable(error);
    throw error;
  }
  const row = (data as NoticeQuestionJoinRow[] | null)?.[0];
  if (!row) throw new Error('답변을 지우지 못했어요. 담당 반 질문인지 확인해 주세요.');
  return mapNoticeQuestion(row, input.myId, input.classLabels?.[row.class_id]);
}

export async function insertNoticeQuestion(input: {
  schoolId: string;
  classId: string;
  authorId: string;
  body: string;
}): Promise<QaItem> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('notice_questions')
    .insert({
      school_id: input.schoolId,
      class_id: input.classId,
      author_id: input.authorId,
      body: input.body,
    })
    .select(QUESTION_SELECT)
    .single();
  if (error) {
    throwIfMissingQuestionTable(error);
    throw error;
  }
  return mapNoticeQuestion(data as NoticeQuestionJoinRow, input.authorId);
}

export async function updateNoticeQuestion(input: { id: string; authorId: string; body: string }): Promise<QaItem> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('notice_questions')
    .update({ body: input.body })
    .eq('id', input.id)
    .select(QUESTION_SELECT);
  if (error) {
    throwIfMissingQuestionTable(error);
    throw error;
  }
  const row = (data as NoticeQuestionJoinRow[] | null)?.[0];
  if (!row) throw new Error('질문을 고치지 못했어요. 내가 쓴 글인지 확인해 주세요.');
  return mapNoticeQuestion(row, input.authorId);
}

export async function softDeleteNoticeQuestion(id: string, deletedBy: string): Promise<void> {
  const client = requireSupabase();
  // 숨긴 뒤에는 SELECT 정책이 행을 가리므로 .select()로 성공 여부를 보면 안 된다.
  const { error } = await client
    .from('notice_questions')
    .update({ deleted_at: new Date().toISOString(), deleted_by: deletedBy })
    .eq('id', id);
  if (error) {
    throwIfMissingQuestionTable(error);
    throw error;
  }
}

export async function reportNoticeQuestion(input: {
  questionId: string;
  reporterId: string;
  reason: string;
  detail?: string;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('notice_question_reports').insert({
    question_id: input.questionId,
    reporter_id: input.reporterId,
    reason: REPORT_REASONS.includes(input.reason as ReportReason) ? input.reason : '기타',
    detail: input.detail ?? null,
  });
  if (error) {
    throwIfMissingQuestionTable(error);
    throw error;
  }
}

/* ------------------------------------------------------------------ *
 * 교사 작성 (공지·가정통신문·수행평가·시험범위·시간표 변경·교장 말씀)
 * ------------------------------------------------------------------ */

export async function createNotice(input: {
  schoolId: string;
  classId: string | null;
  title: string;
  body: string;
  authorId: string;
  /** 0005 — 대상 학년(1~3). 비어 있으면 전 학년 대상 */
  targetGrades?: number[] | null;
  /** 0005 — 신청·접수 마감일 (YYYY-MM-DD) */
  applyDeadline?: string | null;
  /** 0005 — 신청·제출 방법 한 줄 */
  applyMethod?: string | null;
}): Promise<string | null> {
  const base = {
    school_id: input.schoolId,
    class_id: input.classId,
    scope: input.classId ? 'class' : 'school',
    category: '일반',
    title: input.title,
    body: input.body,
    attachments: [],
    published_at: new Date().toISOString(),
    author_id: input.authorId,
  };
  const grades = sanitizeGrades(input.targetGrades);
  const extended = {
    ...base,
    target_grades: grades.length > 0 ? grades : null,
    apply_deadline: input.applyDeadline || null,
    apply_method: input.applyMethod?.trim() || null,
  };

  // 0005(대상 학년·신청 마감)가 적용된 서버를 먼저 시도하고,
  // 이전 서버(없는 컬럼)에서는 기본 컬럼만으로 등록한다.
  const first = await insertRowId('notices', extended);
  if (!first.error) return first.id;
  if (!isUnknownColumnErrorAmong(first.error, ['target_grades', 'apply_deadline', 'apply_method'])) {
    throw first.error;
  }

  const second = await insertRowId('notices', base);
  if (second.error) throw second.error;
  return second.id;
}

export async function createNewsletter(input: {
  schoolId: string;
  targetGrade: number | null;
  title: string;
  body: string;
  /** 공식 홈 원문·인쇄 주소 (선택). http/https만 — 형식이 틀리면 Error */
  sourceUrl?: string | null;
  authorId: string;
  /** 0006 — 대상 학년 배열(1~3). 값이 있으면 target_grade보다 우선 */
  targetGrades?: number[] | null;
  /** 0006 — 동의서·제출이 필요한 통신문인지 */
  requiresResponse?: boolean;
  /** 0006 — '동의' | '제출' (requiresResponse=true일 때만) */
  responseKind?: '동의' | '제출' | null;
  /** 0006 — 회신·제출 기한 (YYYY-MM-DD) */
  responseDeadline?: string | null;
}): Promise<string | null> {
  const sourceUrl = normalizeSourceUrl(input.sourceUrl);
  const base = {
    school_id: input.schoolId,
    target_grade: input.targetGrade,
    title: input.title,
    body: input.body,
    published_at: new Date().toISOString(),
    author_id: input.authorId,
  };
  const grades = sanitizeGrades(input.targetGrades);
  const requiresResponse = input.requiresResponse === true;
  // 0006 제약: requires_response=false면 response_kind·response_deadline은 null이어야 한다.
  const responseFields = {
    target_grades: grades.length > 0 ? grades : null,
    requires_response: requiresResponse,
    response_kind: requiresResponse ? (input.responseKind ?? '동의') : null,
    response_deadline: requiresResponse ? (input.responseDeadline || null) : null,
  };

  // 0006까지 적용된 서버 → 0006 이하 서버 순으로 내려간다.
  // (이전 서버에서는 없는 컬럼 오류가 나면 그 계층만 버리고 다음 후보로)
  const tiers: Record<string, unknown>[] = [
    { ...base, ...responseFields },
    // 0005/0006 이전: 대상 학년 배열만 있는 경우
    { ...base, target_grades: responseFields.target_grades },
    // 0004 이전: 기본 컬럼만
    base,
  ];
  const candidates: Record<string, unknown>[] = [];
  for (const tier of tiers) {
    if (sourceUrl) candidates.push({ ...tier, source_url: sourceUrl });
    candidates.push(tier);
  }
  // 0004 이전 서버 — 원문 주소를 attachments jsonb 한 칸에 넣어도 읽을 때 같은 주소가 나온다.
  candidates.push({
    ...base,
    attachments: sourceUrl ? [sourceLinkPayload(sourceUrl)] : [],
  });

  let lastError: { code?: string; message?: string; details?: string | null } | null = null;
  for (const payload of candidates) {
    const result = await insertRowId('newsletters', payload);
    if (!result.error) return result.id;
    lastError = result.error;
    // 없는 컬럼이 아니라 다른 오류(권한·형식)면 바로 알린다.
    if (!isUnknownColumnErrorAmong(result.error, ['target_grades', 'requires_response', 'response_kind', 'response_deadline', 'source_url'])) {
      throw result.error;
    }
  }
  if (lastError) throw lastError;
  return null;
}

async function insertRowId(
  table: 'notices' | 'newsletters',
  payload: Record<string, unknown>,
): Promise<{ id: string | null; error: { code?: string; message?: string; details?: string | null } | null }> {
  const client = requireSupabase();
  const result = await client.from(table).insert(payload).select('id').maybeSingle();
  if (result.error) return { id: null, error: result.error };
  const id = (result.data as { id?: string } | null)?.id;
  return { id: typeof id === 'string' ? id : null, error: null };
}

async function appendAttachment(table: 'notices' | 'newsletters', rowId: string, file: StoredSchoolFile): Promise<void> {
  const client = requireSupabase();
  const current = await client.from(table).select('attachments').eq('id', rowId).maybeSingle();
  if (current.error) throw current.error;
  const existing = (current.data as { attachments?: unknown } | null)?.attachments;
  const next = [...(Array.isArray(existing) ? existing : []), file];
  const updated = await client.from(table).update({ attachments: next }).eq('id', rowId);
  if (updated.error) throw updated.error;
}

export async function appendNoticeAttachment(noticeId: string, file: StoredSchoolFile): Promise<void> {
  await appendAttachment('notices', noticeId, file);
}

export async function appendNewsletterAttachment(newsletterId: string, file: StoredSchoolFile): Promise<void> {
  await appendAttachment('newsletters', newsletterId, file);
}

export async function createAssessment(input: {
  classId: string;
  subject: string;
  title: string;
  description: string;
  dueDate: string | null;
  authorId: string;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('assessments').insert({
    class_id: input.classId,
    subject: input.subject,
    kind: '수행평가',
    title: input.title,
    description: input.description,
    due_date: input.dueDate,
    author_id: input.authorId,
  });
  if (error) throw error;
}

export async function createExamScope(input: {
  classId: string;
  examName: string;
  subject: string;
  scope: string;
  authorId: string;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('exam_scopes').insert({
    class_id: input.classId,
    exam_name: input.examName,
    subject: input.subject,
    scope: input.scope,
    author_id: input.authorId,
  });
  if (error) throw error;
}

export async function createPrincipalMessage(input: {
  schoolId: string;
  title: string;
  body: string;
  authorId: string;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('principal_messages').insert({
    school_id: input.schoolId,
    title: input.title,
    body: input.body,
    author_name: '교장 선생님',
    published_on: new Date().toISOString().slice(0, 10),
    published_at: new Date().toISOString(),
    is_active: true,
    author_id: input.authorId,
  });
  if (error) throw error;
}

/* ------------------------------------------------------------------ *
 * Realtime 구독 — 반 톡 · 공지 · 시간표 변경
 * ------------------------------------------------------------------ */

type Unsubscribe = () => void;

function subscribe(
  channelName: string,
  configure: (channel: RealtimeChannel) => RealtimeChannel,
): Unsubscribe {
  const client = supabase;
  if (!client) return () => undefined;
  const channel = configure(client.channel(channelName)).subscribe();
  return () => {
    void client.removeChannel(channel);
  };
}

export function subscribeToMessages(classId: string, onChange: () => void): Unsubscribe {
  return subscribe(`messages:${classId}`, (channel) =>
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'messages', filter: `class_id=eq.${classId}` },
      () => onChange(),
    ),
  );
}

export function subscribeToNotices(onChange: () => void): Unsubscribe {
  return subscribe('notices:school', (channel) =>
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'notices' }, () => onChange()),
  );
}

export function subscribeToTimetableOverrides(onChange: () => void): Unsubscribe {
  return subscribe('timetable_overrides:school', (channel) =>
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'timetable_overrides' },
      () => onChange(),
    ),
  );
}

export function subscribeToAssessments(onChange: () => void): Unsubscribe {
  return subscribe('assessments:school', (channel) =>
    channel.on('postgres_changes', { event: '*', schema: 'public', table: 'assessments' }, () => onChange()),
  );
}

/* ------------------------------------------------------------------ *
 * 학사일정 (school_events) — NEIS 학사일정이 없을 때의 보조
 * ------------------------------------------------------------------ */

export async function fetchSchoolEvents(): Promise<AcademicEvent[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('school_events')
    .select('id, title, starts_on, kind')
    .order('starts_on', { ascending: true })
    .limit(60);
  if (error) throw error;
  type Row = { id: string; title: string; starts_on: string; kind: string };
  return ((data as Row[] | null) ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    date: row.starts_on,
    dday: ddayFromDate(row.starts_on),
    kind: row.kind === '시험' || row.kind === '행사' || row.kind === '방학' ? row.kind : '기타',
  }));
}

/* ------------------------------------------------------------------ *
 * NEIS 동기화 결과 (0017) — 없으면 스냅샷·빈 시간표로 남긴다
 * ------------------------------------------------------------------ */

function isMissingRelation(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const code = error.code ?? '';
  const message = (error.message ?? '').toLowerCase();
  return code === '42P01' || code === 'PGRST205' || message.includes('does not exist') || message.includes('schema cache');
}

function asWeekday(value: string): Weekday | null {
  if (value === 'mon' || value === 'tue' || value === 'wed' || value === 'thu' || value === 'fri') return value;
  return null;
}

function rangesOverlap(from: string, to: string, start: string | null, end: string | null): boolean {
  if (!start || !end) return false;
  return from <= end && start <= to;
}

export async function fetchSyncedMeals(from: string, to: string): Promise<{ synced: boolean; meals: Meal[] }> {
  const client = requireSupabase();
  const state = await client.from('neis_sync_state').select('meals_from, meals_to').maybeSingle();
  if (state.error) {
    if (isMissingRelation(state.error)) return { synced: false, meals: [] };
    throw state.error;
  }
  const window = state.data as { meals_from: string | null; meals_to: string | null } | null;
  if (!window || !rangesOverlap(from, to, window.meals_from, window.meals_to)) {
    return { synced: false, meals: [] };
  }
  const { data, error } = await client
    .from('neis_meals')
    .select('served_on, meal_type, lines, calorie, note')
    .gte('served_on', from)
    .lte('served_on', to)
    .order('served_on', { ascending: true });
  if (error) {
    if (isMissingRelation(error)) return { synced: false, meals: [] };
    throw error;
  }
  type Row = { served_on: string; meal_type: string; lines: unknown; calorie: string; note: string | null };
  const meals = ((data as Row[] | null) ?? []).map((row) => {
    const lines = Array.isArray(row.lines) ? row.lines.filter((line): line is string => typeof line === 'string') : [];
    const dishItems = buildDishItems(lines);
    return {
      date: row.served_on,
      type: row.meal_type || '중식',
      calories: row.calorie || '',
      dishes: dishItems.map((dish) => dish.name),
      dishItems,
      allergens: extractAllergens(lines),
      note: row.note || undefined,
    };
  });
  return { synced: true, meals };
}

export async function fetchSyncedTimetable(grade: number, classNo: number): Promise<{ synced: boolean; slots: TimetableSlot[] }> {
  const client = requireSupabase();
  const state = await client.from('neis_sync_state').select('timetable_from').maybeSingle();
  if (state.error) {
    if (isMissingRelation(state.error)) return { synced: false, slots: [] };
    throw state.error;
  }
  if (!state.data) return { synced: false, slots: [] };
  const { data, error } = await client
    .from('neis_timetable_slots')
    .select('weekday, period, subject, room')
    .eq('grade', grade)
    .eq('class_no', classNo);
  if (error) {
    if (isMissingRelation(error)) return { synced: false, slots: [] };
    throw error;
  }
  type Row = { weekday: string; period: number; subject: string; room: string | null };
  const slots = ((data as Row[] | null) ?? []).flatMap((row) => {
    const day = asWeekday(row.weekday);
    if (!day) return [];
    return [{
      id: `neis-${day}-${row.period}`,
      day,
      period: row.period,
      subject: row.subject,
      room: row.room || undefined,
      source: 'neis' as const,
    }];
  });
  return { synced: true, slots };
}

export interface SyncedClassSlot {
  grade: number;
  classNo: number;
  day: Weekday;
  period: number;
  subject: string;
}

export async function fetchSyncedTimetableBoard(): Promise<{ synced: boolean; slots: SyncedClassSlot[] }> {
  const client = requireSupabase();
  const state = await client.from('neis_sync_state').select('school_id').maybeSingle();
  if (state.error) {
    if (isMissingRelation(state.error)) return { synced: false, slots: [] };
    throw state.error;
  }
  if (!state.data) return { synced: false, slots: [] };
  const { data, error } = await client.from('neis_timetable_slots').select('grade, class_no, weekday, period, subject');
  if (error) {
    if (isMissingRelation(error)) return { synced: false, slots: [] };
    throw error;
  }
  type Row = { grade: number; class_no: number; weekday: string; period: number; subject: string };
  const slots = ((data as Row[] | null) ?? []).flatMap((row) => {
    const day = asWeekday(row.weekday);
    if (!day) return [];
    return [{ grade: row.grade, classNo: row.class_no, day, period: row.period, subject: row.subject }];
  });
  return { synced: true, slots };
}

/** 교장·교감이 이번 달~다음 달 말을 서버 함수로 가져온다. 키는 앱에 없다. */
export async function requestNeisSync(from: string, to: string): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.functions.invoke('neis-sync', { body: { from, to } });
  if (error) throw new Error(await neisSyncError(error));
  const body = data as { ok?: boolean; message?: string } | null;
  if (!body || body.ok === false) {
    throw new Error(body?.message || '나이스에서 가져오지 못했어요. 0017을 적용한 뒤에 다시 시도해 주세요.');
  }
  return body.message || '나이스에서 가져왔어요.';
}

async function neisSyncError(error: unknown): Promise<string> {
  if (error && typeof error === 'object' && 'context' in error) {
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      const payload = (await context.clone().json().catch(() => null)) as { message?: string } | null;
      if (payload?.message) return payload.message;
    }
  }
  const raw = error instanceof Error ? error.message : '';
  if (/404|not found|failed to send|relay|function/i.test(raw)) {
    return '나이스 동기화 함수가 아직 없어요. 0017을 적용하고 neis-sync를 배포한 뒤에 가져올 수 있어요.';
  }
  return '나이스에서 가져오지 못했어요. 0017 적용과 함수 배포를 확인해 주세요.';
}

/* ------------------------------------------------------------------ *
 * 가정통신문 (newsletters) — 교장·교감 등록, 학생 학년 대상 읽기
 * ------------------------------------------------------------------ */

interface NewsletterRow {
  id: string;
  target_grade: number | null;
  title: string;
  body: string;
  attachments: unknown;
  /** 0004 마이그레이션 적용 전에는 이 키가 내려오지 않는다 */
  source_url?: string | null;
  /** 0006 마이그레이션 적용 전에는 이 키들이 내려오지 않는다 */
  target_grades?: number[] | null;
  requires_response?: boolean | null;
  response_deadline?: string | null;
  response_kind?: string | null;
  published_at: string | null;
  created_at: string;
}

/** 0004 미적용 서버에서 `source_url`을 고르면 나는 '없는 컬럼' 오류인지 */
function isUnknownColumnError(
  error: { code?: string; message?: string | null; details?: string | null } | null,
  column: string,
): boolean {
  if (!error) return false;
  // 42703: undefined_column (PostgreSQL), PGRST204: schema cache에 없는 컬럼 (PostgREST)
  if (error.code === '42703') return true;
  const text = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  return text.includes(column.toLowerCase()) && (text.includes('column') || text.includes('schema cache'));
}

/** 여러 새 컬럼 중 하나라도 서버에 없어 나는 오류인지 (마이그레이션 이전 서버 후보 판별) */
function isUnknownColumnErrorAmong(
  error: { code?: string; message?: string | null; details?: string | null } | null,
  columns: string[],
): boolean {
  if (!error) return false;
  if (error.code === '42703') return true;
  return columns.some((column) => {
    const text = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
    return text.includes(column.toLowerCase()) && (text.includes('column') || text.includes('schema cache'));
  });
}

const NEWSLETTER_COLUMNS = 'id, target_grade, title, body, attachments, published_at, created_at';

export async function fetchNewsletters(limit = 30): Promise<Newsletter[]> {
  const client = requireSupabase();
  const query = (columns: string) =>
    client
      .from('newsletters')
      .select(columns)
      .order('published_at', { ascending: false, nullsFirst: false })
      .order('created_at', { ascending: false })
      .limit(limit);

  // `*`로 읽어 0004(source_url)·0006(target_grades·requires_response 등) 적용 여부와 무관하게
  // 서버에 있는 컬럼만 받는다. 없는 컬럼은 undefined → 아래에서 기본값으로 바뀐다.
  let { data, error } = await query('*');
  if (error) {
    // 혹시 `*` 선택이 막히는 환경이면 0004 이전 컬럼으로 대신 읽는다.
    ({ data, error } = await query(NEWSLETTER_COLUMNS));
  }
  if (error) throw error;
  return ((data as NewsletterRow[] | null) ?? []).map((row) => {
    const body = row.body ?? '';
    const publishedAt = row.published_at ?? row.created_at;
    const grades = sanitizeGrades(row.target_grades);
    const responseKind =
      row.response_kind === '동의' || row.response_kind === '제출' ? row.response_kind : null;
    return {
      id: row.id,
      title: row.title,
      body,
      summary: body.replace(/\s+/g, ' ').slice(0, 90),
      attachments: toAttachments(row.attachments),
      targetGrade: row.target_grade,
      targetGrades: grades.length > 0 ? grades : null,
      requiresResponse: Boolean(row.requires_response),
      responseDeadline: row.response_deadline ?? null,
      responseKind,
      date: isoDate(publishedAt),
      isNew: Date.now() - new Date(publishedAt).getTime() < 3 * 86_400_000,
      sourceUrl: safeSourceUrl(row.source_url) ?? readSourceLinkUrl(row.attachments),
    };
  });
}

/* ------------------------------------------------------------------ *
 * 가정통신문 동의·제출 기록 (newsletter_submissions — 0006)
 *  - 학생은 자기 행만 쓰고 읽는다. 미적용 서버에서는 '없는 테이블' 오류가 나므로
 *    호출부(`useNewsletterResponses`)가 기기 저장으로 대신한다.
 * ------------------------------------------------------------------ */

export interface NewsletterResponseRow {
  newsletterId: string;
  kind: '동의' | '제출';
  acknowledgedAt: string;
}

/**
 * 0006·0007 테이블이 없는 서버인지 — PGRST205(테이블 없음/스키마 캐시) · 42P01(undefined_table)
 */
function isMissingTableError(
  error: { code?: string; message?: string; details?: string | null } | null,
  table = 'newsletter_submissions',
): boolean {
  if (!error) return false;
  if (error.code === '42P01' || error.code === 'PGRST205') return true;
  const text = `${error.message ?? ''} ${error.details ?? ''}`.toLowerCase();
  return text.includes(table.toLowerCase()) && (text.includes('does not exist') || text.includes('schema cache'));
}

/** 내가 동의·제출한 가정통신문 목록 */
export async function fetchNewsletterResponses(studentId: string): Promise<NewsletterResponseRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('newsletter_submissions')
    .select('newsletter_id, kind, acknowledged_at')
    .eq('student_id', studentId);
  if (error) {
    if (isMissingTableError(error)) return [];
    throw error;
  }
  type Row = { newsletter_id: string; kind: string; acknowledged_at: string };
  return ((data as Row[] | null) ?? []).map((row) => ({
    newsletterId: row.newsletter_id,
    kind: row.kind === '제출' ? '제출' : '동의',
    acknowledgedAt: row.acknowledged_at,
  }));
}

/** 동의·제출 체크 저장 — 체크 해제는 행을 지운다 */
export async function setNewsletterResponse(input: {
  newsletterId: string;
  studentId: string;
  kind: '동의' | '제출';
  checked: boolean;
}): Promise<void> {
  const client = requireSupabase();
  if (!input.checked) {
    const { error } = await client
      .from('newsletter_submissions')
      .delete()
      .eq('newsletter_id', input.newsletterId)
      .eq('student_id', input.studentId);
    if (error && !isMissingTableError(error)) throw error;
    return;
  }
  const { error } = await client.from('newsletter_submissions').upsert(
    {
      newsletter_id: input.newsletterId,
      student_id: input.studentId,
      kind: input.kind,
      acknowledged_at: new Date().toISOString(),
    },
    { onConflict: 'newsletter_id,student_id' },
  );
  if (error && !isMissingTableError(error)) throw error;
}

/* ------------------------------------------------------------------ *
 * 제출물 체크리스트 (submissions) — 학생은 자기 것만 체크
 * ------------------------------------------------------------------ */

export interface StudentChecklistItem extends ChecklistItem {
  assessmentId: string;
  submitted: boolean;
  /** 서버 제출 상태 — 화면은 submitted만 쓰지만 마감 지난 미제출을 late로 안내할 수 있게 남긴다 */
  serverStatus: 'pending' | 'submitted' | 'late';
}

interface SubmissionRow {
  id: string;
  assessment_id: string;
  student_id: string;
  status: 'pending' | 'submitted' | 'late';
  note: string | null;
}

/**
 * 우리 반 수행평가·과제를 제출물 체크리스트로 읽는다.
 * - 제출 행이 없으면 미제출(pending)
 * - `submissions` RLS상 학생은 자기 행만 보인다
 */
export async function fetchStudentChecklist(
  classId: string,
  studentId: string,
): Promise<StudentChecklistItem[]> {
  const client = requireSupabase();
  const [assessmentResult, submissionResult] = await Promise.all([
    client
      .from('assessments')
      .select('id, subject, title, description, kind, due_date')
      .eq('class_id', classId)
      .order('due_date', { ascending: true, nullsFirst: false }),
    client
      .from('submissions')
      .select('id, assessment_id, student_id, status, note')
      .eq('class_id', classId)
      .eq('student_id', studentId),
  ]);
  if (assessmentResult.error) throw assessmentResult.error;
  if (submissionResult.error) throw submissionResult.error;

  type AssessmentLite = {
    id: string;
    subject: string;
    title: string;
    description: string;
    kind: string;
    due_date: string | null;
  };
  const byAssessment = new Map<string, SubmissionRow>();
  for (const row of (submissionResult.data as SubmissionRow[] | null) ?? []) {
    byAssessment.set(row.assessment_id, row);
  }

  return ((assessmentResult.data as AssessmentLite[] | null) ?? []).map((row) => {
    const submission = byAssessment.get(row.id);
    return {
      id: row.id,
      assessmentId: row.id,
      title: row.title,
      subject: row.subject,
      due: row.due_date ?? '',
      note: row.description || undefined,
      submitted: submission?.status === 'submitted' || submission?.status === 'late',
      serverStatus: submission?.status ?? 'pending',
    };
  });
}

/**
 * 제출 체크 토글.
 * 0015 이후 UPDATE는 status·note·submitted_at만 된다.
 * 이미 있는 행은 그 칸만 고치고, 없을 때만 class_id를 넣어 새로 만든다.
 */
export async function setSubmissionChecked(input: {
  classId: string;
  assessmentId: string;
  studentId: string;
  checked: boolean;
}): Promise<void> {
  const client = requireSupabase();
  const status = input.checked ? 'submitted' : 'pending';
  const submittedAt = input.checked ? new Date().toISOString() : null;
  const updated = await client
    .from('submissions')
    .update({ status, submitted_at: submittedAt })
    .eq('assessment_id', input.assessmentId)
    .eq('student_id', input.studentId)
    .select('id');
  if (updated.error) throw updated.error;
  if ((updated.data ?? []).length > 0) return;

  const inserted = await client.from('submissions').insert({
    class_id: input.classId,
    assessment_id: input.assessmentId,
    student_id: input.studentId,
    status,
    submitted_at: submittedAt,
  });
  if (!inserted.error) return;
  if (inserted.error.code !== '23505') throw inserted.error;

  const retry = await client
    .from('submissions')
    .update({ status, submitted_at: submittedAt })
    .eq('assessment_id', input.assessmentId)
    .eq('student_id', input.studentId);
  if (retry.error) throw retry.error;
}

/* ------------------------------------------------------------------ *
 * 담당 반 배정 (memberships) — 교장·교감이 교사의 반·역할을 지정·수정·해제
 * ------------------------------------------------------------------ */

export interface TeacherClassAssignment {
  membershipId: string;
  profileId: string;
  name: string;
  classId: string | null;
  classLabel: string;
  role: AppRole;
  status: ApprovalStatus;
  createdAt: string;
}

/** 학교(또는 내가 볼 수 있는) 교사 반 배정 전체 — RLS가 범위를 정한다 */
export async function fetchTeacherAssignments(): Promise<TeacherClassAssignment[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('memberships')
    .select(
      'id, class_id, profile_id, role, status, created_at, classes!memberships_class_id_fkey(label, grade, class_no), profiles!memberships_profile_id_fkey(display_name)',
    )
    .in('role', ['homeroom_teacher', 'subject_teacher'])
    .order('created_at', { ascending: true });
  if (error) throw error;

  type Row = {
    id: string;
    class_id: string | null;
    profile_id: string;
    role: AppRole;
    status: ApprovalStatus;
    created_at: string;
    classes?: { label: string | null; grade: number; class_no: number } | { label: string | null; grade: number; class_no: number }[] | null;
    profiles?: { display_name: string | null } | { display_name: string | null }[] | null;
  };

  const takeOne = <T,>(value: T | T[] | null | undefined): T | null =>
    Array.isArray(value) ? (value[0] ?? null) : (value ?? null);

  return ((data as unknown as Row[] | null) ?? []).map((row) => {
    const cls = takeOne(row.classes);
    const profile = takeOne(row.profiles);
    return {
      membershipId: row.id,
      profileId: row.profile_id,
      name: profile?.display_name ?? '이름 없음',
      classId: row.class_id,
      classLabel: cls?.label ?? (cls ? `${cls.grade}학년 ${cls.class_no}반` : '반 미지정'),
      role: row.role,
      status: row.status,
      createdAt: row.created_at,
    };
  });
}

async function syncHomeroomTeacherColumn(classId: string, profileId: string | null): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('classes').update({ homeroom_teacher_id: profileId }).eq('id', classId);
  if (error) throw error;
}

/**
 * 담임으로 배정하면 프로필 직급도 담임으로 올린다.
 * (교과 선생님이 담임을 맡았는데 앱이 교과 화면만 보여 주면 학생 승인을 할 수 없다)
 * 실패해도 배정 자체는 유지한다 — 직급 열은 관리자만 바꿀 수 있어 RLS가 막을 수 있다.
 */
async function promoteProfileForHomeroom(profileId: string): Promise<void> {
  const client = requireSupabase();
  await client
    .from('profiles')
    .update({ role: 'homeroom_teacher' })
    .eq('id', profileId)
    .eq('role', 'subject_teacher');
}

async function demoteProfileIfNoHomeroom(profileId: string): Promise<void> {
  const client = requireSupabase();
  const { count } = await client
    .from('memberships')
    .select('id', { count: 'exact', head: true })
    .eq('profile_id', profileId)
    .eq('role', 'homeroom_teacher')
    .eq('status', 'approved');
  if (count && count > 0) return;
  await client
    .from('profiles')
    .update({ role: 'subject_teacher' })
    .eq('id', profileId)
    .eq('role', 'homeroom_teacher');
}

export async function assignTeacherToClass(input: {
  profileId: string;
  classId: string;
  role: 'homeroom_teacher' | 'subject_teacher';
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('memberships').insert({
    school_id: await schoolIdOfClass(input.classId),
    class_id: input.classId,
    profile_id: input.profileId,
    role: input.role,
    status: 'approved',
  });
  if (error) throw error;

  if (input.role === 'homeroom_teacher') {
    await syncHomeroomTeacherColumn(input.classId, input.profileId);
    await promoteProfileForHomeroom(input.profileId);
  }
}

export async function updateTeacherAssignmentRole(input: {
  membershipId: string;
  profileId: string;
  classId: string;
  role: 'homeroom_teacher' | 'subject_teacher';
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('memberships').update({ role: input.role }).eq('id', input.membershipId);
  if (error) throw error;

  if (input.role === 'homeroom_teacher') {
    await syncHomeroomTeacherColumn(input.classId, input.profileId);
    await promoteProfileForHomeroom(input.profileId);
  } else {
    // 담임에서 교과로 내리면 학급의 담임 열이 그대로면 안 된다
    const { data } = await client
      .from('classes')
      .select('homeroom_teacher_id')
      .eq('id', input.classId)
      .maybeSingle();
    if ((data as { homeroom_teacher_id: string | null } | null)?.homeroom_teacher_id === input.profileId) {
      await syncHomeroomTeacherColumn(input.classId, null);
    }
    await demoteProfileIfNoHomeroom(input.profileId);
  }
}

export async function removeTeacherAssignment(input: {
  membershipId: string;
  profileId: string;
  classId: string | null;
  role: AppRole;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('memberships').delete().eq('id', input.membershipId);
  if (error) throw error;

  if (input.classId) {
    const { data } = await client
      .from('classes')
      .select('homeroom_teacher_id')
      .eq('id', input.classId)
      .maybeSingle();
    if ((data as { homeroom_teacher_id: string | null } | null)?.homeroom_teacher_id === input.profileId) {
      await syncHomeroomTeacherColumn(input.classId, null);
    }
  }
  if (input.role === 'homeroom_teacher') await demoteProfileIfNoHomeroom(input.profileId);
}

async function schoolIdOfClass(classId: string): Promise<string> {
  const client = requireSupabase();
  const { data, error } = await client.from('classes').select('school_id').eq('id', classId).maybeSingle();
  if (error) throw error;
  const row = data as { school_id: string } | null;
  if (!row?.school_id) throw new Error('반 정보를 찾을 수 없어요.');
  return row.school_id;
}

/* ------------------------------------------------------------------ *
 * TV 보드 실데이터 — classes · profiles(교사) · timetable_overrides
 * ------------------------------------------------------------------ */

export interface BoardRosterClass {
  id: string;
  grade: number;
  classNo: number;
  label: string;
  shortLabel: string;
  homeroomTeacherId: string | null;
}

export interface BoardRosterTeacher {
  id: string;
  name: string;
  subject: string | null;
  role: AppRole;
  homeroomClassId: string | null;
}

export interface BoardRoster {
  classes: BoardRosterClass[];
  teachers: BoardRosterTeacher[];
  /** 보드에 올린 학년도·학기 */
  academicYear: number | null;
  semester: number | null;
}

/**
 * 보드에 올릴 반·교사 명단.
 * - 반은 최신 학년도·학기의 것만 쓴다 (학기 바뀐 지난 반이 TV에 섞이지 않게)
 * - 교사는 승인된 담임·교과 프로필 + 승인된 반 소속
 * - RLS상 교장·교감은 전체, 담임·교과는 자기가 볼 수 있는 반/교사만 나온다
 */
export async function fetchBoardRoster(): Promise<BoardRoster> {
  const client = requireSupabase();
  const { data: classData, error: classError } = await client
    .from('classes')
    .select('id, grade, class_no, label, homeroom_teacher_id, academic_year, semester')
    .order('academic_year', { ascending: false })
    .order('semester', { ascending: false })
    .order('grade', { ascending: true })
    .order('class_no', { ascending: true });
  if (classError) throw classError;

  type ClassLite = {
    id: string;
    grade: number;
    class_no: number;
    label: string | null;
    homeroom_teacher_id: string | null;
    academic_year: number;
    semester: number;
  };
  const classRows = (classData as ClassLite[] | null) ?? [];
  const academicYear = classRows.reduce((max, row) => Math.max(max, row.academic_year), 0) || null;
  const sameYear = academicYear ? classRows.filter((row) => row.academic_year === academicYear) : [];
  const semester = sameYear.reduce((max, row) => Math.max(max, row.semester), 0) || null;
  const classes: BoardRosterClass[] = sameYear
    .filter((row) => row.semester === semester)
    .map((row) => ({
      id: row.id,
      grade: row.grade,
      classNo: row.class_no,
      label: row.label ?? `${row.grade}학년 ${row.class_no}반`,
      shortLabel: `${row.grade}-${row.class_no}`,
      homeroomTeacherId: row.homeroom_teacher_id,
    }));

  const { data: teacherData, error: teacherError } = await client
    .from('profiles')
    .select('id, display_name, subject, role')
    .in('role', ['homeroom_teacher', 'subject_teacher'])
    .eq('status', 'approved')
    .order('display_name', { ascending: true });
  if (teacherError) throw teacherError;

  type TeacherLite = { id: string; display_name: string; subject: string | null; role: AppRole };
  const homeroomByTeacher = new Map<string, string>();
  for (const cls of classes) {
    if (cls.homeroomTeacherId) homeroomByTeacher.set(cls.homeroomTeacherId, cls.id);
  }

  const teachers: BoardRosterTeacher[] = ((teacherData as TeacherLite[] | null) ?? []).map((row) => ({
    id: row.id,
    name: row.display_name,
    subject: row.subject ?? null,
    role: row.role,
    homeroomClassId: homeroomByTeacher.get(row.id) ?? null,
  }));

  return { classes, teachers, academicYear, semester };
}

export interface BoardOverride {
  classId: string;
  date: string;
  period: number;
  kind: TimetableChangeKind;
  subject: string | null;
  teacherName: string | null;
  room: string | null;
  note: string | null;
}

/** 그날의 보강·결강·단축·특별실 — 보드는 이 행만 실시간으로 반영한다 */
export async function fetchBoardOverrides(date: string): Promise<BoardOverride[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('timetable_overrides')
    .select('class_id, date, period, kind, subject, teacher_name, room, note')
    .eq('date', date)
    .order('period', { ascending: true });
  if (error) throw error;

  type Row = {
    class_id: string;
    date: string;
    period: number;
    kind: TimetableChangeKind;
    subject: string | null;
    teacher_name: string | null;
    room: string | null;
    note: string | null;
  };
  return ((data as Row[] | null) ?? []).map((row) => ({
    classId: row.class_id,
    date: isoDate(row.date),
    period: row.period,
    kind: row.kind,
    subject: row.subject,
    teacherName: row.teacher_name,
    room: row.room,
    note: row.note,
  }));
}

/* ------------------------------------------------------------------ *
 * 가정통신문 동의·제출 현황 (담임·관리자) — 0006 newsletter_submissions
 *  · RLS: 교장·교감은 학교 전체, 담임은 자기 반 학생의 제출 행만 읽는다.
 *  · 학생 수(분모)는 내가 볼 수 있는 승인 학생 프로필에서 센다.
 * ------------------------------------------------------------------ */

export interface NewsletterStatusRow {
  newsletterId: string;
  title: string;
  responseKind: '동의' | '제출';
  responseDeadline: string | null;
  submitted: number;
  eligible: number;
}

/** 승인 학생의 학년 목록 — RLS가 허용한 범위(담임=담당 반, 관리자=학교 전체)만 나온다 */
export async function fetchApprovedStudentGrades(): Promise<number[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('profiles')
    .select('grade')
    .eq('role', 'student')
    .eq('status', 'approved');
  if (error) throw error;
  return ((data as { grade: number | null }[] | null) ?? [])
    .map((row) => row.grade)
    .filter((grade): grade is number => typeof grade === 'number');
}

/** 통신문별 제출 인원 수 */
export async function fetchNewsletterSubmissionCounts(
  newsletterIds: string[],
): Promise<Record<string, number>> {
  if (newsletterIds.length === 0) return {};
  const client = requireSupabase();
  const { data, error } = await client
    .from('newsletter_submissions')
    .select('newsletter_id')
    .in('newsletter_id', newsletterIds);
  if (error) {
    if (isMissingTableError(error)) return {};
    throw error;
  }
  const counts: Record<string, number> = {};
  for (const row of (data as { newsletter_id: string }[] | null) ?? []) {
    counts[row.newsletter_id] = (counts[row.newsletter_id] ?? 0) + 1;
  }
  return counts;
}

/**
 * 담임·관리자용 동의·제출 현황 — 회신이 필요한 통신문만, 최근 것부터.
 * 분모(eligible)는 내가 볼 수 있는 승인 학생 중 그 통신문 대상 학년의 수.
 */
export async function fetchNewsletterStatus(limit = 4): Promise<NewsletterStatusRow[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('newsletters')
    .select('id, title, target_grades, response_kind, response_deadline, requires_response, published_at, created_at')
    .eq('requires_response', true)
    .order('published_at', { ascending: false, nullsFirst: false })
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    if (isUnknownColumnErrorAmong(error, ['requires_response', 'target_grades'])) return [];
    if (isMissingTableError(error, 'newsletters')) return [];
    throw error;
  }

  type Row = {
    id: string;
    title: string;
    target_grades: number[] | null;
    response_kind: string | null;
    response_deadline: string | null;
    requires_response: boolean;
  };
  const rows = ((data as Row[] | null) ?? []).filter((row) => row.requires_response);
  if (rows.length === 0) return [];

  const [counts, grades] = await Promise.all([
    fetchNewsletterSubmissionCounts(rows.map((row) => row.id)),
    fetchApprovedStudentGrades(),
  ]);

  return rows.map((row) => {
    const gradesForRow = sanitizeGrades(row.target_grades);
    const eligible =
      row.target_grades === null || gradesForRow.length === 0
        ? grades.length
        : grades.filter((grade) => gradesForRow.includes(grade)).length;
    return {
      newsletterId: row.id,
      title: row.title,
      responseKind: row.response_kind === '제출' ? '제출' : '동의',
      responseDeadline: row.response_deadline ?? null,
      submitted: counts[row.id] ?? 0,
      eligible,
    };
  });
}

/* ------------------------------------------------------------------ *
 * 선생님 개인톡 상담 시간 (teacher_office_hours — 0007)
 *  · 학교 구성원은 같은 학교 선생님의 상담 시간을 읽고, 선생님 본인만 저장한다.
 * ------------------------------------------------------------------ */

export interface OfficeHoursRecord {
  teacherId: string;
  /** 'HH:MM' */
  start: string;
  /** 'HH:MM' */
  end: string;
  enabled: boolean;
}

function hhmm(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
  if (!match) return fallback;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
}

export async function fetchTeacherOfficeHours(teacherId: string): Promise<OfficeHoursRecord | null> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('teacher_office_hours')
    .select('teacher_id, start_time, end_time, auto_reply_enabled')
    .eq('teacher_id', teacherId)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error, 'teacher_office_hours')) return null;
    throw error;
  }
  const row = data as
    | { teacher_id: string; start_time: string; end_time: string; auto_reply_enabled: boolean }
    | null;
  if (!row) return null;
  return {
    teacherId: row.teacher_id,
    start: hhmm(row.start_time, '08:30'),
    end: hhmm(row.end_time, '16:30'),
    enabled: row.auto_reply_enabled !== false,
  };
}

/** 선생님 본인 상담 시간 저장 (teacher_office_hours upsert) */
export async function saveTeacherOfficeHours(input: {
  teacherId: string;
  schoolId: string;
  start: string;
  end: string;
  enabled: boolean;
}): Promise<OfficeHoursRecord> {
  const client = requireSupabase();
  const payload = {
    teacher_id: input.teacherId,
    school_id: input.schoolId,
    start_time: input.start,
    end_time: input.end,
    auto_reply_enabled: input.enabled,
    updated_at: new Date().toISOString(),
  };
  const { data, error } = await client
    .from('teacher_office_hours')
    .upsert(payload, { onConflict: 'teacher_id' })
    .select('teacher_id, start_time, end_time, auto_reply_enabled')
    .single();
  if (error) throw error;
  const row = data as { teacher_id: string; start_time: string; end_time: string; auto_reply_enabled: boolean };
  return {
    teacherId: row.teacher_id,
    start: hhmm(row.start_time, input.start),
    end: hhmm(row.end_time, input.end),
    enabled: row.auto_reply_enabled !== false,
  };
}

/* ------------------------------------------------------------------ *
 * 다중 단톡방 (chat_rooms · chat_room_members · messages.room_id — 0007)
 *  · 반 톡(kind='class')은 기존 `messages.class_id` 경로를 그대로 쓰고,
 *    여기서는 교사·임원·동아리·직접 만든 방을 다룬다.
 * ------------------------------------------------------------------ */

export type ChatRoomKindDb = 'class' | 'teachers' | 'leadership' | 'club' | 'custom';

export interface ChatRoomSummary {
  id: string;
  kind: ChatRoomKindDb;
  name: string;
  classId: string | null;
  memberCount: number;
  /** 내가 이 방에서 갖는 역할 */
  myRole: 'member' | 'owner' | 'teacher' | 'read_only';
}

/** 내가 참여(승인)한 단톡방 — 반 톡은 제외 */
export async function fetchMyChatRooms(myId: string): Promise<ChatRoomSummary[]> {
  const client = requireSupabase();
  const { data: memberData, error: memberError } = await client
    .from('chat_room_members')
    .select('room_id, role')
    .eq('profile_id', myId)
    .eq('status', 'approved');
  if (memberError) {
    if (isMissingTableError(memberError, 'chat_room_members')) return [];
    throw memberError;
  }
  const myRooms = (memberData as { room_id: string; role: ChatRoomSummary['myRole'] }[] | null) ?? [];
  if (myRooms.length === 0) return [];
  const roleByRoom = new Map(myRooms.map((row) => [row.room_id, row.role]));

  const { data: roomData, error: roomError } = await client
    .from('chat_rooms')
    .select('id, kind, name, class_id, is_active')
    .in('id', myRooms.map((row) => row.room_id))
    .eq('is_active', true)
    .order('created_at', { ascending: true });
  if (roomError) {
    if (isMissingTableError(roomError, 'chat_rooms')) return [];
    throw roomError;
  }

  type RoomRow = { id: string; kind: ChatRoomKindDb; name: string; class_id: string | null; is_active: boolean };
  const rooms = ((roomData as RoomRow[] | null) ?? []).filter((room) => room.kind !== 'class');
  if (rooms.length === 0) return [];

  // 방 참여자는 방 구성원이면 읽을 수 있다 (0007 room_members_select) — 인원 수만 센다.
  const { data: countData } = await client
    .from('chat_room_members')
    .select('room_id')
    .in('room_id', rooms.map((room) => room.id))
    .eq('status', 'approved');
  const countByRoom = new Map<string, number>();
  for (const row of (countData as { room_id: string }[] | null) ?? []) {
    countByRoom.set(row.room_id, (countByRoom.get(row.room_id) ?? 0) + 1);
  }

  return rooms.map((room) => ({
    id: room.id,
    kind: room.kind,
    name: room.name,
    classId: room.class_id,
    memberCount: countByRoom.get(room.id) ?? 1,
    myRole: roleByRoom.get(room.id) ?? 'member',
  }));
}

type MessageJoinRow2 = {
  id: string;
  author_id: string;
  body: string;
  created_at: string;
  deleted_at: string | null;
  profiles?: { display_name: string | null; role: AppRole | null } | { display_name: string | null; role: AppRole | null }[] | null;
};

export async function fetchRoomMessages(roomId: string, myId: string): Promise<ChatMessage[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('messages')
    .select('id, author_id, body, created_at, deleted_at, profiles!messages_author_id_fkey(display_name, role)')
    .eq('room_id', roomId)
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) {
    if (isMissingTableError(error, 'messages')) return [];
    throw error;
  }
  return ((data as MessageJoinRow2[] | null) ?? []).map((row) => mapMessageRow(row as MessageJoinRow, myId));
}

export async function insertRoomMessage(input: {
  roomId: string;
  authorId: string;
  body: string;
}): Promise<ChatMessage> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('messages')
    .insert({ room_id: input.roomId, class_id: null, author_id: input.authorId, body: input.body })
    .select('id, author_id, body, created_at, deleted_at, profiles!messages_author_id_fkey(display_name, role)')
    .single();
  if (error) throw error;
  return mapMessageRow(data as MessageJoinRow, input.authorId);
}

export function subscribeToRoomMessages(roomId: string, onChange: () => void): Unsubscribe {
  return subscribe(`messages:room:${roomId}`, (channel) =>
    channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'messages', filter: `room_id=eq.${roomId}` },
      () => onChange(),
    ),
  );
}

/* ------------------------------------------------------------------ *
 * 선생님 1:1 개인톡 (direct_messages — 0007)
 *  · 보낸 사람·받는 사람만 읽는다. 교사·관리자도 남의 개인톡은 열 수 없다.
 * ------------------------------------------------------------------ */

export interface DirectPeer {
  id: string;
  name: string;
  /** 방 이름 아래 설명 — '수학'·'담임 · 2학년 1반' */
  subject: string;
}

/**
 * 1:1 개인톡을 열 수 있는 선생님.
 *  - 우리 반 담임(classes.homeroom_teacher_id)과 이미 대화한 상대만 나온다.
 *  - 학생은 같은 반 구성원의 프로필만 읽을 수 있어(0003 profiles_select_classmate),
 *    담임 선생님 프로필은 읽히고 다른 반 선생님은 이름 없이 나오지 않는다.
 */
export async function fetchDirectPeers(classId: string | null, myId: string): Promise<DirectPeer[]> {
  const client = requireSupabase();
  const ids = new Set<string>();

  if (classId) {
    const { data } = await client
      .from('classes')
      .select('homeroom_teacher_id')
      .eq('id', classId)
      .maybeSingle();
    const homeroom = (data as { homeroom_teacher_id: string | null } | null)?.homeroom_teacher_id;
    if (homeroom && homeroom !== myId) ids.add(homeroom);
  }

  const { data: existing, error: dmError } = await client
    .from('direct_messages')
    .select('sender_id, recipient_id')
    .or(`sender_id.eq.${myId},recipient_id.eq.${myId}`)
    .limit(200);
  if (!dmError) {
    for (const row of (existing as { sender_id: string; recipient_id: string }[] | null) ?? []) {
      const peer = row.sender_id === myId ? row.recipient_id : row.sender_id;
      if (peer && peer !== myId) ids.add(peer);
    }
  }

  if (ids.size === 0) return [];
  const { data: profiles, error } = await client
    .from('profiles')
    .select('id, display_name, subject, role')
    .in('id', [...ids]);
  if (error) {
    if (isMissingTableError(error, 'profiles')) return [];
    throw error;
  }
  type Row = { id: string; display_name: string | null; subject: string | null; role: AppRole };
  return ((profiles as Row[] | null) ?? []).map((row) => ({
    id: row.id,
    name: row.display_name ? `${row.display_name} 선생님` : '선생님',
    subject: row.subject ?? (row.role === 'homeroom_teacher' ? '담임' : '교과'),
  }));
}

interface DirectMessageRow {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
}

function mapDirectRow(row: DirectMessageRow, myId: string, peerName: string, myName: string): ChatMessage {
  const isMine = row.sender_id === myId;
  return {
    id: row.id,
    authorId: row.sender_id,
    authorName: isMine ? myName : peerName,
    role: 'teacher',
    text: row.body,
    createdAt: timeFromTimestamp(row.created_at),
    isMine,
  };
}

export async function fetchDirectMessages(input: {
  peerId: string;
  myId: string;
  peerName: string;
  myName: string;
}): Promise<ChatMessage[]> {
  const client = requireSupabase();
  const { peerId, myId } = input;
  const { data, error } = await client
    .from('direct_messages')
    .select('id, sender_id, recipient_id, body, created_at')
    .or(
      `and(sender_id.eq.${myId},recipient_id.eq.${peerId}),and(sender_id.eq.${peerId},recipient_id.eq.${myId})`,
    )
    .is('deleted_at', null)
    .order('created_at', { ascending: true })
    .limit(200);
  if (error) {
    if (isMissingTableError(error, 'direct_messages')) return [];
    throw error;
  }
  return ((data as DirectMessageRow[] | null) ?? []).map((row) =>
    mapDirectRow(row, myId, input.peerName, input.myName),
  );
}

export async function insertDirectMessage(input: {
  peerId: string;
  myId: string;
  peerName: string;
  myName: string;
  body: string;
  schoolId: string;
}): Promise<ChatMessage> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('direct_messages')
    .insert({
      school_id: input.schoolId,
      sender_id: input.myId,
      recipient_id: input.peerId,
      body: input.body,
    })
    .select('id, sender_id, recipient_id, body, created_at')
    .single();
  if (error) throw error;
  return mapDirectRow(data as DirectMessageRow, input.myId, input.peerName, input.myName);
}

export function subscribeToDirectMessages(
  peerId: string,
  myId: string,
  onChange: () => void,
): Unsubscribe {
  return subscribe(`direct_messages:${myId}:${peerId}`, (channel) =>
    channel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'direct_messages', filter: `sender_id=eq.${myId}` },
        () => onChange(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'direct_messages', filter: `recipient_id=eq.${myId}` },
        () => onChange(),
      ),
  );
}
