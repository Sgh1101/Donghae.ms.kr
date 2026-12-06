/**
 * '오늘 달라진 것' 요약 — 우리 학교 홈 최상단 카드의 재료
 *
 * Threads `@lawlow_korea_official` 피드백("첫 화면에서 오늘 바뀐 시간표나 마감이
 * 다가온 수행평가만 먼저 모아 볼 수 있으면 편하겠어요")을 반영한 계산기다.
 *
 * 카드에 모으는 것
 *  ① 오늘 날짜의 시간표 변경(보강·결강·단축·특별실). 오늘 변경이 없으면
 *     이번 주 다음 변경을 한 줄로 알려 준다.
 *  ② 마감이 D-3 이내로 남은 수행평가·과제, 신청 공지, 동의/제출 가정통신문.
 *
 * 화면과 분리해 두어 날짜만 바꿔 계산할 수 있게 한다. (테스트·미리보기 공용)
 */

import type {
  Assignment,
  DayPeriodOverride,
  Newsletter,
  NoticeCategory,
  SchoolNotice,
  TimetableChangeKind,
  TimetableOverride,
} from '../types';
import { targetGradesOf } from './audience';
import { daysUntilDate, formatDeadlineLabel } from './deadline';
import { toISODate, WEEKDAY_LABEL, weekdayOf } from './timetable';

export type TodayChangeTone = 'blue' | 'green' | 'orange' | 'red' | 'purple' | 'gray';

/** 카드의 한 줄이 눌렀을 때 이동할 화면 */
export type TodayChangeTarget = 'Timetable' | 'Notices' | 'Newsletters' | 'Class';

export interface TodayChangeItem {
  id: string;
  /** 'timetable'은 시간표 변경, 'deadline'은 마감 임박 */
  kind: 'timetable' | 'deadline';
  title: string;
  detail?: string;
  /** D-3 · D-DAY · 보강 · 결강 같은 알약 문구 */
  badge: string;
  tone: TodayChangeTone;
  target: TodayChangeTarget;
  /** 공지 줄에 함께 보여 줄 분류 (학사·행사·안전·일반) */
  category?: NoticeCategory;
}

export interface TodayChanges {
  /** '12월 6일 (일)' — 카드 제목 옆에 쓴다 */
  todayLabel: string;
  /** 오늘 날짜의 시간표 변경 */
  timetableItems: TodayChangeItem[];
  /** 이번 주(오늘~6일 뒤) 시간표 변경 전체 건수 */
  weekChangeCount: number;
  /** 오늘 이후 가장 가까운 시간표 변경 — 오늘 변경이 없을 때 한 줄 안내 */
  nextChange: TodayChangeItem | null;
  /** D-3 이내 마감 (최대 4건) */
  deadlineItems: TodayChangeItem[];
  /** D-3 이내 마감 전체 건수 (카드에 '+'로 남는 건수) */
  deadlineTotal: number;
  /** 시간표 변경 + 마감 임박 합계 */
  total: number;
}

const CHANGE_TONE: Record<TimetableChangeKind, TodayChangeTone> = {
  보강: 'blue',
  결강: 'red',
  단축: 'orange',
  특별실: 'purple',
};

const WEEKDAY_SHORT = ['일', '월', '화', '수', '목', '금', '토'] as const;

/** '12월 6일 (일)' — 오늘 날짜 라벨 */
export function todayLabelOf(now: Date): string {
  return `${now.getMonth() + 1}월 ${now.getDate()}일 (${WEEKDAY_SHORT[now.getDay()]})`;
}

/** '12/8 (화)' — 이번 주 변경 줄에 쓰는 짧은 날짜 */
function shortDate(iso: string): string {
  const weekday = weekdayOf(new Date(`${iso}T00:00:00`));
  const label = weekday ? WEEKDAY_LABEL[weekday].replace('요일', '') : '';
  return `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}${label ? ` (${label})` : ''}`;
}

function deadlineTone(days: number): TodayChangeTone {
  if (days <= 0) return 'red';
  if (days <= 1) return 'red';
  if (days <= 3) return 'orange';
  return 'blue';
}

/** 내 학년이 대상인지 — 학년이 비어 있으면 전 학년 대상 */
function targetsMe(item: { targetGrades?: number[] | null; targetGrade?: number | null }, grade: number | null): boolean {
  const grades = targetGradesOf(item);
  if (grades.length === 0) return true;
  if (grade === null) return true;
  return grades.includes(grade);
}

/** 시간표 변경 1건 → 카드 줄 */
function timetableItemOf(override: TimetableOverride, now: Date): TodayChangeItem {
  const isToday = override.date === toISODate(now);
  const when = isToday ? '오늘' : shortDate(override.date);
  const after =
    override.kind === '결강'
      ? '수업 없음'
      : [override.subject, override.room].filter(Boolean).join(' · ') || '수업';
  return {
    id: `tt-${override.id}`,
    kind: 'timetable',
    title: `${when} ${override.period}교시 ${override.kind}`,
    detail: [override.kind === '결강' ? override.originalSubject : `${override.originalSubject} → ${after}`, override.reason]
      .filter(Boolean)
      .join(' · '),
    badge: override.kind,
    tone: CHANGE_TONE[override.kind],
    target: 'Timetable',
  };
}

/**
 * 카드 재료를 계산한다.
 *
 * @param grade 내 학년 (없으면 학년 대상 글을 모두 포함 — 승인 전·미리보기)
 * @param doneNewsletterIds 동의/제출을 마친 가정통신문 id (마감 목록에서 뺀다)
 */
export function buildTodayChanges(params: {
  now: Date;
  overrides: TimetableOverride[];
  dayOverrides?: DayPeriodOverride[];
  grade?: number | null;
  assignments: Assignment[];
  notices: SchoolNotice[];
  newsletters: Newsletter[];
  doneNewsletterIds?: string[];
}): TodayChanges {
  const { now, overrides, grade = null, assignments, notices, newsletters, doneNewsletterIds = [] } = params;
  const todayIso = toISODate(now);
  const weekEndIso = toISODate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 6));

  // ① 시간표 변경 — 오늘 먼저, 없으면 이번 주 다음 변경을 안내한다.
  const weekOverrides = overrides
    .filter((override) => override.date >= todayIso && override.date <= weekEndIso)
    .sort((a, b) => (a.date === b.date ? a.period - b.period : a.date.localeCompare(b.date)));
  const todayOverrides = weekOverrides.filter((override) => override.date === todayIso);
  const nextOverride = weekOverrides.find((override) => override.date > todayIso) ?? null;
  const nextChange = nextOverride ? timetableItemOf(nextOverride, now) : null;

  // ② 마감 임박 — 수행평가·신청 공지·동의/제출 가정통신문을 한 목록으로.
  const deadlineCandidates: (TodayChangeItem & { days: number })[] = [];

  for (const assignment of assignments) {
    const days = daysUntilDate(assignment.due, now);
    if (days < 0 || days > 3) continue;
    deadlineCandidates.push({
      id: `as-${assignment.id}`,
      kind: 'deadline',
      title: `${assignment.subject} · ${assignment.title}`,
      detail: `${assignment.kind} 마감 · ${formatDeadlineLabel(assignment.due)}`,
      badge: days === 0 ? 'D-DAY' : `D-${days}`,
      tone: deadlineTone(days),
      target: 'Class',
      days,
    });
  }

  for (const notice of notices) {
    if (!notice.applyDeadline) continue;
    const days = daysUntilDate(notice.applyDeadline, now);
    if (days < 0 || days > 3) continue;
    if (!targetsMe(notice, grade)) continue;
    deadlineCandidates.push({
      id: `sn-${notice.id}`,
      kind: 'deadline',
      title: notice.title,
      detail: `신청 마감 · ${formatDeadlineLabel(notice.applyDeadline)}${
        notice.applyMethod ? ` · ${notice.applyMethod}` : ''
      }`,
      badge: days === 0 ? 'D-DAY' : `D-${days}`,
      tone: deadlineTone(days),
      target: 'Notices',
      category: notice.category,
      days,
    });
  }

  for (const newsletter of newsletters) {
    if (!newsletter.requiresResponse || !newsletter.responseDeadline) continue;
    if (doneNewsletterIds.includes(newsletter.id)) continue;
    const days = daysUntilDate(newsletter.responseDeadline, now);
    if (days < 0 || days > 3) continue;
    if (!targetsMe(newsletter, grade)) continue;
    const kind = newsletter.responseKind ?? '동의';
    deadlineCandidates.push({
      id: `nl-${newsletter.id}`,
      kind: 'deadline',
      title: newsletter.title,
      detail: `${kind} 회신 기한 · ${formatDeadlineLabel(newsletter.responseDeadline)}`,
      badge: days === 0 ? 'D-DAY' : `D-${days}`,
      tone: deadlineTone(days),
      target: 'Newsletters',
      days,
    });
  }

  deadlineCandidates.sort((a, b) => (a.days === b.days ? a.title.localeCompare(b.title) : a.days - b.days));
  const deadlineItems = deadlineCandidates.slice(0, 4).map(({ days: _days, ...item }) => item);
  const timetableItems = todayOverrides.map((override) => timetableItemOf(override, now));

  return {
    todayLabel: todayLabelOf(now),
    timetableItems,
    weekChangeCount: weekOverrides.length,
    nextChange,
    deadlineItems,
    deadlineTotal: deadlineCandidates.length,
    total: todayOverrides.length + deadlineCandidates.length,
  };
}
