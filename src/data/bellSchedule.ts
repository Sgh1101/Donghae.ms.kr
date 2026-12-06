/**
 * 동해중학교 일과 운영표 (2026학년도 학교교육계획 부록4 · p.169 실측)
 *
 *   담임시간(조회)  08:30 – 08:50
 *   1교시          09:00 – 09:45
 *   2교시          09:55 – 10:40
 *   3교시          10:50 – 11:35
 *   4교시          11:45 – 12:30
 *   점심시간        12:30 – 13:20
 *   5교시          13:20 – 14:05
 *   6교시          14:15 – 15:00
 *   7교시          15:10 – 15:55  (화·목요일만)
 *
 * 여기 값 하나만 바꾸면 학생 앱 시간표, 교사용 TV 보드, NEIS 어댑터의 기본 교시 시각이
 * 모두 같이 움직인다. 다른 파일에 5~7교시 시각을 다시 적지 않는다.
 *
 * ⚠️ 예전 값(5교시 13:30 · 6교시 14:25 · 7교시 15:20)은 실제보다 10분 늦어
 *    "수업 중/쉬는 시간"을 틀리게 안내했다. 학기 초 학교가 시각을 바꾸면 이 파일만 고친다.
 */

import type { PeriodTime, Weekday } from '../types';

/** 담임시간(조회) — 지각 처리 기준이 되는 시간 (상벌점 기준 08:30~08:50) */
export const HOMEROOM_TIME = { start: '08:30', end: '08:50' } as const;

/** 점심시간 — 4교시(12:30)와 5교시(13:20) 사이 */
export const LUNCH_TIME = { start: '12:30', end: '13:20' } as const;

export const PERIOD_TIMES: PeriodTime[] = [
  { period: 1, start: '09:00', end: '09:45' },
  { period: 2, start: '09:55', end: '10:40' },
  { period: 3, start: '10:50', end: '11:35' },
  { period: 4, start: '11:45', end: '12:30' },
  { period: 5, start: '13:20', end: '14:05' },
  { period: 6, start: '14:15', end: '15:00' },
  { period: 7, start: '15:10', end: '15:55' },
];

/** 요일별 마지막 교시 — 7교시는 화·목요일에만 있다 */
export const LAST_PERIOD_BY_WEEKDAY: Record<Weekday, number> = {
  mon: 6,
  tue: 7,
  wed: 6,
  thu: 7,
  fri: 6,
};

/** 요일 기본 마지막 교시 (학사일정 오버라이드가 없을 때) */
export function baseLastPeriod(weekday: Weekday): number {
  return LAST_PERIOD_BY_WEEKDAY[weekday];
}

/** 그 요일에 실제로 있는 교시 시각만 (월·수·금은 1~6교시) */
export function periodTimesFor(weekday: Weekday): PeriodTime[] {
  const last = baseLastPeriod(weekday);
  return PERIOD_TIMES.filter((periodTime) => periodTime.period <= last);
}

/** 교시 번호 → 시각. 없는 교시면 null */
export function periodTimeOf(period: number): PeriodTime | null {
  return PERIOD_TIMES.find((item) => item.period === period) ?? null;
}

/** '2학년 1반' → 2. 학년을 못 찾으면 fallback */
export function gradeFromClassLabel(label: string | null | undefined, fallback = 2): number {
  const matched = /([1-6])\s*학년/.exec(label ?? '');
  return matched ? Number(matched[1]) : fallback;
}
