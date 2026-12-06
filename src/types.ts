/**
 * ClassBoard 공용 타입
 * 화면과 샘플 데이터가 같은 모양을 쓰도록 여기서만 정의합니다.
 * Phase 3에서 NEIS API·관리자 서버 응답을 붙일 때도 이 타입을 어댑터에서 채웁니다.
 */

export type TabKey = 'school' | 'timetable' | 'class' | 'chat' | 'admin';

export type NoticeCategory = '학사' | '행사' | '안전' | '일반';

export type NoticeAttachmentFormat = 'PDF' | 'HWP';

export interface NoticeAttachment {
  id: string;
  name: string;
  format: NoticeAttachmentFormat;
  sizeLabel: string;
  /** 저장소 경로. 없으면 샘플 안내만 보여 준다. */
  path?: string;
}

export interface SchoolNotice {
  id: string;
  title: string;
  summary: string;
  content?: string;
  attachments?: NoticeAttachment[];
  category: NoticeCategory;
  date: string;
  isNew?: boolean;
  /**
   * 대상 학년. 비어 있거나 없으면 **전 학년 대상**이다.
   * 예: `[1, 2]` → 1·2학년, `[3]` → 3학년만.
   */
  targetGrades?: number[] | null;
  /**
   * 신청·접수 마감일 (`YYYY-MM-DD`). 값이 있으면 목록·상세에 D-day 배지가 붙고,
   * `우리 학교` 홈의 '신청·접수' 섹션에 마감 순으로 모인다. 없으면 마감 없는 안내문이다.
   */
  applyDeadline?: string | null;
  /** 신청·제출 방법 (예: '학교 홈페이지에서 신청', '담임 선생님께 신청서 제출') */
  applyMethod?: string | null;
}

export interface PrincipalMessage {
  date: string;
  author: string;
  title: string;
  message: string;
}

export interface Meal {
  date: string;
  /** 예: '중식' */
  type: string;
  calories: string;
  /** 메뉴 이름 (알레르기 번호 표기 제거) — 목록·미리보기용 */
  dishes: string[];
  /** 메뉴별 알레르기 번호 — 접시 단위 경고에 쓴다 (없으면 `dishes`+`allergens`로 대체) */
  dishItems?: MealDish[];
  /** 알레르기 유발 식품 번호 (NEIS 표기) */
  allergens: string[];
  /** 원산지·영양 정보 등 보조 문구 */
  note?: string;
}

/** 급식 한 접시 — 이름과 그 접시에 든 알레르기 번호 */
export interface MealDish {
  name: string;
  /** 알레르기 유발 식품 번호 1~19 ('1' ~ '19') */
  allergens: string[];
}

export type AcademicEventKind = '시험' | '행사' | '방학' | '기타';

export interface AcademicEvent {
  id: string;
  title: string;
  date: string;
  /** 오늘 기준 남은 일수 (샘플 데이터에서는 미리 계산된 값) */
  dday: number;
  kind: AcademicEventKind;
}

export type AssignmentKind = '수행평가' | '과제';

export interface Assignment {
  id: string;
  subject: string;
  title: string;
  due: string;
  kind: AssignmentKind;
  /** 마감까지 남은 일수 */
  dday: number;
  description?: string;
}

export interface ExamScope {
  id: string;
  subject: string;
  range: string;
  note?: string;
}

export interface ChecklistItem {
  id: string;
  title: string;
  subject: string;
  due: string;
  note?: string;
  /** 서버 `submissions`와 연결된 수행평가·과제 id (서버 모드에서만 채워진다) */
  assessmentId?: string;
  /** 내가 제출 완료로 체크했는지 (서버 모드) */
  submitted?: boolean;
}

/* ------------------------------------------------------------------ *
 * 가정통신문 (school newsletters)
 *  - 교장·교감이 등록하고, 학생은 학년 대상이면 읽는다 (RLS)
 * ------------------------------------------------------------------ */

export interface Newsletter {
  id: string;
  title: string;
  summary: string;
  body: string;
  attachments: NoticeAttachment[];
  /** null이면 전 학년 대상 (기존 단일 필드 — 호환 유지) */
  targetGrade: number | null;
  /**
   * 대상 학년 배열. 값이 있으면 이 배열을 우선하고 `targetGrade`는 보조값이 된다.
   * 예: `[1, 2]` → 1·2학년 (스마트기기 검사 동의처럼 여러 학년이 받는 통신문)
   */
  targetGrades?: number[] | null;
  /** 동의서·제출이 필요한 통신문인지 */
  requiresResponse?: boolean;
  /** 회신·제출 기한 (`YYYY-MM-DD`) — 있으면 상세·목록에 D-day 배지 */
  responseDeadline?: string | null;
  /** 회신 종류 — '동의' | '제출' */
  responseKind?: '동의' | '제출' | null;
  date: string;
  isNew?: boolean;
  /**
   * 학교 공식 홈페이지의 원문·인쇄 다운로드 주소 (`http://` · `https://`만).
   * 값이 있으면 상세 화면에 `🖨️ 인쇄하기 / 공식 원문 다운로드` 버튼이 뜨고, 없으면 `null`.
   * 저장 위치는 `newsletters.source_url`(0004)이며, 적용 전 서버에서는 `attachments` jsonb에 같은 주소를 둔다.
   */
  sourceUrl: string | null;
}

export interface QaAnswer {
  author: string;
  text: string;
  createdAt: string;
}

export interface QaItem {
  id: string;
  authorLabel: string;
  question: string;
  createdAt: string;
  answer?: QaAnswer;
  /** 서버 질문의 작성자. 샘플 질문에는 없다. 차단은 이 값으로 user_blocks에 넣는다. */
  authorId?: string;
  /** 서버 질문의 반. 교사용 답변 목록에서 어느 반 질문인지 표시한다. */
  classId?: string;
  classLabel?: string;
  /** 내가 쓴 질문이면 true — 수정·삭제 버튼을 노출 */
  isMine?: boolean;
}

/* ------------------------------------------------------------------ *
 * 반 톡 (학급 단톡)
 *  - UGC이므로 신고·차단·(관리자) 삭제 대상이다 (Play 정책 8.1)
 *  - Phase 3에서 서버 메시지가 이 모양 그대로 내려온다
 * ------------------------------------------------------------------ */

/** 발신자 역할 — 말풍선 옆 배지(선생님·반장)를 정한다 */
export type ChatRole = 'teacher' | 'leader' | 'student';

/** 말풍선 반응(리액션) — 카톡 단톡방처럼 말풍선 아래 알약으로 붙는다 */
export interface ChatReaction {
  /** 이모지 하나 (예: '❤️') */
  emoji: string;
  /** 이 반응을 누른 사람 수 */
  count: number;
  /** 내가 눌렀는지 — 알약을 파랗게 강조하고, 다시 누르면 취소된다 */
  mine?: boolean;
}

export interface ChatMessage {
  id: string;
  /** 작성자 식별자 — 차단은 authorId 단위로 적용한다 */
  authorId: string;
  authorName: string;
  role: ChatRole;
  text: string;
  /** 'HH:MM' (24시간) — 화면에는 '오전 8:06'처럼 바꿔 보여 준다 */
  createdAt: string;
  /** 내가 보낸 메시지면 true — 오른쪽 파란 말풍선 */
  isMine?: boolean;
  /** 아직 읽지 않은 인원 수 — 말풍선 옆 작은 숫자. 없거나 0이면 숨긴다 */
  unread?: number;
  /** 말풍선 아래 반응 알약 */
  reactions?: ChatReaction[];
  /** 본문에서 파란색으로 강조할 @멘션 대상 이름 ('@'는 빼고 적는다) */
  mentions?: string[];
}

/** 반 톡 상단에 고정되는 우리 반 중요 공지 1줄 */
export interface ClassChatNotice {
  id: string;
  text: string;
  author: string;
  createdAt: string;
}

/* ------------------------------------------------------------------ *
 * 시간표
 *  - `TimetableSlot`  : 정규 주간 시간표 한 칸 (Phase 3에서 NEIS misTimetable이 채운다)
 *  - `TimetableOverride` : 특정 날짜·교시의 관리자 변경(임시시간표). 항상 정규 시간표보다 우선한다.
 * ------------------------------------------------------------------ */

/** 수업이 있는 요일 (월~금) */
export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri';

/** 교시별 수업 시각 */
export interface PeriodTime {
  /** 1 ~ 7 */
  period: number;
  /** 'HH:MM' */
  start: string;
  end: string;
}

/**
 * 시간표 칸의 출처.
 * 병합 우선순위: `admin`(관리자 임시시간표) > `neis`(정규·NEIS 시간표)
 */
export type TimetableSource = 'neis' | 'admin';

/** 정규 주간 시간표의 한 칸 */
export interface TimetableSlot {
  id: string;
  day: Weekday;
  period: number;
  subject: string;
  teacher?: string;
  room?: string;
  /** 기본값은 'neis' — Phase 3 어댑터가 채운다 */
  source?: TimetableSource;
}

/** 임시시간표 변경 유형 */
export type TimetableChangeKind = '보강' | '결강' | '단축' | '특별실';

/** 관리자가 등록한 특정 날짜·교시의 수업 변경 */
export interface TimetableOverride {
  id: string;
  /** 적용 날짜 YYYY-MM-DD */
  date: string;
  day: Weekday;
  period: number;
  kind: TimetableChangeKind;
  /** 변경 전 과목 (등록 시점의 정규 시간표 값) */
  originalSubject: string;
  /** 변경 후 과목. 결강이면 없다 */
  subject?: string;
  teacher?: string;
  room?: string;
  /** 변경 사유 메모 (예: '담당 선생님 출장') */
  reason?: string;
  /** 단축수업처럼 시각이 달라질 때만 채운다 ('HH:MM') */
  start?: string;
  end?: string;
  source: 'admin';
  createdAt: string;
}

/**
 * 날짜별 교시 수 (학사일정 · 교사 입력)
 *
 * 학사일정 표는 "12/9(수) 4/4/4 기말고사"처럼 날짜마다 학년별 마지막 교시를 알려 준다.
 * 표의 요일 표기는 틀린 곳이 있어(12/30을 '금' 등) 요일은 반드시 `date`에서 계산한다.
 */
export interface DayPeriodOverride {
  id: string;
  /** 적용 날짜 YYYY-MM-DD — 요일은 이 날짜에서 계산한다 */
  date: string;
  /** null이면 전 학년 공통 */
  grade: number | null;
  /** 그날 마지막 교시. 0이면 수업 없는 날(종업식 등) */
  lastPeriod: number;
  /** 화면에 같이 보여 줄 사유 (예: '기말고사 4시간') */
  reason?: string;
  /** 학사일정 표에서 그대로 옮긴 값인지(true=교사 확인 완료) */
  verified: boolean;
  source?: 'academic' | 'teacher';
}

/** 날짜 하나의 일과 — 담임시간·점심·마지막 교시·하교 시각 */
export interface DayPlan {
  date: string;
  /** 주말·휴일이면 null */
  weekday: Weekday | null;
  /** 0~7. 0이면 수업 없음 */
  lastPeriod: number;
  /** 실제로 있는 교시만 (1~lastPeriod) */
  periods: PeriodTime[];
  /** 담임시간(조회) — 수업일만 */
  homeroom: { start: string; end: string } | null;
  /** 점심시간 — 5교시 이후가 있는 날만 */
  lunch: { start: string; end: string } | null;
  /** 마지막 교시 종료 시각 = 하교 시각. 수업 없는 날이면 null */
  dismissal: string | null;
  reason?: string;
  /** 'default'면 요일 기본값, 'override'면 학사일정·교사 입력 */
  source: 'default' | 'override';
  verified: boolean;
}

/** 한 학기 학급 시간표 */
export interface ClassTimetable {
  schoolName: string;
  /** 예: '2학년 1반' */
  classLabel: string;
  /** 예: '2026학년도 2학기' */
  semesterLabel: string;
  periods: PeriodTime[];
  slots: TimetableSlot[];
}

/** 오늘 기준 한 교시의 상태 */
export type PeriodState = 'past' | 'now' | 'next' | 'upcoming';

/** 병합이 끝난 한 교시 (화면이 그대로 그린다) */
export interface ResolvedPeriod {
  day: Weekday;
  period: number;
  /** 'HH:MM' */
  start: string;
  end: string;
  /** 결강이면 false */
  hasClass: boolean;
  /** 결강이면 '수업 없음' */
  subject: string;
  teacher?: string;
  room?: string;
  source: TimetableSource;
  /** 관리자 변경이 있으면 채워진다 */
  change?: {
    kind: TimetableChangeKind;
    originalSubject: string;
    reason?: string;
  };
  state: PeriodState;
}

/** 조회한 날짜와 오늘의 관계 */
export type DayRelation = 'past' | 'today' | 'future' | 'closed';

/** 하루치 시간표 */
export interface ResolvedDay {
  date: string;
  /** 주말·공휴일이면 null */
  weekday: Weekday | null;
  relation: DayRelation;
  periods: ResolvedPeriod[];
  currentPeriod?: number;
  nextPeriod?: number;
  changeCount: number;
  /** 그날 일과 (담임시간·점심·마지막 교시·하교 시각) */
  plan: DayPlan;
}
