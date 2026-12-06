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

import type {
  ClassTimetable,
  DayRelation,
  PeriodState,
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
): ResolvedPeriod[] {
  const weekday = weekdayOf(fromISODate(date));
  if (!weekday) return [];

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
): ResolvedDay {
  const weekday = weekdayOf(fromISODate(date));
  const todayIso = toISODate(now);

  let relation: DayRelation;
  if (!weekday) relation = 'closed';
  else if (date === todayIso) relation = 'today';
  else if (date < todayIso) relation = 'past';
  else relation = 'future';

  if (!weekday) {
    return { date, weekday: null, relation, periods: [], changeCount: 0 };
  }

  const periods = mergeTimetableSlots(timetable, overrides, date);
  const changeCount = periods.filter((period) => period.change).length;

  if (relation !== 'today') {
    const state: PeriodState = relation === 'past' ? 'past' : 'upcoming';
    return {
      date,
      weekday,
      relation,
      periods: periods.map((period) => ({ ...period, state })),
      changeCount,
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
  };
}

/** 기준 날짜 다음의 수업일 (오늘 제외) — 주말·수업 없는 날 건너뛴다 */
export function nextSchoolDay(
  timetable: ClassTimetable,
  overrides: TimetableOverride[],
  from: Date,
): ResolvedDay | null {
  for (let offset = 1; offset <= 14; offset += 1) {
    const date = addDays(from, offset);
    if (!weekdayOf(date)) continue;
    const day = resolveDay(timetable, overrides, toISODate(date), from);
    if (day.periods.some((period) => period.hasClass)) return day;
  }
  return null;
}
