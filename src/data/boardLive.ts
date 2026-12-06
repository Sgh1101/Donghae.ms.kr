/**
 * TV 보드 실데이터 (`/board/teachers`, `/board/classes`)
 *
 * 서버(Supabase)에서 읽는 것
 *  - `classes`      : 보드에 올릴 최신 학년도·학기의 반
 *  - `profiles`     : 승인된 담임·교과 선생님 목록
 *  - `timetable_overrides` : 그날의 보강·결강·단축·특별실 (Realtime으로 즉시 반영)
 *
 * 정규 주간 시간표는 Supabase 스키마에 없다 — NEIS `misTimetable`이 있을 때만 채운다.
 * NEIS 키가 없으면 보드는 "오늘 변경"만 보여 주고, 그 사실을 화면에 명시한다
 * (샘플 시간표를 실제 학교 반에 붙여 보여 주지 않는다 — 교무실 TV에서 오해를 부른다).
 *
 * 로그인 없이 여는 키오스크 화면은 RLS상 `anon`에게 열린 표가 없어 서버 값을 읽을 수 없다.
 * 그래서 보드는 (a) 로그인한 교사 세션이 있으면 실데이터, (b) 없으면 미리보기 + 안내로 동작한다.
 */

import {
  createNeisAdapter,
  isNeisConfigured,
} from './neisAdapter';
import { fetchBoardOverrides, fetchBoardRoster, type BoardOverride, type BoardRoster } from './supabaseRepo';
import type { Weekday } from '../types';
import { addDays, startOfSchoolWeek, toISODate, WEEKDAYS } from '../utils/timetable';

/** 반 id → 요일별 1~7교시 과목 (없는 칸은 '') */
export type LiveWeekPlans = Map<string, Record<Weekday, string[]>>;

export interface BoardLiveSnapshot {
  roster: BoardRoster;
  overrides: BoardOverride[];
  plans: LiveWeekPlans;
  /** NEIS 키가 있어 정규 시간표까지 채웠는지 */
  neisConnected: boolean;
  /** 화면 아래에 그대로 보여 줄 출처 문구 */
  note: string;
}

/** 같은 주에 화면이 여러 번 다시 그려져도 NEIS를 반복 호출하지 않는다 */
const planCache = new Map<string, LiveWeekPlans>();

function emptyPlan(): Record<Weekday, string[]> {
  return { mon: [], tue: [], wed: [], thu: [], fri: [] };
}

/**
 * NEIS에서 반별 주간 정규 시간표를 받아 보드용 계획으로 바꾼다.
 * 인증키가 없거나 호출이 실패하면 그 반은 빈 계획이 되고, 보드는 변경만 보여 준다.
 */
async function loadNeisPlans(roster: BoardRoster, reference: Date): Promise<{ plans: LiveWeekPlans; connected: boolean }> {
  if (!isNeisConfigured() || roster.classes.length === 0) {
    return { plans: new Map(), connected: false };
  }
  const monday = startOfSchoolWeek(reference);
  const fromDate = toISODate(monday);
  const toDate = toISODate(addDays(monday, 4));
  const cacheKey = `${fromDate}:${roster.classes.map((item) => item.id).join(',')}`;
  const cached = planCache.get(cacheKey);
  if (cached) return { plans: cached, connected: true };

  const adapter = createNeisAdapter();
  const plans: LiveWeekPlans = new Map();

  await Promise.all(
    roster.classes.map(async (classInfo) => {
      const plan = emptyPlan();
      try {
        const result = await adapter.timetableSlots({
          grade: classInfo.grade,
          classNm: String(classInfo.classNo),
          fromDate,
          toDate,
        });
        if (result.source === 'neis') {
          for (const slot of result.data) {
            const column = plan[slot.day];
            if (!column) continue;
            column[slot.period - 1] = slot.subject;
          }
        }
      } catch {
        // 그 반만 비워 두고 나머지는 그린다
      }
      plans.set(classInfo.id, plan);
    }),
  );

  planCache.set(cacheKey, plans);
  return { plans, connected: true };
}

export async function loadBoardLive(reference: Date): Promise<BoardLiveSnapshot> {
  const [roster, overrides] = await Promise.all([
    fetchBoardRoster(),
    fetchBoardOverrides(toISODate(reference)),
  ]);
  const { plans, connected } = await loadNeisPlans(roster, reference);

  const note = connected
    ? '정규 시간표: NEIS · 변경: Supabase 실시간'
    : '정규 시간표 미연결(NEIS 키 필요) · 오늘 변경만 실시간으로 보여 줘요';

  return { roster, overrides, plans, neisConnected: connected, note };
}

/** 요일 순서 상수 재노출 — 화면이 요일 칸을 만들 때 쓴다 */
export const BOARD_WEEKDAYS = WEEKDAYS;
