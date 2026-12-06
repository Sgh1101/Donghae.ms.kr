/**
 * 서식·출결 도우미 — 학교 공식 홈페이지 자료 + 교외체험학습 규정 계산
 *
 * 근거(2026-12-06 공개 페이지 확인)
 *  - 「2026학년도 결석신고서 양식」 공지 `nttSn=53542082`
 *    병결 / 기타결 / 출석인정결 사유를 확인해 작성 후 담임 선생님께 결석신고서 + 증빙서류 제출
 *  - 「2026학년도 학교장허가 교외체험학습 관련 양식」 공지 `nttSn=53542081`
 *    ① 신청서는 체험학습 **시작 3일 전까지** 담임 제출, 보호자가 아닌 사람과 갈 때 **위임장** 동봉
 *    ② 결과보고서는 **종료 후 10일(휴일 포함) 이내** 검정 볼펜/워드로 작성, 동행자 사진·항공권 사본 첨부
 *    ③ 불인정 사유(가~사) — 사후 제출 / 허가 없음 / 결과보고서 기한 초과 / 학원수강·해외 어학연수 /
 *       학칙 초과 / 학업성적관리규정 제한 기간 / 운영 지침 위반
 *  - 「서식 자료실」 `bbsId=1031748` — 봉사활동계획서, 기말고사 응시 신청서, 수익자부담 납부방법 신청서
 *
 * 화면(`FormsScreen`)은 이 파일의 목록과 계산 결과만 그린다. 규정 문구·숫자를 화면에 다시 적지 않는다.
 * ⚠️ HWP 첨부는 앱 안에서 미리보기가 안 된다 — 파일을 내려받아 한글/워드로 작성한다.
 */

import type { AcademicEvent } from '../types';

const SCHOOL_BASE = 'https://school.busanedu.net/psdonghae-m';

/** 서식 자료실 전체 목록 (공식 홈페이지) */
export const FORMS_BOARD_URL = `${SCHOOL_BASE}/na/ntt/selectNttList.do?mi=671057&bbsId=1031748`;

/** 서식 한 건 — 공식 원문 주소와 첨부 파일 이름 */
export interface SchoolForm {
  id: string;
  title: string;
  /** 언제 쓰는 서식인지 한 줄 */
  purpose: string;
  format: 'HWP' | 'PDF';
  /** 공식 홈페이지 원문(공지·게시글) 주소 — `https://`만 */
  url: string;
  /** 첨부 파일 이름 (없으면 게시글 목록에서 내려받는다) */
  fileName?: string;
  /** 화면에 함께 보여 줄 짧은 주의 */
  note?: string;
  /** 목록에서 강조할 배지 (조회 1·2위 등) */
  badge?: string;
  icon: 'document-text-outline' | 'airplane-outline' | 'people-outline' | 'create-outline' | 'hand-left-outline' | 'card-outline';
}

/**
 * 조회수 1·2위인 결석신고서·교외체험학습을 맨 위에 두고,
 * 서식 자료실의 나머지 서식을 뒤에 붙인다. (2026-12-06 조회수 741 · 685)
 */
export const SCHOOL_FORMS: SchoolForm[] = [
  {
    id: 'absence',
    title: '결석신고서',
    purpose: '병결 · 기타결 · 출석인정결로 결석할 때 담임 선생님께 제출',
    format: 'HWP',
    url: `${SCHOOL_BASE}/na/ntt/selectNttInfo.do?nttSn=53542082&mi=671043`,
    fileName: '2026 결석신고서(병결,기타결,인정결).hwp',
    note: '결석신고서와 증빙서류를 함께 냅니다. 2026 양식에는 학부모 의견 작성란이 있어요.',
    badge: '조회 1위',
    icon: 'document-text-outline',
  },
  {
    id: 'trip',
    title: '교외체험학습 신청서 · 결과보고서',
    purpose: '학교장 허가를 받아 체험학습을 다녀올 때 (신청서 + 결과보고서)',
    format: 'HWP',
    url: `${SCHOOL_BASE}/na/ntt/selectNttInfo.do?nttSn=53542081&mi=671043`,
    fileName: '2026 교외체험학습 신청서 및 결과보고서.hwp',
    note: '신청서는 시작 3일 전까지, 결과보고서는 종료 후 10일 이내에 담임 선생님께 제출해요.',
    badge: '조회 2위',
    icon: 'airplane-outline',
  },
  {
    id: 'delegation',
    title: '위임장',
    purpose: '부모님이 아닌 보호자와 함께 체험학습을 갈 때',
    format: 'HWP',
    url: `${SCHOOL_BASE}/na/ntt/selectNttInfo.do?nttSn=53542081&mi=671043`,
    fileName: '2026 교외체험학습 신청서 및 결과보고서.hwp',
    note: '위임장은 교외체험학습 양식 파일 안에 함께 들어 있어요.',
    badge: '체험학습 양식에 포함',
    icon: 'people-outline',
  },
  {
    id: 'exam-apply',
    title: '기말고사 응시 신청서',
    purpose: '기말고사 응시를 위해 등교·시험 응시를 신청할 때',
    format: 'HWP',
    url: `${SCHOOL_BASE}/na/ntt/selectNttInfo.do?nttSn=53461666&mi=671057`,
    note: '서식 자료실 최신본(2025학년도 2학기)이에요. 2026학년도 양식은 공지를 확인해 주세요.',
    icon: 'create-outline',
  },
  {
    id: 'volunteer',
    title: '봉사활동계획서',
    purpose: '봉사활동을 계획해 사전에 제출할 때',
    format: 'HWP',
    url: `${SCHOOL_BASE}/na/ntt/selectNttInfo.do?nttSn=53427750&mi=671057`,
    icon: 'hand-left-outline',
  },
  {
    id: 'payment',
    title: '수익자부담경비 납부방법 신청서',
    purpose: '수익자부담경비 납부방법(출금동의)을 정할 때',
    format: 'HWP',
    url: `${SCHOOL_BASE}/na/ntt/selectNttInfo.do?nttSn=52411683&mi=671057`,
    note: '2023학년도 양식이에요. 학기 초 안내문의 최신 양식을 먼저 확인해 주세요.',
    icon: 'card-outline',
  },
];

/* ------------------------------------------------------------------ *
 * 교외체험학습 규정 — 숫자는 여기 한 곳에만 적는다
 * ------------------------------------------------------------------ */

export const TRIP_RULES = {
  /** 신청서: 체험학습 시작 N일 전까지 */
  applyDaysBefore: 3,
  /** 결과보고서: 종료 후 N일(휴일 포함) 이내 */
  reportDaysAfter: 10,
  /** 평가 종료일로부터 N일간 신청 불가 (토·일·공휴일 제외) */
  examBanDays: 3,
} as const;

/** 교외체험학습으로 인정되지 않는 경우 — 학교 공지 원문(가~사) */
export const TRIP_REJECT_REASONS: string[] = [
  '체험학습 신청서를 사후에 제출한 경우',
  '학교장으로부터 체험학습 허가를 받지 못한 경우',
  '체험학습 결과보고서를 기한 내에 제출하지 않은 경우',
  '학원수강(예술·체육계 포함), 해외 어학연수로 인한 결석',
  '학칙에서 규정한 기간을 초과한 결석 또는 사전 허가된 기간을 초과한 결석',
  '단위학교 학업성적관리규정에서 체험학습을 제한한 기간에 실시한 경우',
  '기타 체험학습 운영 지침을 위반한 경우',
];

/* ------------------------------------------------------------------ *
 * 날짜 도우미 (기기 시간대 기준, 'YYYY-MM-DD')
 * ------------------------------------------------------------------ */

/** 'YYYY-MM-DD' → 그 날 0시 */
function parseIso(iso: string): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

/** Date → 'YYYY-MM-DD' */
export function isoOf(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** 'YYYY-MM-DD' + N일 */
export function addDaysIso(iso: string, days: number): string {
  const date = parseIso(iso);
  date.setDate(date.getDate() + days);
  return isoOf(date);
}

/** b - a (일). 잘못된 값이면 0 */
export function daysBetween(aIso: string, bIso: string): number {
  const a = parseIso(aIso).getTime();
  const b = parseIso(bIso).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 0;
  return Math.round((b - a) / 86_400_000);
}

/** 주말(토·일)인지 */
export function isWeekendIso(iso: string): boolean {
  const day = parseIso(iso).getDay();
  return day === 0 || day === 6;
}

/** '12월 17일 (목)' */
export function formatIsoLabel(iso: string): string {
  const date = parseIso(iso);
  const names = ['일', '월', '화', '수', '목', '금', '토'];
  return `${date.getMonth() + 1}월 ${date.getDate()}일 (${names[date.getDay()]})`;
}

/* ------------------------------------------------------------------ *
 * 시험 기간 — 학사일정 + 학교교육계획 확정값
 * ------------------------------------------------------------------ */

export interface ExamPeriod {
  label: string;
  start: string;
  end: string;
}

/**
 * 2026학년도 2학기 기말고사 — 12/9(수)~11(금) 3일간 4교시.
 * (학사일정 표 실측: 12/9~11 4교시 종료 12:30)
 */
export const KNOWN_EXAM_PERIODS: ExamPeriod[] = [
  { label: '2학기 기말고사', start: '2026-12-09', end: '2026-12-11' },
];

/**
 * 학사일정의 `시험` 일정과 위 확정값을 합친다.
 * 학사일정은 시험을 하루짜리로 주는 경우가 많아, 이미 포함된 날짜는 중복해 넣지 않는다.
 */
export function examPeriods(events: AcademicEvent[] = []): ExamPeriod[] {
  const list = KNOWN_EXAM_PERIODS.map((period) => ({ ...period }));
  for (const event of events) {
    if (event.kind !== '시험') continue;
    const covered = list.some((period) => period.start <= event.date && event.date <= period.end);
    if (!covered) list.push({ label: event.title, start: event.date, end: event.date });
  }
  return list.sort((a, b) => a.start.localeCompare(b.start));
}

/** 날짜가 들어 있는 시험 기간 (없으면 null) */
export function examOn(iso: string, periods: ExamPeriod[]): ExamPeriod | null {
  return periods.find((period) => period.start <= iso && iso <= period.end) ?? null;
}

/**
 * 평가 종료 후 3일(토·일·공휴일 제외) 안에 드는 날짜면 그 시험 기간을 돌려준다.
 * 공휴일 목록은 받지 않으므로 토·일만 제외한다 — 공휴일이 끼면 하루 이틀 더 보수적으로 잡는다.
 */
export function examBanOn(iso: string, periods: ExamPeriod[]): ExamPeriod | null {
  for (const period of periods) {
    if (iso <= period.end) continue;
    let cursor = addDaysIso(period.end, 1);
    let counted = 0;
    for (let guard = 0; guard < 40 && counted < TRIP_RULES.examBanDays; guard += 1) {
      if (!isWeekendIso(cursor)) {
        counted += 1;
        if (cursor === iso) return period;
      }
      cursor = addDaysIso(cursor, 1);
    }
  }
  return null;
}

/** 시험 기간이 끝난 뒤 처음으로 체험학습을 시작할 수 있는 날 */
export function firstAllowedAfter(period: ExamPeriod): string {
  let cursor = addDaysIso(period.end, 1);
  let counted = 0;
  for (let guard = 0; guard < 40; guard += 1) {
    if (!isWeekendIso(cursor)) {
      counted += 1;
      // 제한 3일을 지난 다음 평일이 첫 신청 가능일
      if (counted > TRIP_RULES.examBanDays) return cursor;
    }
    cursor = addDaysIso(cursor, 1);
  }
  return addDaysIso(period.end, 1);
}

/* ------------------------------------------------------------------ *
 * 마감 계산기
 * ------------------------------------------------------------------ */

export interface TripWarning {
  tone: 'red' | 'orange';
  title: string;
  detail: string;
}

export interface TripDeadline {
  label: string;
  date: string;
  /** 오늘 기준 남은 일수 (지났으면 음수) */
  dday: number;
  passed: boolean;
}

export interface TripPlan {
  startDate: string;
  endDate: string;
  /** 체험학습 일수(휴일 포함) */
  totalDays: number;
  /** 그중 평일(수업일) 수 */
  schoolDays: number;
  applyDeadline: TripDeadline;
  reportDeadline: TripDeadline;
  warnings: TripWarning[];
  /** 범위가 뒤집혔는지 (종료일 < 시작일) */
  invalidRange: boolean;
}

export interface TripPlanInput {
  startDate: string;
  endDate: string;
  /** 오늘 'YYYY-MM-DD' (기본값: 기기 날짜) */
  today?: string;
  /** 학사일정 (시험 기간 보강) */
  events?: AcademicEvent[];
}

/**
 * 교외체험학습 시작·종료일로 제출 마감과 유의 사항을 계산한다.
 *  - 신청서: 시작 3일 전까지
 *  - 결과보고서: 종료 후 10일(휴일 포함) 이내
 *  - 시험 기간 · 평가 종료 후 3일(토·일 제외)에는 신청할 수 없다
 */
export function planTrip({ startDate, endDate, today, events = [] }: TripPlanInput): TripPlan {
  const todayIso = today ?? isoOf(new Date());
  const periods = examPeriods(events);
  const invalidRange = endDate < startDate;
  const safeEnd = invalidRange ? startDate : endDate;

  const totalDays = Math.max(1, daysBetween(startDate, safeEnd) + 1);
  let schoolDays = 0;
  for (let index = 0; index < totalDays; index += 1) {
    if (!isWeekendIso(addDaysIso(startDate, index))) schoolDays += 1;
  }

  const applyDate = addDaysIso(startDate, -TRIP_RULES.applyDaysBefore);
  const reportDate = addDaysIso(safeEnd, TRIP_RULES.reportDaysAfter);
  const applyDday = daysBetween(todayIso, applyDate);
  const reportDday = daysBetween(todayIso, reportDate);

  const warnings: TripWarning[] = [];
  if (invalidRange) {
    warnings.push({
      tone: 'red',
      title: '종료일이 시작일보다 빨라요',
      detail: '체험학습 기간을 다시 확인해 주세요. 종료일은 시작일과 같거나 늦어야 해요.',
    });
  }
  if (applyDday < 0) {
    warnings.push({
      tone: 'red',
      title: '신청서 제출 기한이 지났어요',
      detail: `신청서는 시작 ${TRIP_RULES.applyDaysBefore}일 전(${formatIsoLabel(applyDate)})까지 내야 해요. 이미 지난 날짜라면 담임 선생님께 먼저 문의해 주세요.`,
    });
  }
  const exam = examOn(startDate, periods);
  if (exam) {
    warnings.push({
      tone: 'red',
      title: '시험 기간과 겹쳐요',
      detail: `${exam.label}(${formatIsoLabel(exam.start)} ~ ${formatIsoLabel(exam.end)}) 기간에는 체험학습을 신청할 수 없어요.`,
    });
  } else {
    const banned = examBanOn(startDate, periods);
    if (banned) {
      warnings.push({
        tone: 'red',
        title: '평가 종료 후 3일간은 신청할 수 없어요',
        detail: `${banned.label}가 끝난 뒤 ${TRIP_RULES.examBanDays}일(토·일 제외)은 인정되지 않아요. ${formatIsoLabel(
          firstAllowedAfter(banned),
        )}부터 신청할 수 있어요.`,
      });
    }
  }
  if (isWeekendIso(startDate)) {
    warnings.push({
      tone: 'orange',
      title: '주말에 시작해요',
      detail: '체험학습 일수에는 휴일도 포함돼요. 결과보고서 마감도 그만큼 뒤로 밀려요.',
    });
  }

  return {
    startDate,
    endDate: safeEnd,
    totalDays,
    schoolDays,
    applyDeadline: {
      label: '신청서 제출 마감',
      date: applyDate,
      dday: applyDday,
      passed: applyDday < 0,
    },
    reportDeadline: {
      label: '결과보고서 제출 마감',
      date: reportDate,
      dday: reportDday,
      passed: reportDday < 0,
    },
    warnings,
    invalidRange,
  };
}

/**
 * 가장 빠른 신청 가능일 — 오늘 + 3일 이후로, 주말을 피하고
 * 시험 기간·평가 후 3일 제한을 피한 첫 평일.
 */
export function earliestStart(todayIso: string, events: AcademicEvent[] = []): string {
  const periods = examPeriods(events);
  let cursor = addDaysIso(todayIso, TRIP_RULES.applyDaysBefore);
  for (let guard = 0; guard < 90; guard += 1) {
    const ok =
      !isWeekendIso(cursor) && !examOn(cursor, periods) && !examBanOn(cursor, periods);
    if (ok) return cursor;
    cursor = addDaysIso(cursor, 1);
  }
  return cursor;
}

/** D-day 알약 문구 */
export function ddayLabel(dday: number): string {
  if (dday === 0) return '오늘까지';
  if (dday > 0) return `D-${dday}`;
  return '기한 지남';
}
