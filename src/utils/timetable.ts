/**
 * 시간표 유틸 — 날짜·시각 계산과 "관리자 임시시간표 > NEIS(정규) 시간표" 병합.
 *
 * Phase 3에서 NEIS `misTimetable` 어댑터를 붙이는 방법
 *  1) API 응답(학급·요일·교시·과목·교실)을 `TimetableSlot[]`로 변환해
 *     `ClassTimetable.slots` 자리에 넣는다. (출처는 `source: 'neis'`)
 *  2) 관리자 화면에서 등록한 변경은 `TimetableOverride[]`로 넘긴다.
 *  3) 화면은 `resolveDay()`만 호출하면 날짜별 병합·현재 교시 판정이 끝난다.
 *     병합 규칙은 `mergeTimetableSlots()` 한 곳에만 있으므로 어댑터를 바꿔도 화면은 그대로다.
 *
 * 시각은 모두 'HH:MM' 문자열로 다루고, 계산할 때만 분 단위 숫자로 바꾼다.
 */

import { HOMEROOM_TIME, LUNCH_TIME, PERIOD_TIMES, baseLastPeriod } from '../data/bellSchedule';
import type {
  ClassTimetable,
  DayPeriodOverride,
  DayPlan,
  DayRelation,
  PeriodState,
  PeriodTime,
  ResolvedDay,
  ResolvedPeriod,
  TimetableChangeKind,
  TimetableOverride,
  TimetableSlot,
  Weekday,
} from '../types';

export const WEEKDAYS: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri'];

export const WEEKDAY_LABEL: Record<Weekday, string> = {
  mon: '월',
  tue: '화',
  wed: '수',
  thu: '목',
  fri: '금',
};

/** 변경 유형별 색 역할 (화면에서 PillTone으로 변환) */
export const CHANGE_TONE: Record<TimetableChangeKind, 'blue' | 'red' | 'orange' | 'purple'> = {
  보강: 'blue',
  결강: 'red',
  단축: 'orange',
  특별실: 'purple',
};

/** 'HH:MM' → 자정부터의 분. 형식이 틀리면 null */
export function parseTime(value: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/** 자정부터의 분 → 'HH:MM' */
export function formatMinutes(total: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(total)));
  const hours = Math.floor(clamped / 60);
  const minutes = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/** 기기 시간대 기준 YYYY-MM-DD */
export function toISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** YYYY-MM-DD → 그 날 0시 (기기 시간대) */
export function fromISODate(iso: string): Date {
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some((part) => Number.isNaN(part))) return new Date(iso);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** 월요일 0시 — reference가 속한 주의 시작 */
export function startOfSchoolWeek(reference: Date): Date {
  // getDay(): 일=0, 월=1 … 토=6 → 월요일까지의 오프셋
  const offset = (reference.getDay() + 6) % 7;
  return addDays(reference, -offset);
}

/**
 * 화면이 보여 줄 주의 월요일.
 * 주말에는 지난 주가 아니라 "다음 주" 시간표를 보여 준다. (토·일에는 지난 주 표가 쓸모없다)
 */
export function schoolWeekStart(reference: Date): Date {
  const monday = startOfSchoolWeek(reference);
  const day = reference.getDay();
  return day === 0 || day === 6 ? addDays(monday, 7) : monday;
}

/** 날짜 → 수업 요일. 주말이면 null */
export function weekdayOf(date: Date): Weekday | null {
  const day = date.getDay();
  if (day < 1 || day > 5) return null;
  return WEEKDAYS[day - 1];
}

export interface WeekDayInfo {
  date: string;
  weekday: Weekday;
  /** 1~12 */
  month: number;
  /** 1~31 */
  dayNumber: number;
  isToday: boolean;
}

/** 기준 날짜가 속한 주의 월~금 */
export function weekDates(reference: Date): WeekDayInfo[] {
  const monday = schoolWeekStart(reference);
  const todayIso = toISODate(reference);
  return WEEKDAYS.map((weekday, index) => {
    const date = addDays(monday, index);
    const iso = toISODate(date);
    return {
      date: iso,
      weekday,
      month: date.getMonth() + 1,
      dayNumber: date.getDate(),
      isToday: iso === todayIso,
    };
  });
}

/** '12월 9일 (수)' */
export function formatDateLabel(date: Date): string {
  const weekday = weekdayOf(date);
  const label = weekday ? ` (${WEEKDAY_LABEL[weekday]})` : '';
  return `${date.getMonth() + 1}월 ${date.getDate()}일${label}`;
}

export interface ResolveDayOptions {
  /** 날짜별 교시 수 (학사일정·교사 입력) */
  dayOverrides?: DayPeriodOverride[];
  /** 내 학년 — 학년별로 교시 수가 다를 때 쓴다. 없으면 전 학년 값만 적용 */
  grade?: number | null;
  /** 교시 시각 (기본값: 학교 일과표) */
  periods?: PeriodTime[];
}

/**
 * 날짜 하나의 일과(담임시간·점심·마지막 교시·하교 시각)를 만든다.
 *
 *  - 요일 기본값: 월·수·금 6교시, 화·목 7교시 (`bellSchedule.ts`)
 *  - 학사일정 오버라이드가 있으면 그 학년 값을 우선하고, 요일 기본값을 넘지 않게 자른다.
 *  - 요일은 `date`에서 계산한다 (학사일정 표의 '금' 표기는 틀린 곳이 있다).
 */
export function resolveDayPlan(
  dateIso: string,
  options: ResolveDayOptions = {},
): DayPlan {
  const { dayOverrides = [], grade = null, periods = PERIOD_TIMES } = options;
  const weekday = weekdayOf(fromISODate(dateIso));

  if (!weekday) {
    return {
      date: dateIso,
      weekday: null,
      lastPeriod: 0,
      periods: [],
      homeroom: null,
      lunch: null,
      dismissal: null,
      source: 'default',
      verified: true,
    };
  }

  const base = baseLastPeriod(weekday);
  const candidates = dayOverrides
    .filter((item) => item.date === dateIso)
    .filter(
      (item) =>
        item.grade === null || item.grade === undefined || (grade !== null && item.grade === grade),
    )
    // 학년 지정 값이 전 학년 값보다 우선
    .sort((a, b) => Number(a.grade === null) - Number(b.grade === null));
  const override = candidates[0];
  const lastPeriod = override ? Math.max(0, Math.min(base, override.lastPeriod)) : base;
  const dayPeriods = periods
    .filter((periodTime) => periodTime.period <= lastPeriod)
    .sort((a, b) => a.period - b.period);
  const last = dayPeriods[dayPeriods.length - 1];

  return {
    date: dateIso,
    weekday,
    lastPeriod,
    periods: dayPeriods,
    homeroom: lastPeriod > 0 ? { start: HOMEROOM_TIME.start, end: HOMEROOM_TIME.end } : null,
    lunch: lastPeriod >= 5 ? { start: LUNCH_TIME.start, end: LUNCH_TIME.end } : null,
    dismissal: last ? last.end : null,
    reason: override?.reason,
    source: override ? 'override' : 'default',
    verified: override ? override.verified : true,
  };
}

/**
 * 우선순위 병합 — **관리자 임시시간표 > NEIS(정규) 시간표**
 *
 * - `timetable.slots`가 NEIS 어댑터가 채운 정규 시간표다. (없으면 샘플)
 * - `overrides`는 관리자가 등록한 날짜별 변경. 같은 날짜·교시가 있으면 정규 칸을 덮어쓴다.
 * - 정규 칸도 변경도 없는 교시는 `hasClass: false`로 남겨 화면에서 빈칸으로 그린다.
 *   (7교시까지 자리가 있는데 수업이 없는 경우 = 자습·단축 등)
 * - 결강은 과목을 '수업 없음'으로 바꾸고 원래 과목은 `change.originalSubject`에 보존한다.
 */
export function mergeTimetableSlots(
  timetable: ClassTimetable,
  overrides: TimetableOverride[],
  date: string,
  plan?: DayPlan,
): ResolvedPeriod[] {
  const weekday = weekdayOf(fromISODate(date));
  if (!weekday) return [];
  // 그날 마지막 교시까지만 만든다 (월·수·금 6교시, 화·목 7교시, 시험일 4교시 …)
  const lastPeriod = plan?.lastPeriod ?? baseLastPeriod(weekday);

  const baseByPeriod = new Map<number, TimetableSlot>();
  timetable.slots
    .filter((slot) => slot.day === weekday)
    .forEach((slot) => baseByPeriod.set(slot.period, slot));

  // 같은 날짜·교시에 변경이 여러 건이면 가장 나중에 등록된 것이 이긴다.
  const overrideByPeriod = new Map<number, TimetableOverride>();
  overrides
    .filter((override) => override.date === date && override.day === weekday)
    .forEach((override) => {
      const previous = overrideByPeriod.get(override.period);
      // 문자열이 아니라 시각으로 비교한다 (표기 시간대가 달라도 순서가 맞도록).
      const previousAt = previous ? Date.parse(previous.createdAt) : Number.NEGATIVE_INFINITY;
      const currentAt = Date.parse(override.createdAt);
      if (!previous || !(previousAt >= currentAt)) {
        overrideByPeriod.set(override.period, override);
      }
    });

  return timetable.periods
    .slice()
    .filter((periodTime) => periodTime.period <= lastPeriod)
    .sort((a, b) => a.period - b.period)
    .map<ResolvedPeriod>((periodTime) => {
      const base = baseByPeriod.get(periodTime.period);
      const override = overrideByPeriod.get(periodTime.period);

      if (override) {
        const canceled = override.kind === '결강';
        return {
          day: weekday,
          period: periodTime.period,
          start: override.start ?? periodTime.start,
          end: override.end ?? periodTime.end,
          hasClass: !canceled,
          subject: canceled ? '수업 없음' : (override.subject ?? base?.subject ?? '수업'),
          teacher: canceled ? undefined : (override.teacher ?? base?.teacher),
          room: canceled ? undefined : (override.room ?? base?.room),
          source: 'admin',
          change: {
            kind: override.kind,
            originalSubject: override.originalSubject,
            reason: override.reason,
          },
          state: 'upcoming',
        };
      }

      if (!base) {
        return {
          day: weekday,
          period: periodTime.period,
          start: periodTime.start,
          end: periodTime.end,
          hasClass: false,
          subject: '수업 없음',
          source: 'neis',
          state: 'upcoming',
        };
      }

      return {
        day: weekday,
        period: periodTime.period,
        start: periodTime.start,
        end: periodTime.end,
        hasClass: true,
        subject: base.subject,
        teacher: base.teacher,
        room: base.room,
        source: base.source ?? 'neis',
        state: 'upcoming',
      };
    });
}

/**
 * 날짜 하나를 오늘과 비교해 교시별 상태(past/now/next/upcoming)까지 채운다.
 * `now`를 인자로 받으므로 화면·테스트 어디서든 같은 결과가 나온다.
 */
export function resolveDay(
  timetable: ClassTimetable,
  overrides: TimetableOverride[],
  date: string,
  now: Date = new Date(),
  options: ResolveDayOptions = {},
): ResolvedDay {
  const weekday = weekdayOf(fromISODate(date));
  const todayIso = toISODate(now);
  const plan = resolveDayPlan(date, { ...options, periods: options.periods ?? timetable.periods });

  let relation: DayRelation;
  if (!weekday) relation = 'closed';
  else if (date === todayIso) relation = 'today';
  else if (date < todayIso) relation = 'past';
  else relation = 'future';

  if (!weekday) {
    return { date, weekday: null, relation, periods: [], changeCount: 0, plan };
  }

  const periods = mergeTimetableSlots(timetable, overrides, date, plan);
  const changeCount = periods.filter((period) => period.change).length;

  if (relation !== 'today') {
    const state: PeriodState = relation === 'past' ? 'past' : 'upcoming';
    return {
      date,
      weekday,
      relation,
      periods: periods.map((period) => ({ ...period, state })),
      changeCount,
      plan,
    };
  }

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const current = periods.find((period) => {
    const start = parseTime(period.start);
    const end = parseTime(period.end);
    return start !== null && end !== null && nowMinutes >= start && nowMinutes < end;
  });
  const next = periods.find((period) => {
    const start = parseTime(period.start);
    return start !== null && nowMinutes < start;
  });

  const withState = periods.map<ResolvedPeriod>((period) => {
    const end = parseTime(period.end);
    let state: PeriodState;
    if (current && current.period === period.period) state = 'now';
    else if (next && next.period === period.period) state = 'next';
    else if (end !== null && nowMinutes >= end) state = 'past';
    else state = 'upcoming';
    return { ...period, state };
  });

  return {
    date,
    weekday,
    relation,
    periods: withState,
    currentPeriod: current?.period,
    nextPeriod: next?.period,
    changeCount,
    plan,
  };
}

/**
 * 화면 위쪽 "오늘 몇 교시까지" 요약
 * 오늘이 주말·휴업일이면 다음 수업일의 일과를 돌려준다 (TV·현관 보드와 같은 규칙).
 */
export function dayPlanSummary(
  timetable: ClassTimetable,
  overrides: TimetableOverride[],
  now: Date,
  options: ResolveDayOptions = {},
): { plan: DayPlan; label: string; isToday: boolean } {
  const today = resolveDay(timetable, overrides, toISODate(now), now, options);
  if (today.relation !== 'closed' && today.plan.lastPeriod > 0) {
    return { plan: today.plan, label: '오늘', isToday: true };
  }
  const next = nextSchoolDay(timetable, overrides, now, options);
  if (next && next.weekday) {
    return {
      plan: next.plan,
      label: `다음 수업일 ${WEEKDAY_LABEL[next.weekday]}요일`,
      isToday: false,
    };
  }
  return { plan: today.plan, label: '오늘', isToday: today.relation !== 'closed' };
}

/** 기준 날짜 다음의 수업일 (오늘 제외) — 주말·수업 없는 날 건너뛴다 */
export function nextSchoolDay(
  timetable: ClassTimetable,
  overrides: TimetableOverride[],
  from: Date,
  options: ResolveDayOptions = {},
): ResolvedDay | null {
  for (let offset = 1; offset <= 14; offset += 1) {
    const date = addDays(from, offset);
    if (!weekdayOf(date)) continue;
    const day = resolveDay(timetable, overrides, toISODate(date), from, options);
    if (day.plan.lastPeriod === 0) continue;
    if (day.periods.some((period) => period.hasClass)) return day;
  }
  return null;
}
