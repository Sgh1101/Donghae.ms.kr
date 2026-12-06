/**
 * 교사용 화면 데이터 (동해온 교사용 — `/teacher` 모바일, `/admin` PC 대시보드)
 *
 * ⚠️ 전부 화면 확인용 더미입니다.
 *    - 학교명만 실제(동해중학교 · 부산광역시 동래구)이고 학급·인물·신청 내역은 가상입니다.
 *    - 특정 학생·교사를 알아볼 수 있는 정보(실명·번호·연락처·이메일)는 넣지 않습니다.
 *    - Phase 3-B에서 Supabase Auth·RLS가 연결되면 이 파일의 상수를 서버 조회 결과로 바꿉니다.
 *
 * 직급 5종(교장·교감·담임·교과·학생) 중 교사 4종의 권한은
 * `supabase/migrations/0001_initial_schema.sql`의 RLS 규칙과 같은 표를 따른다.
 */

import type { PillTone } from '../components/Pill';

export type TeacherRole = 'principal' | 'vice_principal' | 'homeroom_teacher' | 'subject_teacher';

export interface TeacherRoleMeta {
  role: TeacherRole;
  /** 배지에 쓰는 짧은 이름 */
  label: string;
  /** 화면 제목에 쓰는 호칭 */
  displayName: string;
  tone: PillTone;
  /** 권한 범위 한 줄 */
  scope: string;
  /** 이 직급이 하는 일 한 줄 */
  summary: string;
}

export const TEACHER_ROLE_META: Record<TeacherRole, TeacherRoleMeta> = {
  principal: {
    role: 'principal',
    label: '교장',
    displayName: '교장 선생님',
    tone: 'purple',
    scope: '학교 전체 · 전체 반',
    summary: '학교 공지·교장 말씀·학사일정 작성, 교사 승인, 학기·반 설정',
  },
  vice_principal: {
    role: 'vice_principal',
    label: '교감',
    displayName: '교감 선생님',
    tone: 'blue',
    scope: '학교 전체 · 전체 반',
    summary: '학교 공지·가정통신문·교장 말씀 작성, 교사 승인',
  },
  homeroom_teacher: {
    role: 'homeroom_teacher',
    label: '담임',
    displayName: '담임 선생님',
    tone: 'green',
    scope: '담당 반 관리',
    summary: '담당 반 공지·수행평가·시험범위·시간표 변경, 학생 가입 승인',
  },
  subject_teacher: {
    role: 'subject_teacher',
    label: '교과',
    displayName: '교과 선생님',
    tone: 'orange',
    scope: '배정 반 수업 자료',
    summary: '배정된 반의 과목 공지·수행평가·시험범위·시간표 변경',
  },
};

/** 모바일 화면의 직급 미리보기 순서 — 교장 → 교감 → 담임 → 교과 */
export const TEACHER_ROLE_ORDER: TeacherRole[] = [
  'principal',
  'vice_principal',
  'homeroom_teacher',
  'subject_teacher',
];

export interface TeacherCapabilities {
  /** 학교 전체 공지·가정통신문·학사일정 작성 */
  schoolWideWrite: boolean;
  /** 교장 선생님 말씀 작성 */
  principalMessage: boolean;
  /** 교사 계정 추가·승인 */
  approveTeachers: boolean;
  /** 담임 반 학생 가입 승인 */
  approveStudents: boolean;
  /** 전체 반 열람 */
  viewAllClasses: boolean;
  /** 담당 반 공지·수행평가·시험범위·시간표 변경 */
  manageOwnClasses: boolean;
  /** 반 톡 신고 처리·메시지 삭제 */
  manageChat: boolean;
  /** 학기·반 설정 */
  manageSchoolSettings: boolean;
  /**
   * 전교 시간표 관리 — 교장·교감은 기본으로 갖고,
   * 교장·교감이 특정 담임·교과 선생님에게 `can_manage_timetable`로 위임할 수 있다.
   * (위임 여부는 직급이 아니라 사람 단위라 `teacherRoster[].canManageTimetable`에 있다)
   */
  manageTimetableAll: boolean;
}

/** 직급별 권한 — `supabase/migrations/0001_initial_schema.sql`의 RLS 표와 같은 기준 */
export function capabilitiesFor(role: TeacherRole): TeacherCapabilities {
  switch (role) {
    case 'principal':
      return {
        schoolWideWrite: true,
        principalMessage: true,
        approveTeachers: true,
        approveStudents: true,
        viewAllClasses: true,
        manageOwnClasses: true,
        manageChat: true,
        manageSchoolSettings: true,
        manageTimetableAll: true,
      };
    case 'vice_principal':
      return {
        schoolWideWrite: true,
        principalMessage: true,
        approveTeachers: true,
        approveStudents: true,
        viewAllClasses: true,
        manageOwnClasses: true,
        manageChat: true,
        manageSchoolSettings: false,
        manageTimetableAll: true,
      };
    case 'homeroom_teacher':
      return {
        schoolWideWrite: false,
        principalMessage: false,
        approveTeachers: false,
        approveStudents: true,
        viewAllClasses: false,
        manageOwnClasses: true,
        manageChat: true,
        manageSchoolSettings: false,
        manageTimetableAll: false,
      };
    case 'subject_teacher':
    default:
      return {
        schoolWideWrite: false,
        principalMessage: false,
        approveTeachers: false,
        approveStudents: false,
        viewAllClasses: false,
        manageOwnClasses: true,
        manageChat: true,
        manageSchoolSettings: false,
        manageTimetableAll: false,
      };
  }
}

/** 권한 요약 목록 — 화면에 체크/잠금으로 그대로 그린다 */
export interface CapabilityRow {
  key: keyof TeacherCapabilities;
  label: string;
  /** 허용일 때 덧붙이는 설명 */
  note?: string;
  /** 불가일 때 대신 보여 주는 설명 (위임으로 얻을 수 있는 권한 등) */
  noteWhenOff?: string;
}

export const CAPABILITY_ROWS: CapabilityRow[] = [
  { key: 'schoolWideWrite', label: '학교 전체 공지·가정통신문 작성' },
  { key: 'principalMessage', label: '교장 선생님 말씀 작성', note: '교장·교감' },
  { key: 'approveTeachers', label: '교사 계정 추가·승인' },
  { key: 'approveStudents', label: '담임 반 학생 가입 승인' },
  { key: 'viewAllClasses', label: '전체 반 열람' },
  { key: 'manageOwnClasses', label: '담당 반 공지·수행평가·시험범위·시간표 변경' },
  {
    key: 'manageTimetableAll',
    label: '전교 시간표 관리 (보강·결강·단축·특별실)',
    note: '교장·교감',
    noteWhenOff: '시간표 관리자로 위임되면 가능',
  },
  { key: 'manageChat', label: '반 톡 신고 처리·메시지 삭제' },
  { key: 'manageSchoolSettings', label: '학기·반 설정' },
];

/* ------------------------------------------------------------------ *
 * 등록 폼 미리보기 스키마
 *  - 실제 저장은 Supabase 연결(Phase 3-B) 후. 지금은 입력값을 저장·전송하지 않는다.
 * ------------------------------------------------------------------ */

export type TeacherFormId =
  | 'notice'
  | 'newsletter'
  | 'assessment'
  | 'exam'
  | 'timetable'
  | 'principalMessage';

export type TeacherFormFieldKind = 'text' | 'multiline' | 'choice' | 'multi' | 'file';

export interface TeacherFormField {
  key: string;
  label: string;
  placeholder: string;
  kind: TeacherFormFieldKind;
  /** kind가 'choice'·'multi'일 때 고르는 값 */
  choices?: string[];
  helper?: string;
  /** 비워 두어도 등록되는 칸 (예: 가정통신문 공식 홈 원문 링크) */
  optional?: boolean;
  /** 키보드 종류 — 주소 칸은 'url'로 띄운다 */
  keyboardType?: 'url';
  /**
   * 'multi' 칸의 '전체' 선택지 — 고르면 다른 선택을 모두 지운다.
   * 값은 쉼표로 이어 저장한다 (예: '1학년,2학년' · '전체 학년').
   */
  allChoice?: string;
}

export interface TeacherFormDef {
  id: TeacherFormId;
  /** 목록에 보이는 이름 */
  title: string;
  /** 한 줄 설명 */
  description: string;
  /** 등록 대상 (예: '학교 공지 · 담당 반') */
  audience: string;
  /** Ionicons 이름 (그리기 직전에 타입 변환) */
  icon: string;
  saveLabel: string;
  fields: TeacherFormField[];
  /** 이 폼을 쓸 수 있는 직급 — 없으면 담임·교과 포함 전원 */
  roles?: TeacherRole[];
  /** 잠겨 있을 때 보여 주는 안내 */
  lockedNote?: string;
}

export const TEACHER_FORMS: TeacherFormDef[] = [
  {
    id: 'notice',
    title: '공지 등록',
    description: '학교 공지 또는 담당 반 공지를 올려요.',
    audience: '학교 · 담당 반',
    icon: 'megaphone-outline',
    saveLabel: '공지 등록 미리보기',
    fields: [
      {
        key: 'target',
        label: '대상',
        placeholder: '대상을 골라 주세요',
        kind: 'choice',
        choices: ['학교 전체', '2학년 1반', '2학년 3반'],
        helper: '교장·교감은 학교 전체, 담임·교과는 담당 반까지 등록할 수 있어요.',
      },
      {
        key: 'targetGrades',
        label: '대상 학년',
        placeholder: '대상 학년을 골라 주세요',
        kind: 'multi',
        choices: ['전체 학년', '1학년', '2학년', '3학년'],
        allChoice: '전체 학년',
        optional: true,
        helper: '여러 학년을 함께 고를 수 있어요. 아무것도 고르지 않으면 전 학년 대상이에요. (notices.target_grades)',
      },
      { key: 'title', label: '제목', placeholder: '예: 12월 학급 활동 안내', kind: 'text' },
      {
        key: 'body',
        label: '내용',
        placeholder: '공지 내용을 입력해 주세요.',
        kind: 'multiline',
      },
      {
        key: 'applyDeadline',
        label: '신청 마감일 (선택)',
        placeholder: '예: 2026-12-15 또는 12월 15일',
        kind: 'text',
        optional: true,
        helper: '프로그램·공모전처럼 신청을 받는 공지에 넣으면 학생 화면에 D-day 배지가 붙어요. (notices.apply_deadline)',
      },
      {
        key: 'applyMethod',
        label: '신청 방법 (선택)',
        placeholder: '예: 학교 홈페이지에서 신청',
        kind: 'text',
        optional: true,
        helper: '신청·제출 방법 한 줄 (최대 120자). (notices.apply_method)',
      },
      {
        key: 'attachment',
        label: '첨부 (선택)',
        placeholder: 'PDF · HWP · HWPX',
        kind: 'file',
        optional: true,
        helper: 'PDF·HWP·HWPX, 20MB 이하. 한글 파일은 기기 앱에서 열려요. 저장소(0016)가 없으면 글만 저장되고 파일은 안내로 끝나요.',
      },
    ],
  },
  {
    id: 'newsletter',
    title: '가정통신문',
    description: '학부모님께 보내는 가정통신문을 등록해요.',
    audience: '학교 · 학년',
    icon: 'document-text-outline',
    saveLabel: '가정통신문 등록 미리보기',
    fields: [
      {
        key: 'targetGrades',
        label: '대상 학년',
        placeholder: '대상 학년을 골라 주세요',
        kind: 'multi',
        choices: ['전체 학년', '1학년', '2학년', '3학년'],
        allChoice: '전체 학년',
        optional: true,
        helper: '여러 학년이 함께 받는 통신문은 1·2학년처럼 고르세요. 아무것도 고르지 않으면 전 학년이에요. (newsletters.target_grades)',
      },
      { key: 'title', label: '제목', placeholder: '예: 겨울방학 생활 안내', kind: 'text' },
      {
        key: 'body',
        label: '내용',
        placeholder: '가정통신문 본문을 입력해 주세요.',
        kind: 'multiline',
      },
      {
        key: 'requiresResponse',
        label: '회신 필요 여부',
        placeholder: '회신이 필요하면 골라 주세요',
        kind: 'choice',
        choices: ['회신 없음', '동의', '제출'],
        optional: true,
        helper: '동의서·제출 서류가 있으면 골라 주세요. 고르지 않으면 회신 없는 안내문이에요. 학생 화면에 동의/제출 체크가 생겨요. (newsletters.requires_response · response_kind)',
      },
      {
        key: 'responseDeadline',
        label: '회신 마감일',
        placeholder: '예: 2026-12-12 또는 12월 12일',
        kind: 'text',
        optional: true,
        helper: '동의·제출을 고른 경우에만 쓰여요. 비워 두면 기한 없이 안내만 해요. (newsletters.response_deadline)',
      },
      {
        key: 'sourceUrl',
        label: '공식 홈 원문·인쇄 링크 (선택)',
        placeholder: 'https://school.busanedu.net/psdonghae-m/...',
        kind: 'text',
        optional: true,
        keyboardType: 'url',
        helper:
          '학교 홈페이지 가정통신문 글 주소를 넣으면 학생·학부모 화면에 🖨️ 인쇄하기 / 공식 원문 다운로드 버튼이 생겨요. http:// 또는 https:// 주소만 됩니다.',
      },
      {
        key: 'attachment',
        label: '첨부 (선택)',
        placeholder: 'PDF · HWP · HWPX',
        kind: 'file',
        optional: true,
        helper: 'PDF·HWP·HWPX, 20MB 이하. 가정통신문 쓰기는 교장·교감 정책입니다. 한글 파일은 기기 앱에서 열려요.',
      },
    ],
  },
  {
    id: 'assessment',
    title: '수행평가',
    description: '담당 반 수행평가 일정과 안내를 등록해요.',
    audience: '담당 반',
    icon: 'create-outline',
    saveLabel: '수행평가 등록 미리보기',
    fields: [
      {
        key: 'class',
        label: '반',
        placeholder: '반을 골라 주세요',
        kind: 'choice',
        choices: ['2학년 1반', '2학년 3반'],
        helper: '로그인하면 담당 반 중에서 고를 수 있어요.',
      },
      { key: 'subject', label: '과목', placeholder: '예: 수학', kind: 'text' },
      { key: 'title', label: '평가명', placeholder: '예: 2학기 단원 평가', kind: 'text' },
      { key: 'due', label: '마감일', placeholder: '예: 12월 15일 (화)', kind: 'text' },
      { key: 'guide', label: '안내', placeholder: '준비물·평가 방식', kind: 'multiline' },
    ],
  },
  {
    id: 'exam',
    title: '시험범위',
    description: '기말고사 시험범위를 과목별로 등록해요.',
    audience: '담당 반 · 과목',
    icon: 'reader-outline',
    saveLabel: '시험범위 등록 미리보기',
    fields: [
      {
        key: 'class',
        label: '반',
        placeholder: '반을 골라 주세요',
        kind: 'choice',
        choices: ['2학년 1반', '2학년 3반'],
        helper: '로그인하면 담당 반 중에서 고를 수 있어요.',
      },
      { key: 'exam', label: '시험', placeholder: '예: 2학기 기말고사', kind: 'text' },
      { key: 'subject', label: '과목', placeholder: '예: 수학', kind: 'text' },
      { key: 'range', label: '범위', placeholder: '예: 3단원 ~ 5단원', kind: 'text' },
      { key: 'note', label: '비고', placeholder: '예: 교과서 120~180쪽', kind: 'text' },
    ],
  },
  {
    id: 'timetable',
    title: '시간표 변경',
    description: '보강·결강·단축수업을 날짜와 교시에 등록해요.',
    audience: '담당 반',
    icon: 'calendar-outline',
    saveLabel: '시간표 변경 등록 미리보기',
    fields: [
      {
        key: 'class',
        label: '반',
        placeholder: '반을 골라 주세요',
        kind: 'choice',
        choices: ['2학년 1반', '2학년 3반'],
        helper: '로그인하면 담당 반 중에서 고를 수 있어요.',
      },
      { key: 'date', label: '날짜', placeholder: '예: 2026-12-08', kind: 'text' },
      {
        key: 'period',
        label: '교시',
        placeholder: '교시를 골라 주세요',
        kind: 'choice',
        choices: ['1교시', '2교시', '3교시', '4교시', '5교시', '6교시', '7교시'],
      },
      {
        key: 'kind',
        label: '변경 유형',
        placeholder: '변경 유형을 골라 주세요',
        kind: 'choice',
        choices: ['보강', '결강', '단축', '특별실'],
      },
      { key: 'subject', label: '과목 · 교실', placeholder: '예: 수학 · 2학년 1반 교실', kind: 'text' },
      { key: 'reason', label: '사유', placeholder: '예: 담당 선생님 출장', kind: 'text' },
    ],
  },
  {
    id: 'principalMessage',
    title: '교장 선생님 말씀',
    description: '이번 주 교장 선생님 말씀을 등록해요.',
    audience: '학교 전체',
    icon: 'school-outline',
    saveLabel: '말씀 등록 미리보기',
    roles: ['principal', 'vice_principal'],
    lockedNote: '교장·교감만 작성할 수 있어요.',
    fields: [
      { key: 'week', label: '주차', placeholder: '예: 12월 2주', kind: 'text' },
      { key: 'title', label: '제목', placeholder: '예: 한 해를 정리하는 12월', kind: 'text' },
      {
        key: 'body',
        label: '말씀',
        placeholder: '학생들에게 전할 말씀을 입력해 주세요.',
        kind: 'multiline',
      },
    ],
  },
];

/** 직급이 이 폼을 쓸 수 있는지 */
export function canUseForm(def: TeacherFormDef, role: TeacherRole): boolean {
  return !def.roles || def.roles.includes(role);
}

/* ------------------------------------------------------------------ *
 * 더미 화면 데이터
 * ------------------------------------------------------------------ */

export const teacherSchool = {
  name: '동해중학교',
  region: '부산광역시 동래구',
  semesterLabel: '2026학년도 2학기',
  weekLabel: '12월 2주',
};

export const teacherProfile = {
  displayName: '담임 선생님',
  subject: '수학',
  homeroomClass: '2학년 1반',
  /** 담임·교과가 맡은 반 */
  classes: ['2학년 1반', '2학년 3반'],
  /** 교장·교감이 열람하는 전체 반 */
  allClasses: ['1학년 1반', '1학년 2반', '2학년 1반', '2학년 2반', '2학년 3반', '3학년 1반', '3학년 2반'],
};

/**
 * 교사 명단 (가상) — 승인·교사 관리 화면에서 시간표 관리자 권한을 켜고 끈다.
 *
 * `canManageTimetable`은 직급(role)이 아니라 사람 단위 권한이다.
 * 실제 저장은 `supabase/migrations/0002_timetable_manager_role.sql`의
 * `profiles.can_manage_timetable`이며, 켜고 끄는 함수는 `set_timetable_manager()`다.
 */
export interface TeacherRosterEntry {
  id: string;
  /** 가상 이름 */
  name: string;
  subject: string;
  /** 담임 반 (없으면 교과 전담) */
  homeroomClass?: string;
  /** 이 선생님이 가르치는 반 */
  classes: string[];
  canManageTimetable: boolean;
}

export const teacherRoster: TeacherRosterEntry[] = [
  { id: 'tr-1', name: '김하늘', subject: '국어', homeroomClass: '1학년 1반', classes: ['1학년 1반'], canManageTimetable: false },
  { id: 'tr-2', name: '이준호', subject: '수학', homeroomClass: '2학년 1반', classes: ['2학년 1반', '2학년 3반'], canManageTimetable: true },
  { id: 'tr-3', name: '박서연', subject: '영어', homeroomClass: '2학년 3반', classes: ['2학년 1반', '2학년 3반'], canManageTimetable: false },
  { id: 'tr-4', name: '정민수', subject: '과학', homeroomClass: '3학년 1반', classes: ['3학년 1반', '3학년 2반'], canManageTimetable: false },
  { id: 'tr-5', name: '최유진', subject: '사회·도덕', homeroomClass: '1학년 2반', classes: ['1학년 2반', '2학년 2반'], canManageTimetable: false },
  { id: 'tr-6', name: '오세훈', subject: '기술·가정·정보', classes: ['1학년 1반', '1학년 2반', '2학년 3반'], canManageTimetable: false },
];

export interface PendingStudent {
  id: string;
  name: string;
  classLabel: string;
  studentNumber: number;
  requestedAt: string;
}

/** 가상 이름만 — 실제 학생 정보 아님 */
export const pendingStudents: PendingStudent[] = [
  { id: 'ps-1', name: '서연', classLabel: '2학년 1반', studentNumber: 13, requestedAt: '12월 6일 오전' },
  { id: 'ps-2', name: '민준', classLabel: '2학년 1반', studentNumber: 21, requestedAt: '12월 6일 오전' },
  { id: 'ps-3', name: '지우', classLabel: '2학년 1반', studentNumber: 27, requestedAt: '12월 5일 오후' },
];

export interface PendingTeacher {
  id: string;
  label: string;
  subject: string;
  requestedAt: string;
}

export const pendingTeachers: PendingTeacher[] = [
  { id: 'pt-1', label: '신규 수학 교사', subject: '수학', requestedAt: '12월 5일' },
  { id: 'pt-2', label: '신규 영어 교사', subject: '영어', requestedAt: '12월 5일' },
  { id: 'pt-3', label: '신규 보건 교사', subject: '보건', requestedAt: '12월 4일' },
];

export interface TeacherChangeItem {
  id: string;
  when: string;
  kind: '보강' | '결강' | '단축' | '특별실';
  subject: string;
  reason: string;
}

/** 이번 주 등록된 시간표 변경 (더미) */
export const teacherWeekChanges: TeacherChangeItem[] = [
  { id: 'tc-1', when: '12월 8일 (화) 2교시', kind: '보강', subject: '수학', reason: '단원 평가 보충' },
  { id: 'tc-2', when: '12월 9일 (수) 5교시', kind: '결강', subject: '수학', reason: '교내 연수' },
];

/** 오늘 할 일 요약 — 화면 상단 카드 */
export function teacherTaskSummary(caps: TeacherCapabilities): {
  pendingStudents: number;
  pendingTeachers: number;
  weekChanges: number;
  openQuestions: number;
} {
  return {
    pendingStudents: caps.approveStudents ? pendingStudents.length : 0,
    pendingTeachers: caps.approveTeachers ? pendingTeachers.length : 0,
    weekChanges: teacherWeekChanges.length,
    openQuestions: 2,
  };
}
