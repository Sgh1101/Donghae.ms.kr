/**
 * 교사 작성 폼 → Supabase 저장
 *
 * `TeacherKit`의 `FormPreview`는 화면 코드를 그대로 두고 `onSubmit`만 받는다.
 * 직급·담당 반 검사는 서버 RLS가 최종 판정하고, 여기서는 입력을 서버 컬럼으로 옮긴다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { parsePickedAttachment, uploadSchoolFile } from './attachments';
import {
  appendNewsletterAttachment,
  appendNoticeAttachment,
  classLabel as toClassLabel,
  createAssessment,
  createExamScope,
  createNewsletter,
  createNotice,
  createPrincipalMessage,
  fetchVisibleClasses,
  insertTimetableOverride,
  type ClassRow,
} from './supabaseRepo';
import type { TeacherFormId } from './teacher';
import { normalizeSourceUrl } from './newsletterSource';
import { describeSupabaseError } from '../lib/supabase';
import { useAuth } from '../state/AuthProvider';

function parseDateInput(value: string): string | null {
  const iso = /(\d{4})-(\d{1,2})-(\d{1,2})/.exec(value);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }
  const korean = /(\d{1,2})\s*월\s*(\d{1,2})\s*일/.exec(value);
  if (korean) {
    const year = new Date().getFullYear();
    return `${year}-${korean[1].padStart(2, '0')}-${korean[2].padStart(2, '0')}`;
  }
  return null;
}

function parsePeriod(value: string): number | null {
  const match = /(\d{1,2})/.exec(value);
  if (!match) return null;
  const period = Number(match[1]);
  return period >= 1 && period <= 12 ? period : null;
}

/** '1학년,2학년' · '전체 학년' → [1,2] · null(전 학년) */
function parseGrades(value?: string): number[] | null {
  if (!value || value.includes('전체')) return null;
  const grades = value
    .split(',')
    .map((part) => /([1-3])\s*학년/.exec(part)?.[1])
    .filter((grade): grade is string => Boolean(grade))
    .map(Number);
  const unique = Array.from(new Set(grades)).sort((a, b) => a - b);
  return unique.length > 0 ? unique : null;
}

function parseIsoDate(value: string | undefined): string | null {
  if (!value?.trim()) return null;
  const date = parseDateInput(value);
  if (!date) throw formError('날짜는 2026-12-15 또는 12월 15일 형식으로 입력해 주세요.');
  return date;
}

/** 입력 검증 오류 — 서버 오류 문구로 감싸지 않고 폼에 그대로 보여 준다. */
function formError(message: string): Error {
  return Object.assign(new Error(message), { formValidation: true });
}

async function attachUploadedFile(
  kind: 'notices' | 'newsletters',
  schoolId: string,
  rowId: string | null,
  raw: string | undefined,
): Promise<void> {
  const picked = parsePickedAttachment(raw);
  if (!picked) return;
  if (!rowId) {
    throw new Error('글은 저장됐지만 이 서버에서는 글 번호를 받지 못해 파일을 붙이지 못했어요.');
  }
  try {
    const file = await uploadSchoolFile({ schoolId, kind, rowId, file: picked });
    if (kind === 'notices') await appendNoticeAttachment(rowId, file);
    else await appendNewsletterAttachment(rowId, file);
  } catch (error) {
    const detail = error instanceof Error ? error.message : '파일을 올리지 못했어요.';
    throw new Error(`글은 저장됐지만 파일을 붙이지 못했어요. ${detail}`);
  }
}

function splitSubjectRoom(value: string): { subject: string; room: string | null } {
  const parts = value.split(/[·,]/).map((part) => part.trim()).filter(Boolean);
  return { subject: parts[0] ?? value.trim(), room: parts[1] ?? null };
}

export type TeacherFormSubmitter = (formId: TeacherFormId, values: Record<string, string>) => Promise<void>;

/** 로그인 교사의 실제 반. 미리보기에서는 비어 있고 화면이 샘플 이름을 쓴다. */
export function useLiveClassLabels(): {
  labels: string[];
  homeroomLabel: string | null;
  /** 내가 등록할 수 있는 반 행 — 담임·교과는 승인 소속, 교장·교감은 학교 전체 */
  rows: ClassRow[];
  /** 반 id → '2학년 1반' */
  labelById: Record<string, string>;
} {
  const auth = useAuth();
  const [labels, setLabels] = useState<string[]>([]);
  const [homeroomLabel, setHomeroomLabel] = useState<string | null>(null);
  const [rows, setRows] = useState<ClassRow[]>([]);

  useEffect(() => {
    if (!auth.serverMode) {
      setLabels([]);
      setHomeroomLabel(null);
      setRows([]);
      return undefined;
    }
    let cancelled = false;
    void fetchVisibleClasses()
      .then((all) => {
        if (cancelled) return;
        const mine = new Set(
          auth.memberships
            .filter((item) => item.status === 'approved' && item.class_id)
            .map((item) => item.class_id as string),
        );
        const viewAll = auth.role === 'principal' || auth.role === 'vice_principal';
        const picked = viewAll ? all : all.filter((row) => mine.has(row.id));
        setLabels(picked.map((row) => toClassLabel(row)));
        setRows(picked);
        const home = all.find((row) => row.homeroom_teacher_id != null && row.homeroom_teacher_id === auth.userId);
        setHomeroomLabel(home ? toClassLabel(home) : null);
      })
      .catch(() => {
        if (cancelled) return;
        setLabels([]);
        setHomeroomLabel(null);
        setRows([]);
      });
    return () => {
      cancelled = true;
    };
  }, [auth.serverMode, auth.role, auth.userId, auth.memberships]);

  const labelById = useMemo(() => {
    const map: Record<string, string> = {};
    rows.forEach((row) => {
      map[row.id] = toClassLabel(row);
    });
    return map;
  }, [rows]);

  return { labels, homeroomLabel, rows, labelById };
}

/**
 * 교사 작성 폼의 반 선택지(`target`·`class`)를 실제 반 목록으로 바꾼다.
 * 로그인 전(미리보기)에는 `undefined`라 폼 정의의 샘플 이름을 그대로 쓴다.
 * 교장·교감이 아니면 '학교 전체'는 FormPreview가 직급 권한으로 걸러 낸다.
 */
export function useClassChoiceSets(): Record<string, string[]> | undefined {
  const auth = useAuth();
  const live = useLiveClassLabels();
  return useMemo(
    () =>
      auth.serverMode
        ? { target: ['학교 전체', ...live.labels], class: live.labels }
        : undefined,
    [auth.serverMode, live.labels],
  );
}

export function useTeacherWrites(): { submit: TeacherFormSubmitter; enabled: boolean } {
  const auth = useAuth();
  const classesRef = useRef<ClassRow[] | null>(null);
  const enabled = auth.serverMode && auth.status === 'approved';

  const loadClasses = useCallback(async (): Promise<ClassRow[]> => {
    if (classesRef.current) return classesRef.current;
    const rows = await fetchVisibleClasses();
    classesRef.current = rows;
    return rows;
  }, []);

  const pickClass = useCallback(
    (classes: ClassRow[], label?: string): ClassRow | null => {
      if (label) {
        const matched = classes.find(
          (row) => toClassLabel(row) === label || `${row.class_no}반` === label || `${row.grade}학년 ${row.class_no}반` === label,
        );
        // 고른 이름과 맞는 반이 없으면 다른 반(first)으로 떨어뜨리지 않는다 —
        // 샘플 이름('2학년 1반')이 실제로는 다른 학교 반으로 저장되던 구멍을 막는다.
        return matched ?? null;
      }
      return classes.length === 1 ? classes[0] : null;
    },
    [],
  );

  const submit = useCallback<TeacherFormSubmitter>(
    async (formId, values) => {
      const profile = auth.profile;
      if (!profile?.school_id) throw new Error('학교 소속 정보가 없어 등록할 수 없어요.');
      if (!auth.userId) throw new Error('로그인 정보가 없어요.');

      // 주소 형식 오류는 서버 오류로 감싸지 않고 그대로 폼에 보여 준다.
      const newsletterSourceUrl =
        formId === 'newsletter' ? normalizeSourceUrl(values.sourceUrl) : null;

      try {
        switch (formId) {
          case 'notice': {
            const classes = await loadClasses();
            const target = values.target;
            const isSchoolWide = target === '학교 전체';
            if (isSchoolWide && !['principal', 'vice_principal'].includes(profile.role)) {
              throw new Error('학교 전체 공지는 교장·교감만 등록할 수 있어요.');
            }
            const cls = isSchoolWide ? null : pickClass(classes, target);
            if (!isSchoolWide && !cls) {
              throw formError(target ? `'${target}' 반을 찾지 못했어요. 담당 반을 다시 골라 주세요.` : '담당 반을 찾지 못했어요.');
            }
            const targetGrades = parseGrades(values.targetGrades);
            const applyDeadline = parseIsoDate(values.applyDeadline);
            const applyMethod = values.applyMethod?.trim() || null;
            if (applyMethod && applyMethod.length > 120) {
              throw formError('신청 방법은 120자 이내로 입력해 주세요.');
            }
            const noticeId = await createNotice({
              schoolId: profile.school_id,
              classId: cls?.id ?? null,
              title: values.title,
              body: values.body,
              authorId: auth.userId,
              targetGrades,
              applyDeadline,
              applyMethod,
            });
            await attachUploadedFile('notices', profile.school_id, noticeId, values.attachment);
            return;
          }
          case 'newsletter': {
            const targetGrades = parseGrades(values.targetGrades);
            const targetGrade = targetGrades?.length === 1 ? targetGrades[0] : null;
            const responseChoice = values.requiresResponse ?? '회신 없음';
            const requiresResponse = responseChoice === '동의' || responseChoice === '제출';
            const responseDeadline = requiresResponse ? parseIsoDate(values.responseDeadline) : null;
            if (requiresResponse && !responseDeadline) {
              throw formError('동의·제출을 고른 경우 회신 마감일을 입력해 주세요.');
            }
            const newsletterId = await createNewsletter({
              schoolId: profile.school_id,
              targetGrade,
              title: values.title,
              body: values.body,
              sourceUrl: newsletterSourceUrl,
              authorId: auth.userId,
              targetGrades,
              requiresResponse,
              responseKind: requiresResponse ? (responseChoice as '동의' | '제출') : null,
              responseDeadline,
            });
            await attachUploadedFile('newsletters', profile.school_id, newsletterId, values.attachment);
            return;
          }
          case 'assessment': {
            const classes = await loadClasses();
            const cls = pickClass(classes, values.class);
            if (!cls) throw formError(values.class ? `'${values.class}' 반을 찾지 못했어요.` : '담당 반을 찾지 못했어요.');
            const dueDate = parseDateInput(values.due);
            if (!dueDate) throw formError('마감일은 2026-12-15 또는 12월 15일 형식으로 입력해 주세요.');
            await createAssessment({
              classId: cls.id,
              subject: values.subject,
              title: values.title,
              description: values.guide,
              dueDate,
              authorId: auth.userId,
            });
            return;
          }
          case 'exam': {
            const classes = await loadClasses();
            const cls = pickClass(classes, values.class);
            if (!cls) throw formError(values.class ? `'${values.class}' 반을 찾지 못했어요.` : '담당 반을 찾지 못했어요.');
            const scope = values.note ? `${values.range} (${values.note})` : values.range;
            await createExamScope({
              classId: cls.id,
              examName: values.exam,
              subject: values.subject,
              scope,
              authorId: auth.userId,
            });
            return;
          }
          case 'timetable': {
            const classes = await loadClasses();
            const cls = pickClass(classes, values.class);
            if (!cls) throw formError(values.class ? `'${values.class}' 반을 찾지 못했어요.` : '담당 반을 찾지 못했어요.');
            const date = parseDateInput(values.date);
            if (!date) throw formError('날짜는 2026-12-08 형식으로 입력해 주세요.');
            const period = parsePeriod(values.period);
            if (!period) throw formError('교시를 골라 주세요.');
            const { subject, room } = splitSubjectRoom(values.subject);
            await insertTimetableOverride({
              classId: cls.id,
              date,
              period,
              kind: values.kind as '보강' | '결강' | '단축' | '특별실',
              subject: values.kind === '결강' ? undefined : subject,
              room: room ?? undefined,
              reason: values.reason,
              authorId: auth.userId,
            });
            return;
          }
          case 'principalMessage': {
            if (!['principal', 'vice_principal'].includes(profile.role)) {
              throw new Error('교장 선생님 말씀은 교장·교감만 등록할 수 있어요.');
            }
            await createPrincipalMessage({
              schoolId: profile.school_id,
              title: values.title,
              body: values.body,
              authorId: auth.userId,
            });
            return;
          }
          default:
            throw formError('알 수 없는 폼이에요.');
        }
      } catch (error) {
        if ((error as { formValidation?: boolean } | null)?.formValidation) throw error;
        if (error instanceof Error && !error.message.includes('fetch') && error.message.includes('등록')) {
          throw error;
        }
        throw new Error(describeSupabaseError(error));
      }
    },
    [auth.profile, auth.userId, loadClasses, pickClass],
  );

  return { submit, enabled };
}
