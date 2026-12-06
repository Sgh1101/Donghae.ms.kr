/**
 * 신청·접수 마감 D-day 계산
 *
 * 공지·가정통신문의 마감일(`YYYY-MM-DD`)을 오늘 날짜와 비교해 D-3 / D-DAY / 마감 배지를 만든다.
 * 하루 단위로만 비교한다 — 시각은 학교 공지에 없고, 같은 날 늦은 시각까지 받는 경우도 있어
 * "오늘 = D-DAY"로 두고 지난 날짜만 마감으로 본다.
 */

import { toISODate } from './timetable';

export type DeadlineState = 'open' | 'today' | 'closed';

export interface DeadlineInfo {
  /** 마감일까지 남은 일수 (오늘이면 0, 지났으면 음수) */
  days: number;
  /** 배지에 그대로 쓰는 문구 — 'D-3' · 'D-DAY' · '마감' */
  label: string;
  state: DeadlineState;
  /** 3일 이내 — 화면에서 주황·빨강으로 강조한다 */
  urgent: boolean;
}

/** 날짜만 비교한 남은 일수 (기기 시간대 기준) */
export function daysUntilDate(isoDate: string, now: Date = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(`${isoDate}T00:00:00`);
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

/**
 * 마감일 → 배지 정보. 날짜가 없으면 null (마감 없는 안내문).
 *  - 2일 이상 남음 : D-6 (파랑)
 *  - 1~3일 남음   : D-3 · D-1 (주황 → 빨강)
 *  - 당일         : D-DAY
 *  - 지난 날짜     : 마감 (회색)
 */
export function deadlineInfo(deadline: string | null | undefined, now: Date = new Date()): DeadlineInfo | null {
  if (!deadline) return null;
  const days = daysUntilDate(deadline, now);
  if (days < 0) return { days, label: '마감', state: 'closed', urgent: false };
  if (days === 0) return { days, label: 'D-DAY', state: 'today', urgent: true };
  return { days, label: `D-${days}`, state: 'open', urgent: days <= 3 };
}

/** 마감이 지나지 않았는지 (오늘 포함) */
export function isOpenDeadline(deadline: string | null | undefined, now: Date = new Date()): boolean {
  if (!deadline) return false;
  return daysUntilDate(deadline, now) >= 0;
}

/** 마감일을 '12월 10일 (목)'처럼 보여 준다 — 날짜 문자열만 받는다 */
export function formatDeadlineLabel(isoDate: string): string {
  const date = new Date(`${isoDate}T00:00:00`);
  const weekday = ['일', '월', '화', '수', '목', '금', '토'][date.getDay()];
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${weekday})`;
}

/** 오늘 날짜 문자열 — 테스트·화면 기본값 */
export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}
