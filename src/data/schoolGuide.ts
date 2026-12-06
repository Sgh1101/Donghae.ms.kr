/**
 * 학교 생활 안내 — 부서 연락처 · 교내 공간 · 상·벌점 · 상담
 *
 * 출처: 동해중학교 공식 홈페이지(오시는길·교직원소개·교무분장)와 공개 PDF
 *       `2026학년도 동해중학교 학교교육계획`(부록4 일과운영표, 부록5 교실배치도, p.97 상·벌점).
 *       조사보고 `handoffs/🔍-동해중학교-홈페이지-전수-조사…`의 2-5·2-7절 값을 그대로 옮겼다.
 *
 * ⚠️ 개인정보 원칙: **교사·직원 개인 이름과 개인 번호는 넣지 않는다.** 공개된 학교 대표번호와
 *    부서명만 둔다(홈페이지도 교직원 성명을 `김○만`으로 마스킹해 공개). 방문·전화는 대표번호로.
 */

/** 학교 대표 연락처 — 공개된 번호만 */
export interface SchoolContact {
  id: string;
  name: string;
  /** 이 번호로 물어볼 수 있는 일 */
  purpose: string;
  /** 화면에 보여 주는 번호 (범위 표기 포함) */
  display: string;
  /** 실제 전화 걸기 번호 (범위의 첫 번호) */
  phone: string;
  icon: 'call' | 'business' | 'restaurant';
}

export const schoolContacts: SchoolContact[] = [
  {
    id: 'contact-office',
    name: '교무실',
    purpose: '학적·출결·수업·시간표·평가 문의',
    display: '051-555-4456~8',
    phone: '051-555-4456',
    icon: 'call',
  },
  {
    id: 'contact-admin',
    name: '행정실',
    purpose: '급식비·수익자부담·시설·행정 문의',
    display: '051-556-0281~2',
    phone: '051-556-0281',
    icon: 'business',
  },
  {
    id: 'contact-cafeteria',
    name: '급식실',
    purpose: '식단·알레르기·급식 건의',
    display: '051-556-0283',
    phone: '051-556-0283',
    icon: 'restaurant',
  },
];

export const schoolAddress = {
  address: '부산광역시 동래구 시실로 19-39',
  fax: '051-553-9234',
};

/** "어디에 물어보지?" — 교무분장 기준 주제별 부서 */
export interface DepartmentGuide {
  topic: string;
  department: string;
  /** 같은 부서가 여러 주제를 맡는 경우를 묶어 보여 줄 때 쓴다 */
  note?: string;
}

export const departmentGuides: DepartmentGuide[] = [
  { topic: '학적 · 출결 · 생활기록부', department: '교무기획부' },
  { topic: '일과 · 결보강 · 시간표', department: '교무기획부' },
  { topic: '평가 · 수행평가', department: '교육과정부' },
  { topic: '학교폭력 예방 · 안전', department: '생활안전부' },
  { topic: '정보기기 · 컴퓨터', department: '정보부' },
  { topic: '영재교육', department: '영재교육부' },
  { topic: '교육복지', department: '교육복지부' },
  { topic: '독서 · 동아리 · 학예', department: '인문예술부' },
  { topic: '진로 · 상담', department: '진로상담부' },
  { topic: '체육 · 보건', department: '체육부' },
  { topic: '급식', department: '행정실(영양사)' },
];

/** 교내 공간 — 부록5 교실 배치도 */
export interface CampusFloor {
  floor: string;
  spaces: string[];
}

export interface CampusBuilding {
  id: string;
  name: string;
  /** 화면에 한 줄로 붙는 짧은 설명 */
  hint: string;
  floors: CampusFloor[];
}

export const campusBuildings: CampusBuilding[] = [
  {
    id: 'building-a',
    name: '본관 A동',
    hint: '교실 · 도서실 · 보건실',
    floors: [
      { floor: '1층', spaces: ['1-1 ~ 1-7 교실', '도서실 (동해책마루)', '방송실'] },
      { floor: '2층', spaces: ['3-1 ~ 3-7 교실', '영어교과교실', '보건실', '인성교육실 (동해사)'] },
      { floor: '3층', spaces: ['2-1 ~ 2-7 교실', '수학교과교실'] },
    ],
  },
  {
    id: 'building-b',
    name: '별관 B동',
    hint: 'Wee Class · 진로실 · 동아리',
    floors: [
      { floor: '1층', spaces: ['Wee Class', '진로상담실 (진로실)', '학생자치회실', '창의공작실', '탁구장'] },
    ],
  },
  {
    id: 'building-c',
    name: 'C동',
    hint: '교장실 · 교무실 · 행정실',
    floors: [{ floor: '1층', spaces: ['교장실', '교무실', '행정실'] }],
  },
  {
    id: 'building-d',
    name: 'D동',
    hint: '특별실 (음악 · 컴퓨터 · 미술)',
    floors: [{ floor: '1층', spaces: ['음악실', '컴퓨터실', '미술실'] }],
  },
];

/** Wee Class · 진로상담 — 사전 예약제 */
export const counselingGuide = {
  place: '별관 B동 1층 Wee Class · 진로상담실',
  hours: '아침 · 점심 · 방과후',
  booking: '사전 예약제',
  steps: ['상담 신청', '일정 조율', '상담 진행', '추가 상담 여부 결정'],
  note: '보건실은 성 고충 상담실을 겸해요. 급한 고민은 담임 선생님께 먼저 말해도 돼요.',
};

/** 상·벌점 — 학교교육계획 p.97 */
export const pointPolicy = {
  /** 지각 기준 — 담임시간(조회) 08:30~08:50, 08:50 이후는 병지각·미인정 지각 */
  lateWindow: '08:30 ~ 08:50',
  lateNote: '08:50 이후 등교는 병지각·미인정 지각으로 처리돼요.',
  deductions: [
    {
      points: 1,
      items: ['지각', '실내화 착용 후 운동장 운동', '복장·장신구 위반'],
    },
    {
      points: 2,
      items: ['금지물건 소지(담배·라이터·칼)', '사행성 오락', '교내 휴대폰 미제출·소지', '기물 파손'],
    },
  ],
  rewards: '상점 2~5점 — 선행·바른생활 우수 등',
  thresholds: [
    { points: 15, action: '벌점 상쇄 프로그램 대상', tone: 'orange' as const },
    { points: 20, action: '학생선도위원회 회부', tone: 'red' as const },
  ],
  offsets: [
    { activity: '자율 청소 1시간', points: '5점 상쇄' },
    { activity: '미술치료 1시간', points: '5점 상쇄' },
    { activity: '주말 교내봉사 3시간', points: '15점 상쇄' },
  ],
};

/** 교내 봉사 인정 시수 (학교교육계획) */
export const volunteerHours = [
  { activity: '급식도우미 · 특별구역청소 · 환경봉사대원', hours: '학기당 10시간' },
  { activity: '도서부원 · 방송부원', hours: '1년 10시간' },
  { activity: '학생회 임원', hours: '10시간' },
  { activity: '선거관리위원 (3학년)', hours: '5시간' },
];

export const guideSourceNote =
  '2026학년도 학교교육계획·학교 홈페이지 공개 자료 기준. 개인 이름·개인 번호는 넣지 않았어요.';
