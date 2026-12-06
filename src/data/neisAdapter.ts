/**
 * NEIS(나이스) 교육정보 개방 포털 어댑터
 *
 *   - 시간표 : 중학교 시간표 `misTimetable`  (고등학교용 `hisTimetable`이 아니다)
 *   - 급식   : `mealServiceDietInfo`
 *   - 학사일정: `SchoolSchedule`
 *
 * 공통 원칙
 *  1. 인증키(`KEY`)·교육청코드·학교코드가 없으면 **기존 목 데이터로 넘어간다.** (`source: 'mock'`)
 *  2. NEIS가 "데이터 없음"(INFO-200)을 주면 목으로 바꾸지 않는다. 그 날 수업·급식이 없다는 뜻이다.
 *  3. 화면은 `TimetableSlot[]`(정규 시간표) · `Meal` · `AcademicEvent`만 알면 되고,
 *     관리자 보강/결강 병합은 `utils/timetable.ts`의 `mergeTimetableSlots`가 맡는다.
 *  4. 인증키는 환경변수에서만 읽는다 (`EXPO_PUBLIC_NEIS_API_KEY` 등). 코드·저장소에 넣지 않는다.
 *
 * 응답 구조 (Type=json)
 *   { "misTimetable": [ { "head": [ { "list_total_count": 30 } ] }, { "row": [ {...} ] } ] }
 *   { "RESULT": { "CODE": "INFO-200", "MESSAGE": "해당하는 데이터가 없습니다." } }
 */

import { sampleTimetable } from './sample';
import type {
  AcademicEvent,
  AcademicEventKind,
  ClassTimetable,
  Meal,
  PeriodTime,
  TimetableSlot,
  Weekday,
} from '../types';
import { toISODate, weekdayOf } from '../utils/timetable';

const NEIS_BASE_URL = 'https://open.neis.go.kr/hub';

/** 페이지 크기 — 한 주 시간표(5일 × 7교시 = 35행)와 한 달 학사일정이 한 번에 들어온다 */
const PAGE_SIZE = 200;

/** 기본 교시 시각 — 학교마다 다르므로 `app.json extra`·관리자 설정으로 덮어쓴다 */
export const DEFAULT_PERIOD_TIMES: PeriodTime[] = [
  { period: 1, start: '09:00', end: '09:45' },
  { period: 2, start: '09:55', end: '10:40' },
  { period: 3, start: '10:50', end: '11:35' },
  { period: 4, start: '11:45', end: '12:30' },
  { period: 5, start: '13:20', end: '14:05' },
  { period: 6, start: '14:15', end: '15:00' },
  { period: 7, start: '15:10', end: '15:55' },
];

export interface NeisConfig {
  /** 발급받은 인증키 (환경변수 EXPO_PUBLIC_NEIS_API_KEY) */
  apiKey?: string;
  /** 교육청 코드 ATPT_OFCDC_SC_CODE (부산광역시교육청 = C10) */
  officeCode?: string;
  /** 학교 코드 SD_SCHUL_CODE (schoolInfo API로 확인) */
  schoolCode?: string;
  /** 테스트용 fetch 주입 (기본값: 전역 fetch) */
  fetchImpl?: typeof fetch;
  baseUrl?: string;
}

/** NEIS 응답 + 출처. `mock`이면 `reason`에 이유가 들어간다. */
export interface NeisSource<T> {
  source: 'neis' | 'mock';
  data: T;
  reason?: string;
  /** 응답의 최신 수정일자 (LOAD_DTM) — 시간표 변경 감지에 쓴다 */
  updatedAt?: string;
}

type EnvRecord = Record<string, string | undefined>;

function readEnv(): EnvRecord {
  const holder = globalThis as { process?: { env?: EnvRecord } };
  return holder.process?.env ?? {};
}

/** 환경변수에서 NEIS 설정을 읽는다. Expo는 EXPO_PUBLIC_ 접두사만 번들에 넣는다. */
export function neisConfigFromEnv(env: EnvRecord = readEnv()): NeisConfig {
  return {
    apiKey: env.EXPO_PUBLIC_NEIS_API_KEY ?? env.NEIS_API_KEY ?? undefined,
    officeCode: env.EXPO_PUBLIC_NEIS_OFFICE_CODE ?? env.NEIS_OFFICE_CODE ?? undefined,
    schoolCode: env.EXPO_PUBLIC_NEIS_SCHOOL_CODE ?? env.NEIS_SCHOOL_CODE ?? undefined,
  };
}

/** 'YYYY-MM-DD' → 'YYYYMMDD' (NEIS 날짜 형식) */
export function compactDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

/** 'YYYYMMDD' → 'YYYY-MM-DD' */
export function expandDate(compact: string): string {
  if (!/^\d{8}$/.test(compact)) return compact;
  return `${compact.slice(0, 4)}-${compact.slice(4, 6)}-${compact.slice(6, 8)}`;
}

interface NeisRows {
  rows: unknown[];
  /** 응답에 실린 전체 건수 (INFO-200이면 0) */
  total: number;
  updatedAt?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function text(value: unknown): string {
  return value === null || value === undefined ? '' : String(value).trim();
}

/** NEIS JSON 본문에서 row 배열을 꺼낸다. 데이터 없음은 빈 행으로 돌려준다. */
function extractRows(payload: unknown, service: string): NeisRows {
  if (!isRecord(payload)) return { rows: [], total: 0 };

  // 오류: { RESULT: { CODE, MESSAGE } }
  const result = payload.RESULT;
  if (isRecord(result)) {
    const code = text(result.CODE);
    if (code === 'INFO-200') return { rows: [], total: 0 };
    throw new Error(`NEIS ${code || 'ERROR'} ${text(result.MESSAGE)}`.trim());
  }

  const body = payload[service];
  if (!Array.isArray(body)) return { rows: [], total: 0 };

  let total = 0;
  let rows: unknown[] = [];
  for (const block of body) {
    if (!isRecord(block)) continue;
    if (Array.isArray(block.head) && block.head.length > 0) {
      const head = block.head[0];
      if (isRecord(head)) total = Number(head.list_total_count ?? 0) || total;
    }
    if (block.row !== undefined) {
      rows = Array.isArray(block.row) ? block.row : [block.row];
    }
  }
  return { rows, total };
}

export class NeisAdapter {
  private readonly config: NeisConfig;

  constructor(config: NeisConfig) {
    this.config = config;
  }

  /** 인증키·교육청코드·학교코드가 모두 있어야 실제 호출한다 */
  get configured(): boolean {
    return Boolean(this.config.apiKey && this.config.officeCode && this.config.schoolCode);
  }

  /** 호출 한 번 — 네트워크·형식 오류는 throw, 데이터 없음은 빈 배열 */
  private async call(service: string, params: Record<string, string>): Promise<NeisRows> {
    if (!this.configured) throw new Error('NEIS 인증키 미설정');

    const query = new URLSearchParams({
      KEY: this.config.apiKey ?? '',
      Type: 'json',
      pIndex: '1',
      pSize: String(PAGE_SIZE),
      ATPT_OFCDC_SC_CODE: this.config.officeCode ?? '',
      SD_SCHUL_CODE: this.config.schoolCode ?? '',
      ...params,
    });
    const fetcher = this.config.fetchImpl ?? fetch;
    const url = `${this.config.baseUrl ?? NEIS_BASE_URL}/${service}?${query.toString()}`;
    const response = await fetcher(url);
    if (!response.ok) throw new Error(`NEIS HTTP ${response.status}`);

    const payload: unknown = await response.json();
    const rows = extractRows(payload, service);
    const first = rows.rows.find(isRecord);
    return {
      ...rows,
      updatedAt: first ? text(first.LOAD_DTM) || undefined : undefined,
    };
  }

  /* ---------------------------------------------------------------- *
   * 시간표 — 중학교 misTimetable
   * ---------------------------------------------------------------- */

  /**
   * 주간 정규 시간표를 `TimetableSlot[]`로 바꾼다.
   * - 같은 요일·교시가 여러 날짜에 걸쳐 오면 **가장 뒤 날짜** 값을 쓴다 (최신 주 기준).
   * - 반환값을 그대로 `ClassTimetable.slots`에 넣으면 `mergeTimetableSlots`가 관리자 변경과 병합한다.
   */
  async timetableSlots(input: {
    grade: number | string;
    classNm: string;
    fromDate: string;
    toDate: string;
  }): Promise<NeisSource<TimetableSlot[]>> {
    try {
      const result = await this.call('misTimetable', {
        TI_FROM_YMD: compactDate(input.fromDate),
        TI_TO_YMD: compactDate(input.toDate),
        GRADE: String(input.grade),
        CLASS_NM: input.classNm,
      });

      if (result.rows.length === 0) {
        return { source: 'neis', data: [], reason: '해당 기간에 등록된 시간표가 없습니다.' };
      }

      const byCell = new Map<string, { slot: TimetableSlot; date: string }>();
      for (const row of result.rows) {
        if (!isRecord(row)) continue;
        const isoDate = expandDate(text(row.ALL_TI_YMD));
        const weekday = weekdayOf(new Date(`${isoDate}T00:00:00`)) as Weekday | null;
        const period = Number(row.PERIO);
        const subject = text(row.ITRT_CNTNT);
        if (!weekday || !Number.isFinite(period) || period < 1 || !subject) continue;

        const key = `${weekday}-${period}`;
        const previous = byCell.get(key);
        if (previous && previous.date > isoDate) continue;

        byCell.set(key, {
          date: isoDate,
          slot: {
            id: `neis-${weekday}-${period}`,
            day: weekday,
            period,
            subject,
            room: text(row.CLRM_NM) || undefined,
            source: 'neis',
          },
        });
      }

      const slots = Array.from(byCell.values())
        .map((entry) => entry.slot)
        .sort((a, b) => (a.day === b.day ? a.period - b.period : a.day.localeCompare(b.day)));

      return { source: 'neis', data: slots, updatedAt: result.updatedAt };
    } catch (error) {
      return {
        source: 'mock',
        data: sampleTimetable.slots,
        reason: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /**
   * 화면이 바로 쓰는 학급 시간표. NEIS 실패·미설정이면 샘플 시간표를 그대로 돌려준다.
   */
  async classTimetable(input: {
    grade: number | string;
    classNm: string;
    /** 예: '2학년 1반' */
    classLabel: string;
    /** 예: '2026학년도 2학기' */
    semesterLabel: string;
    fromDate: string;
    toDate: string;
    schoolName?: string;
    periods?: PeriodTime[];
  }): Promise<NeisSource<ClassTimetable>> {
    const result = await this.timetableSlots(input);
    const base: ClassTimetable = {
      schoolName: input.schoolName ?? sampleTimetable.schoolName,
      classLabel: input.classLabel,
      semesterLabel: input.semesterLabel,
      periods: input.periods ?? DEFAULT_PERIOD_TIMES,
      slots: result.data,
    };

    if (result.source === 'mock') {
      return {
        source: 'mock',
        data: { ...sampleTimetable, periods: base.periods },
        reason: result.reason,
      };
    }
    return { source: 'neis', data: base, reason: result.reason, updatedAt: result.updatedAt };
  }

  /* ---------------------------------------------------------------- *
   * 급식 — mealServiceDietInfo
   * ---------------------------------------------------------------- */

  async meals(fromDate: string, toDate: string): Promise<NeisSource<Meal[]>> {
    try {
      const result = await this.call('mealServiceDietInfo', {
        MLSV_FROM_YMD: compactDate(fromDate),
        MLSV_TO_YMD: compactDate(toDate),
      });

      const meals = result.rows
        .filter(isRecord)
        .map<Meal | null>((row) => {
          const date = expandDate(text(row.MLSV_YMD));
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
          const dishLines = text(row.DDISH_NM)
            .split(/<br\s*\/?>/i)
            .map((line) => line.trim())
            .filter(Boolean);
          if (dishLines.length === 0) return null;

          return {
            date,
            type: text(row.MMEAL_SC_NM) || '중식',
            calories: normalizeCalories(text(row.CAL_INFO)),
            dishes: dishLines.map(stripAllergenMarks),
            allergens: extractAllergens(dishLines),
            note: text(row.ORPLC_INFO) || undefined,
          };
        })
        .filter((meal): meal is Meal => meal !== null)
        .sort((a, b) => a.date.localeCompare(b.date));

      if (meals.length === 0) {
        return { source: 'neis', data: [], reason: '해당 기간에 등록된 급식이 없습니다.' };
      }
      return { source: 'neis', data: meals, updatedAt: result.updatedAt };
    } catch (error) {
      return {
        source: 'mock',
        data: sampleMeals(),
        reason: error instanceof Error ? error.message : String(error),
      };
    }
  }

  /* ---------------------------------------------------------------- *
   * 학사일정 — SchoolSchedule
   * ---------------------------------------------------------------- */

  async schedule(fromDate: string, toDate: string): Promise<NeisSource<AcademicEvent[]>> {
    try {
      const result = await this.call('SchoolSchedule', {
        AA_FROM_YMD: compactDate(fromDate),
        AA_TO_YMD: compactDate(toDate),
      });

      const today = toISODate(new Date());
      const events = result.rows
        .filter(isRecord)
        .map<AcademicEvent | null>((row, index) => {
          const date = expandDate(text(row.AA_YMD));
          const title = text(row.EVENT_NM);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) return null;
          return {
            id: `neis-ev-${date}-${index}`,
            title,
            date,
            dday: dayDiff(today, date),
            kind: inferEventKind(title, text(row.SBTR_DD_SC_NM)),
          };
        })
        .filter((event): event is AcademicEvent => event !== null)
        .sort((a, b) => a.date.localeCompare(b.date));

      if (events.length === 0) {
        return { source: 'neis', data: [], reason: '해당 기간에 등록된 학사일정이 없습니다.' };
      }
      return { source: 'neis', data: events, updatedAt: result.updatedAt };
    } catch (error) {
      return {
        source: 'mock',
        data: sampleEvents(),
        reason: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

/* ------------------------------------------------------------------ *
 * 파싱 도우미
 * ------------------------------------------------------------------ */

/** 급식 메뉴의 알레르기 번호 표기 '(1.5.6)' 제거 — 화면에는 재료명만 */
export function stripAllergenMarks(dish: string): string {
  return dish.replace(/\s*\([\d.\s,]+\)\s*$/, '').trim();
}

/** 여러 메뉴의 알레르기 번호를 모아 1~19 순으로 정리 */
export function extractAllergens(dishes: string[]): string[] {
  const found = new Set<string>();
  for (const dish of dishes) {
    const groups = dish.match(/\(([\d.\s,]+)\)/g) ?? [];
    for (const group of groups) {
      const numbers = group.replace(/[()]/g, '').split(/[.,\s]+/);
      for (const number of numbers) {
        const value = Number(number);
        if (Number.isInteger(value) && value >= 1 && value <= 19) found.add(String(value));
      }
    }
  }
  return Array.from(found).sort((a, b) => Number(a) - Number(b));
}

/** '812.3 Kcal' → '812 kcal' */
export function normalizeCalories(raw: string): string {
  const match = /([\d.]+)\s*(kcal|Kcal|KCAL)/.exec(raw);
  if (!match) return raw;
  return `${Math.round(Number(match[1]))} kcal`;
}

/** 두 날짜(YYYY-MM-DD)의 일수 차 — 오늘이면 0, 지났으면 음수 */
export function dayDiff(fromIso: string, toIso: string): number {
  const from = Date.parse(`${fromIso}T00:00:00`);
  const to = Date.parse(`${toIso}T00:00:00`);
  if (Number.isNaN(from) || Number.isNaN(to)) return 0;
  return Math.round((to - from) / 86_400_000);
}

/** 학사일정 제목으로 종류를 추정한다 (NEIS는 종류 코드를 주지 않는다) */
export function inferEventKind(title: string, subtraDD?: string): AcademicEventKind {
  if (/고사|시험|평가/.test(title)) return '시험';
  if (/방학|개학|졸업|입학/.test(title)) return '방학';
  if (/휴업|공휴일|재량|단축/.test(title) || /휴업/.test(subtraDD ?? '')) return '기타';
  return '행사';
}

/* ------------------------------------------------------------------ *
 * 목 데이터 — 인증키가 없거나 호출이 실패했을 때
 * ------------------------------------------------------------------ */

function sampleMeals(): Meal[] {
  return [
    {
      date: '2026-12-07',
      type: '중식',
      calories: '812 kcal',
      dishes: ['친환경 현미밥', '쇠고기 미역국', '치킨까스 & 소스', '숙주나물무침', '배추김치', '요구르트'],
      allergens: ['1', '5', '6', '13'],
      note: '인증키 연결 전 샘플 급식입니다.',
    },
  ];
}

function sampleEvents(): AcademicEvent[] {
  const today = toISODate(new Date());
  return [
    { id: 'mock-ev-1', title: '2학기 기말고사', date: '2026-12-15', dday: dayDiff(today, '2026-12-15'), kind: '시험' },
    { id: 'mock-ev-2', title: '과학 탐구 발표회', date: '2026-12-18', dday: dayDiff(today, '2026-12-18'), kind: '행사' },
    { id: 'mock-ev-3', title: '겨울방학식', date: '2027-01-08', dday: dayDiff(today, '2027-01-08'), kind: '방학' },
  ];
}

/* ------------------------------------------------------------------ *
 * 편의 함수
 * ------------------------------------------------------------------ */

/** 환경변수 기준 어댑터 — 키가 없으면 `configured === false` */
export function createNeisAdapter(config: NeisConfig = neisConfigFromEnv()): NeisAdapter {
  return new NeisAdapter(config);
}

/** 인증키가 준비됐는지 (설정 화면 안내에 쓴다) */
export function isNeisConfigured(): boolean {
  return createNeisAdapter().configured;
}

/** 인증키가 없을 때 화면 하단에 보여 줄 안내 */
export const NEIS_FALLBACK_NOTE =
  'NEIS 인증키가 연결되지 않아 샘플 급식·시간표·학사일정을 보여 주고 있어요.';
