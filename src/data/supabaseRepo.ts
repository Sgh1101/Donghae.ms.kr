/**
 * Supabase 읽기·쓰기 (동해온)
 *
 * 화면(UI)은 `src/types.ts`의 모양만 알고, 서버 행(row) ↔ 화면 모델 변환은 모두 여기서 한다.
 * 권한은 서버 RLS가 최종 판정한다 — 여기서 하는 검사는 "화면을 다르게 보여 주기 위한" 보조일 뿐이다.
 */

import type { RealtimeChannel } from '@supabase/supabase-js';

import { requireSupabase, supabase, type StudentNumber } from '../lib/supabase';
import { clearPendingRegistration, loadPendingRegistration } from './pendingRegistration';
import type {
  AcademicEvent,
  Assignment,
  ChatMessage,
  ChatRole,
  ClassTimetable,
  ExamScope,
  NoticeAttachment,
  NoticeCategory,
  PrincipalMessage,
  SchoolNotice,
  TimetableChangeKind,
  TimetableOverride,
  Weekday,
} from '../types';

/* ------------------------------------------------------------------ *
 * 서버 행 타입 (0001·0002 스키마)
 * ------------------------------------------------------------------ */

export type AppRole = 'principal' | 'vice_principal' | 'homeroom_teacher' | 'subject_teacher' | 'student';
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
    return [{ id: typeof record.id === 'string' ? record.id : `att-${index}`, name, format, sizeLabel }];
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
  return ((data as NoticeRow[] | null) ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    summary: row.body.replace(/\s+/g, ' ').slice(0, 90),
    content: row.body,
    attachments: toAttachments(row.attachments),
    category: toNoticeCategory(row.category),
    date: isoDate(row.published_at ?? row.created_at),
    isNew: Date.now() - new Date(row.published_at ?? row.created_at).getTime() < 3 * 86_400_000,
  }));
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
): Promise<TimetableOverride[]> {
  const client = requireSupabase();
  const { data, error } = await client
    .from('timetable_overrides')
    .select('*')
    .gte('date', from)
    .lte('date', to)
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

const REPORT_REASONS = ['욕설·비하', '성희롱', '개인정보 노출', '스팸·광고', '기타'] as const;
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
 * 교사 작성 (공지·가정통신문·수행평가·시험범위·시간표 변경·교장 말씀)
 * ------------------------------------------------------------------ */

export async function createNotice(input: {
  schoolId: string;
  classId: string | null;
  title: string;
  body: string;
  authorId: string;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('notices').insert({
    school_id: input.schoolId,
    class_id: input.classId,
    scope: input.classId ? 'class' : 'school',
    category: '일반',
    title: input.title,
    body: input.body,
    attachments: [],
    published_at: new Date().toISOString(),
    author_id: input.authorId,
  });
  if (error) throw error;
}

export async function createNewsletter(input: {
  schoolId: string;
  targetGrade: number | null;
  title: string;
  body: string;
  authorId: string;
}): Promise<void> {
  const client = requireSupabase();
  const { error } = await client.from('newsletters').insert({
    school_id: input.schoolId,
    target_grade: input.targetGrade,
    title: input.title,
    body: input.body,
    published_at: new Date().toISOString(),
    author_id: input.authorId,
  });
  if (error) throw error;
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
    .limit(10);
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
