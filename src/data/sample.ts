/**
 * 샘플 데이터 (동해중학교 예시 기반)
 *
 * ⚠️ 학교명만 실제(부산광역시 동래구 동해중학교)이고, 학년·반·인물·공지·급식·시험 범위는
 *    전부 화면 확인용 더미입니다. 특정 학생을 알아볼 수 있는 정보(이름·번호·주소·실제 학급)는
 *    넣지 않습니다. Phase 3에서 NEIS Open API(급식·학사일정)와 관리자 데이터로 교체합니다.
 */

import type {
  AcademicEvent,
  Assignment,
  ChatMessage,
  ChecklistItem,
  ClassChatNotice,
  ClassTimetable,
  DayPeriodOverride,
  ExamScope,
  Meal,
  Newsletter,
  PrincipalMessage,
  QaItem,
  SchoolNotice,
  TimetableOverride,
  TimetableSlot,
  Weekday,
} from '../types';
import { PERIOD_TIMES } from './bellSchedule';
import { addDays, schoolWeekStart, toISODate, WEEKDAYS } from '../utils/timetable';

export interface SchoolProfile {
  name: string;
  region: string;
  classLabel: string;
  homeroomTeacher: string;
  /** 오늘 날짜 라벨 (샘플) */
  todayLabel: string;
}

export const schoolProfile: SchoolProfile = {
  name: '동해중학교',
  region: '부산광역시 동래구',
  classLabel: '2학년 1반',
  homeroomTeacher: '담임 선생님',
  todayLabel: '12월 7일 (월)',
};

/**
 * 교장 선생님 말씀 — 등록된 말씀이 있을 때만 화면에 노출한다.
 * 서버 연동 후에는 관리자가 등록하지 않았거나 이번 주 말씀이 없으면 `null`.
 */
export const principalMessage: PrincipalMessage | null = {
  date: '2026-12-01',
  author: '교장 선생님',
  title: '한 해를 정리하는 12월',
  message:
    '동해중학교 학생 여러분, 어느덧 한 해의 마지막 달입니다. 남은 기말고사와 학급 활동을 차분히 마무리하고, 겨울방학에는 스스로 세운 작은 목표 하나를 꼭 지켜 보세요. 등하굣길 안전에 특히 유의하기 바랍니다.',
};

/** 오늘의 급식 (NEIS 나이스 급식 API 응답을 화면 모양으로 옮긴 예시) */
export const todayMeal: Meal = {
  date: '2026-12-07',
  type: '중식',
  calories: '812 kcal',
  dishes: [
    '친환경 현미밥',
    '쇠고기 미역국',
    '치킨까스 & 소스',
    '숙주나물무침',
    '배추김치',
    '요구르트',
  ],
  allergens: ['1', '5', '6', '13'],
  note: '급식 정보는 나이스(NEIS) 급식 식단 API에서 자동으로 불러옵니다.',
};

/** 오늘(기기 날짜)부터 남은 일수 — 샘플 D-day가 날짜에 맞게 따라간다 */
function daysUntil(isoDate: string): number {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const target = new Date(`${isoDate}T00:00:00`);
  return Math.round((target.getTime() - start.getTime()) / 86_400_000);
}

export const academicEvents: AcademicEvent[] = [
  { id: 'ev-1', title: '2학기 기말고사', date: '2026-12-09', dday: daysUntil('2026-12-09'), kind: '시험' },
  { id: 'ev-2', title: '과학 탐구 발표회', date: '2026-12-18', dday: daysUntil('2026-12-18'), kind: '행사' },
  { id: 'ev-3', title: '겨울방학식·종업식', date: '2027-01-06', dday: daysUntil('2027-01-06'), kind: '방학' },
];

export const schoolNotices: SchoolNotice[] = [
  {
    id: 'sn-1',
    title: '2026학년도 2학기 기말고사 시간표 안내',
    summary: '12월 9일(수)~11일(금) 3일간 4교시씩 실시, 교시별 시간표와 유의 사항을 확인하세요.',
    content:
      '2026학년도 2학기 기말고사를 아래와 같이 실시합니다. 학생들은 첨부된 교시별 시간표를 확인하고, 시험 당일 준비물을 미리 챙겨 주세요.\n\n시험 기간: 2026년 12월 9일(수)~12월 11일(금), 하루 4교시\n대상: 전 학년\n\n시험 기간에는 4교시(12:30)로 수업을 마치고 하교합니다. 시험 시작 10분 전까지 입실해 주세요. 휴대전화와 전자기기는 전원을 끄고 가방에 보관하며, 답안 작성 시 안내 방송과 감독 선생님의 안내를 따라 주세요.\n\n문의 사항은 담임 선생님께 알려 주세요.',
    attachments: [
      { id: 'att-sn-1-1', name: '2학기_기말고사_시간표.pdf', format: 'PDF', sizeLabel: '248 KB' },
      { id: 'att-sn-1-2', name: '시험_유의사항.hwp', format: 'HWP', sizeLabel: '64 KB' },
    ],
    category: '학사',
    date: '2026-12-04',
    isNew: true,
  },
  {
    id: 'sn-2',
    title: '겨울방학 방과후학교 수강 신청',
    summary: '신청 기간 12월 8일~12일, 학교 홈페이지에서 신청합니다.',
    content:
      '겨울방학 방과후학교 수강 신청을 안내합니다. 신청 기간은 12월 8일부터 12월 12일까지이며, 강좌별 정원과 일정은 학교 홈페이지에서 확인해 주세요.\n\n신청 전 수업 요일과 준비물을 확인하고, 신청 내용을 변경해야 할 경우 기간 내에 담임 선생님께 알려 주세요.',
    attachments: [
      { id: 'att-sn-2-1', name: '방과후학교_신청안내.hwp', format: 'HWP', sizeLabel: '82 KB' },
    ],
    category: '학사',
    date: '2026-12-03',
    isNew: true,
    targetGrades: null,
    applyDeadline: '2026-12-12',
    applyMethod: '학교 홈페이지에서 신청',
  },
  {
    id: 'sn-3',
    title: '교내 과학 탐구 발표회 참가팀 모집',
    summary: '3인 1팀, 12월 10일까지 과학실로 신청서 제출.',
    content:
      '교내 과학 탐구 발표회에 참가할 팀을 모집합니다. 3인 1팀으로 구성해 신청서를 작성하고, 12월 10일까지 과학실로 제출해 주세요.\n\n· 일시: 2026년 12월 18일(금) 5~6교시\n· 장소: 본관 3층 시청각실\n· 발표 시간: 팀당 7분(발표 5분, 질의 2분)\n\n신청서는 과학실 앞에 비치되어 있으며, 문의는 과학 선생님께 해 주세요.',
    category: '행사',
    date: '2026-12-01',
    targetGrades: null,
    applyDeadline: '2026-12-10',
    applyMethod: '과학실로 신청서 제출',
  },
  {
    id: 'sn-6',
    title: '겨울 과학 캠프 참가자 모집 (1·2학년)',
    summary: '12월 9일까지 담임 선생님께 신청서 제출, 1·2학년 30명 선착순.',
    content:
      '겨울 과학 캠프 참가자를 모집합니다.\n\n· 대상: 1·2학년 30명(선착순)\n· 기간: 2027년 1월 12일(화)~13일(수), 1박 2일\n· 장소: 부산과학체험관 일대\n· 참가비: 없음(점심·교통 지원)\n\n참가를 원하는 학생은 12월 9일까지 담임 선생님께 신청서를 제출해 주세요. 신청 인원이 많으면 학년별로 조정될 수 있습니다.',
    attachments: [
      { id: 'att-sn-6-1', name: '겨울과학캠프_신청서.hwp', format: 'HWP', sizeLabel: '46 KB' },
    ],
    category: '행사',
    date: '2026-12-02',
    isNew: true,
    targetGrades: [1, 2],
    applyDeadline: '2026-12-09',
    applyMethod: '담임 선생님께 신청서 제출',
  },
  {
    id: 'sn-7',
    title: '3학년 고입 설명회 참석 신청',
    summary: '12월 8일까지 학교 홈페이지에서 신청, 12월 12일 오후 6시 시청각실.',
    content:
      '3학년 학생과 학부모님을 대상으로 고입 설명회를 엽니다.\n\n· 일시: 2026년 12월 12일(금) 오후 6시\n· 장소: 본관 3층 시청각실\n· 내용: 고등학교 선택 기준, 진학 일정, 상담 신청 방법\n\n참석을 원하는 학생·학부모님은 12월 8일까지 학교 홈페이지에서 신청해 주세요. 자리가 한정되어 있어 신청 순서대로 마감됩니다.',
    category: '학사',
    date: '2026-12-03',
    isNew: true,
    targetGrades: [3],
    applyDeadline: '2026-12-08',
    applyMethod: '학교 홈페이지에서 신청',
  },
  {
    id: 'sn-8',
    title: '교내 발명 아이디어 공모전',
    summary: '11월 28일 마감, 우수작은 부산시 발명대회에 출품합니다.',
    content:
      '교내 발명 아이디어 공모전을 실시합니다. 생활 속 불편을 해결하는 아이디어를 A4 1장으로 정리해 제출해 주세요.\n\n· 마감: 2026년 11월 28일(토)\n· 제출: 발명 동아리 담당 선생님\n· 시상: 최우수 1명, 우수 3명\n\n마감된 공모전입니다. 우수작은 부산시 발명대회에 출품합니다.',
    category: '행사',
    date: '2026-11-20',
    targetGrades: null,
    applyDeadline: '2026-11-28',
    applyMethod: '발명 동아리 담당 선생님께 제출',
  },
  {
    id: 'sn-4',
    title: '등굣길 교통안전 캠페인 안내',
    summary: '정문 앞 횡단보도에서 12월 8일 아침 8시에 진행합니다.',
    category: '안전',
    date: '2026-11-28',
    targetGrades: null,
  },
  {
    id: 'sn-5',
    title: '12월 보건교육 실시 안내',
    summary: '학급별 보건 수업 일정은 학급 게시판을 확인하세요.',
    category: '일반',
    date: '2026-11-26',
  },
];

/** 가정통신문 (학생 앱 미리보기) — 실제 등록 글은 Supabase `newsletters`가 우선한다 */
export const newsletters: Newsletter[] = [
  {
    id: 'nl-1',
    title: '2026학년도 2학기 기말고사 가정통신문',
    summary: '기말고사 기간·준비물·결시생 안내를 학부모님께 알려 드립니다.',
    body:
      '학부모님께 알려 드립니다.\n\n2026학년도 2학기 기말고사를 12월 9일(수)부터 12월 11일(금)까지 실시합니다. 시험 기간에는 하루 4교시로 수업을 마치고 12:30에 하교합니다. 시험 기간 중 학생들이 건강하게 시험에 임할 수 있도록 가정에서도 살펴 주시기 바랍니다.\n\n1. 시험 기간: 2026년 12월 9일(수) ~ 12월 11일(금)\n2. 대상: 전 학년\n3. 준비물: 필기도구, 개인 물병(투명)\n4. 유의 사항: 시험 중 휴대전화·전자기기 사용 금지, 결시 시 담임 선생님께 사전 연락\n\n첨부된 안내문과 시험 시간표를 함께 확인해 주세요.',
    attachments: [
      { id: 'att-nl-1-1', name: '기말고사_가정통신문.pdf', format: 'PDF', sizeLabel: '312 KB' },
      { id: 'att-nl-1-2', name: '결시생_안내.hwp', format: 'HWP', sizeLabel: '58 KB' },
    ],
    targetGrade: null,
    date: '2026-12-05',
    isNew: true,
    // 동해중학교 홈페이지 가정통신문 게시판 (실제 공개 주소) — 상세 화면에 인쇄·원문 버튼이 뜬다
    sourceUrl: 'https://school.busanedu.net/psdonghae-m/na/ntt/selectNttList.do?bbsId=1031740&mi=671044',
  },
  {
    id: 'nl-2',
    title: '겨울방학 생활 안전 안내',
    summary: '방학 중 교통안전·화재 예방·개인정보 보호 수칙을 안내합니다.',
    body:
      '겨울방학을 맞아 학생들이 안전하게 생활할 수 있도록 아래 내용을 안내합니다.\n\n· 외출 시 교통안전 수칙을 지키고, 늦은 시간 혼자 다니지 않습니다.\n· 난방기구 사용 시 화재 예방에 주의합니다.\n· 온라인 게임·메신저에서 개인정보를 알려 주지 않습니다.\n\n방학 중에도 학교 공지와 가정통신문을 확인해 주세요.',
    attachments: [{ id: 'att-nl-2-1', name: '방학_생활안전_안내.hwp', format: 'HWP', sizeLabel: '74 KB' }],
    targetGrade: null,
    date: '2026-12-02',
    sourceUrl: null,
  },
  {
    id: 'nl-3',
    title: '3학년 진로 진학 설명회 안내',
    summary: '12월 12일(금) 오후 6시, 본관 3층 시청각실에서 열립니다.',
    body:
      '3학년 학생과 학부모님을 모시고 진로 진학 설명회를 엽니다.\n\n· 일시: 2026년 12월 12일(금) 오후 6시\n· 장소: 본관 3층 시청각실\n· 내용: 고등학교 선택 기준, 진학 일정, 상담 신청 방법\n\n참석을 원하시는 학부모님은 12월 10일까지 담임 선생님께 알려 주세요.',
    attachments: [],
    targetGrade: 3,
    targetGrades: [3],
    requiresResponse: true,
    responseKind: '제출',
    responseDeadline: '2026-12-10',
    date: '2026-11-30',
    sourceUrl: null,
  },
  {
    id: 'nl-4',
    title: '스마트기기 부정행위 예방·금속탐지기 검사 동의 (1·2학년)',
    summary: '12월 11일까지 보호자 동의서를 담임 선생님께 제출해 주세요.',
    body:
      '학부모님께 알려 드립니다.\n\n학교에서는 시험 기간 스마트기기를 이용한 부정행위를 예방하기 위해 금속탐지기 검사를 실시할 수 있습니다. 검사는 교실 밖에서 소지품 확인 형태로 이루어지며, 학생의 개인정보는 수집하지 않습니다.\n\n1. 대상: 1·2학년 전 학생\n2. 회신 기한: 2026년 12월 11일(금)까지\n3. 제출: 첨부된 동의서에 보호자 서명 후 담임 선생님께 제출\n4. 동의하지 않는 경우: 검사 대상에서 제외되며 불이익은 없습니다.\n\n동의 여부를 꼭 표시해 주시기 바랍니다.',
    attachments: [
      { id: 'att-nl-4-1', name: '금속탐지기_검사_동의서.hwp', format: 'HWP', sizeLabel: '52 KB' },
    ],
    targetGrade: null,
    targetGrades: [1, 2],
    requiresResponse: true,
    responseKind: '동의',
    responseDeadline: '2026-12-11',
    date: '2026-12-04',
    isNew: true,
    sourceUrl: 'https://school.busanedu.net/psdonghae-m/na/ntt/selectNttList.do?bbsId=1031740&mi=671044',
  },
  {
    id: 'nl-5',
    title: '3학년 고입 기초자료·개인정보 수집 동의 (3학년)',
    summary: '12월 9일까지 개인정보 수집·이용 동의서를 제출해 주세요.',
    body:
      '3학년 학부모님께 알려 드립니다.\n\n고등학교 입학 전형에 필요한 기초자료(출결·성적·봉사활동)를 교육청에 제공하기 위해 개인정보 수집·이용 동의가 필요합니다.\n\n1. 수집 항목: 성명, 학년·반·번호, 출결, 교과 성적, 봉사활동 실적\n2. 이용 목적: 고입 전형 기초자료 제공\n3. 보유 기간: 전형 종료 후 파기\n4. 회신 기한: 2026년 12월 9일(수)까지\n5. 제출: 동의서에 보호자 서명 후 담임 선생님께 제출\n\n동의를 거부할 수 있으며, 거부 시 고입 전형 자료 제공이 제한될 수 있습니다.',
    attachments: [
      { id: 'att-nl-5-1', name: '고입_개인정보수집동의서.hwp', format: 'HWP', sizeLabel: '61 KB' },
    ],
    targetGrade: 3,
    targetGrades: [3],
    requiresResponse: true,
    responseKind: '동의',
    responseDeadline: '2026-12-09',
    date: '2026-12-04',
    isNew: true,
    sourceUrl: null,
  },
];

/** 우리 반: 수행평가·과제 */
export const assignments: Assignment[] = [
  {
    id: 'as-1',
    subject: '국어',
    title: '시 감상문 쓰기',
    due: '2026-12-08',
    kind: '수행평가',
    dday: 1,
    description: '수업 시간에 배운 시 2편 중 1편을 골라 200자 원고지 3매로 제출.',
  },
  {
    id: 'as-2',
    subject: '과학',
    title: '단원별 탐구 보고서',
    due: '2026-12-10',
    kind: '수행평가',
    dday: 3,
    description: '5~7단원 중 한 가지 주제를 정해 실험 과정과 결과를 정리.',
  },
  {
    id: 'as-3',
    subject: '영어',
    title: '본문 암기 말하기 평가',
    due: '2026-12-11',
    kind: '수행평가',
    dday: 4,
    description: 'Lesson 7 본문 2~3문단을 보고서 없이 말한다.',
  },
  {
    id: 'as-4',
    subject: '사회',
    title: '지역 문제 해결 제안서',
    due: '2026-12-16',
    kind: '과제',
    dday: 9,
  },
];

/** 우리 반: 기말고사 시험 범위 */
export const examScopes: ExamScope[] = [
  { id: 'ex-1', subject: '국어', range: '5~6단원 (교과서 154~201쪽)', note: '시 감상문 수행평가 반영' },
  { id: 'ex-2', subject: '수학', range: 'Ⅵ. 이차함수 ~ Ⅶ. 통계', note: '서술형 3문항 포함' },
  { id: 'ex-3', subject: '영어', range: 'Lesson 7 ~ 8', note: '본문 암기 말하기 평가 별도' },
  { id: 'ex-4', subject: '과학', range: '5단원 ~ 7단원 1차시', note: '탐구 보고서 수행평가 반영' },
  { id: 'ex-5', subject: '사회', range: '6~8단원' },
  { id: 'ex-6', subject: '역사', range: '5~6단원', note: '사료 해석 문항 출제' },
];

/** 우리 반: 제출 종이 체크리스트 */
export const checklistItems: ChecklistItem[] = [
  {
    id: 'ck-1',
    title: '국어 시 감상문 원고지',
    subject: '국어',
    due: '2026-12-08',
    note: '200자 원고지 3매, 이름·번호 기재',
  },
  {
    id: 'ck-2',
    title: '과학 탐구 보고서 출력본',
    subject: '과학',
    due: '2026-12-10',
    note: 'A4 2장 이내, 표지 포함',
  },
  {
    id: 'ck-3',
    title: '수학 오답노트',
    subject: '수학',
    due: '2026-12-09',
    note: '단원 평가 오답 5문항 이상',
  },
  {
    id: 'ck-4',
    title: '체육 기록 측정 동의서',
    subject: '체육',
    due: '2026-12-12',
    note: '보호자 서명 후 담임 선생님께 제출',
  },
];

/** 우리 반: 공지 Q&A (UGC — 신고·차단 대상) */
export const qaItems: QaItem[] = [
  {
    id: 'qa-1',
    authorLabel: '1반 학생',
    question: '기말고사 수학 범위에 이차함수 그래프 활용도 들어가나요?',
    createdAt: '2026-12-04 21:10',
    answer: {
      author: '담임 선생님',
      text: '네, 교과서 172~189쪽 전체가 범위입니다. 수행평가 대체 과제는 없습니다.',
      createdAt: '2026-12-05 08:20',
    },
  },
  {
    id: 'qa-2',
    authorLabel: '1반 학생',
    question: '결석한 날 제출한 종이는 어디에서 확인할 수 있나요?',
    createdAt: '2026-12-03 18:42',
    answer: {
      author: '담임 선생님',
      text: '이 앱의 우리 반 탭 → 제출 종이 체크리스트에서 확인할 수 있고, 확인이 안 되면 교무실로 와 주세요.',
      createdAt: '2026-12-04 07:55',
    },
  },
  {
    id: 'qa-3',
    authorLabel: '나',
    question: '12월 18일 과학 탐구 발표회는 몇 시에 끝나나요?',
    createdAt: '2026-12-06 09:15',
    isMine: true,
  },
];

/* ------------------------------------------------------------------ *
 * 반 톡 — 학급 단톡 샘플
 *
 * ⚠️ 이름·대화는 전부 가상입니다. 실제 학생을 알아볼 수 있는 정보는 넣지 않습니다.
 *    Phase 3에서 관리자 서버의 메시지 목록으로 교체하고, 신고·차단은 서버에 접수합니다.
 * ------------------------------------------------------------------ */

/** 반 톡 상단에 고정되는 우리 반 중요 공지 (한 줄, 탭하면 펼침) */
export const classChatNotice: ClassChatNotice = {
  id: 'cn-1',
  text: '12/10(수) 과학 탐구 보고서 제출 — A4 2장 이내, 표지 포함. 늦으면 감점이에요.',
  author: '담임 선생님',
  createdAt: '오늘 08:05',
};

/** 학급 단톡 참여 인원 (샘플 — 실제 학급 인원과 무관한 예시) */
export const classChatMemberCount = 28;

/** 학급 단톡 대화 (오래된 순) — 같은 발신자가 연속으로 보낸 경우가 그룹핑 확인용으로 들어 있다 */
export const chatMessages: ChatMessage[] = [
  {
    id: 'ch-1',
    authorId: 'u-teacher',
    authorName: '담임 선생님',
    role: 'teacher',
    text: '오늘 5교시는 과학 탐구 보고서 작성 시간입니다.',
    createdAt: '08:06',
    unread: 3,
    reactions: [{ emoji: '❤️', count: 3 }],
  },
  {
    id: 'ch-2',
    authorId: 'u-teacher',
    authorName: '담임 선생님',
    role: 'teacher',
    text: '준비물은 자와 색연필이에요. 표지는 학교 양식으로 받습니다.',
    createdAt: '08:06',
    unread: 3,
  },
  {
    id: 'ch-3',
    authorId: 'u-leader',
    authorName: '반장',
    role: 'leader',
    text: '네! 준비물 확인할게요.',
    createdAt: '08:09',
    unread: 2,
  },
  {
    id: 'ch-4',
    authorId: 'u-seoyeon',
    authorName: '서연',
    role: 'student',
    text: '@담임 선생님 표지는 학교 양식인가요?',
    createdAt: '08:12',
    unread: 2,
    mentions: ['담임 선생님'],
  },
  {
    id: 'ch-5',
    authorId: 'u-teacher',
    authorName: '담임 선생님',
    role: 'teacher',
    text: '네, 학교 양식으로 써 주세요.',
    createdAt: '08:14',
    unread: 2,
  },
  {
    id: 'ch-6',
    authorId: 'u-teacher',
    authorName: '담임 선생님',
    role: 'teacher',
    text: 'A4 2장 이내입니다.',
    createdAt: '08:14',
    unread: 2,
  },
  {
    id: 'ch-7',
    authorId: 'u-me',
    authorName: '나',
    role: 'student',
    text: '오늘 안으로 올릴게요.',
    createdAt: '08:18',
    isMine: true,
    unread: 3,
  },
  {
    id: 'ch-8',
    authorId: 'u-minjun',
    authorName: '민준',
    role: 'student',
    text: '수학 보충은 교실에서 하나요?',
    createdAt: '08:21',
    unread: 1,
  },
  {
    id: 'ch-9',
    authorId: 'u-leader',
    authorName: '반장',
    role: 'leader',
    text: '오후 자율학습은 6교시 뒤에 시작해요.',
    createdAt: '13:19',
    unread: 2,
    reactions: [{ emoji: '❤️', count: 1 }],
  },
  {
    id: 'ch-10',
    authorId: 'u-minjun',
    authorName: '민준',
    role: 'student',
    text: '확인했습니다!',
    createdAt: '13:19',
    unread: 1,
  },
];

/* ------------------------------------------------------------------ *
 * 시간표 — 동해중학교 2학년 1반 (2학기)
 *
 * ⚠️ 과목·선생님·교실은 전부 가상입니다.
 *    Phase 3에서 NEIS `misTimetable` 어댑터가 `sampleTimetable.slots`와 같은 모양으로
 *    실제 시간표를 채우고, 관리자 변경은 `sampleTimetableOverrides` 자리를 대신한다.
 *
 * 임시시간표 샘플 날짜는 "이번 주"로 계산합니다.
 * 앱을 언제 열어도 오늘·주간 화면에 변경 배지가 보이도록 하기 위해서입니다.
 * ------------------------------------------------------------------ */

/** 교시 시각 — `bellSchedule.ts`의 동해중 일과표를 그대로 쓴다 (5~7교시 10분 오차 수정) */
export { PERIOD_TIMES };

export const SUBJECT_TEACHER: Record<string, string> = {
  국어: '김하늘',
  수학: '이준호',
  영어: '박서연',
  과학: '정민수',
  사회: '최유진',
  역사: '한지우',
  도덕: '서예린',
  '기술·가정': '오세훈',
  체육: '강태호',
  음악: '윤지아',
  미술: '임채원',
  정보: '문도현',
  자율: '담임 선생님',
  동아리: '담임 선생님',
};

export const SUBJECT_ROOM: Record<string, string> = {
  과학: '과학실 1',
  정보: '컴퓨터실',
  체육: '체육관',
  음악: '음악실',
  미술: '미술실',
  '기술·가정': '기술실',
};

/** 월~금 1~7교시 (요일별) */
export const WEEK_PLAN: Record<Weekday, string[]> = {
  mon: ['국어', '수학', '영어', '과학', '사회', '체육', '음악'],
  tue: ['수학', '과학', '국어', '기술·가정', '영어', '역사', '자율'],
  wed: ['영어', '사회', '수학', '과학', '국어', '자율', '정보'],
  thu: ['과학', '국어', '역사', '수학', '영어', '음악', '기술·가정'],
  fri: ['수학', '영어', '사회', '과학', '국어', '미술', '동아리'],
};

function buildWeeklySlots(): TimetableSlot[] {
  return WEEKDAYS.flatMap((day) =>
    WEEK_PLAN[day].map((subject, index) => {
      const period = index + 1;
      return {
        id: `tt-${day}-${period}`,
        day,
        period,
        subject,
        teacher: SUBJECT_TEACHER[subject],
        room: SUBJECT_ROOM[subject] ?? '2-1 교실',
        source: 'neis' as const,
      };
    }),
  );
}

export const sampleTimetable: ClassTimetable = {
  schoolName: schoolProfile.name,
  classLabel: schoolProfile.classLabel,
  semesterLabel: '2026학년도 2학기',
  periods: PERIOD_TIMES,
  slots: buildWeeklySlots(),
};

/**
 * 날짜별 교시 수 (동해중 2026학년도 학사일정 표)
 *
 * 학사일정 표는 `날짜(요일 1/2/3학년 교시)` 형식이다. 표의 **요일 표기는 믿지 않는다**
 * (12/30을 '금', 11/24를 '금'으로 적은 오류가 있다) — 요일은 앱이 `date`에서 계산한다.
 *
 *  - 12/9~11  기말고사 4교시 (전 학년 12:30 하교)
 *  - 12/23     4/5/5  — 2학년 5교시
 *  - 12/29     동해학예제 3교시
 *  - 1/6       졸업식·종업식 (수업 없음)
 *
 * 12/14(6/2/6)·12/15(3/7/7)·12/24(6/6/6)처럼 표 값이 이례적인 날은 `verified: false`로 두어
 * 화면에서 "학사일정 표 기준 · 선생님 확인 전"으로 보이게 한다. 12/21의 `0/0/0`은 행사 표기가
 * 없어 근거가 약하므로 넣지 않았다.
 *
 * Phase 3에서 교사가 `/admin`에서 고치는 `day_period_overrides` 테이블로 그대로 옮긴다.
 */
export const sampleDayPeriodOverrides: DayPeriodOverride[] = [
  { id: 'dp-1209', date: '2026-12-09', grade: null, lastPeriod: 4, reason: '기말고사 4시간', verified: true, source: 'academic' },
  { id: 'dp-1210', date: '2026-12-10', grade: null, lastPeriod: 4, reason: '기말고사 4시간', verified: true, source: 'academic' },
  { id: 'dp-1211', date: '2026-12-11', grade: null, lastPeriod: 4, reason: '기말고사 4시간', verified: true, source: 'academic' },
  { id: 'dp-1214', date: '2026-12-14', grade: 2, lastPeriod: 2, reason: '학사일정 표 기준', verified: false, source: 'academic' },
  { id: 'dp-1215', date: '2026-12-15', grade: 2, lastPeriod: 7, reason: '학사일정 표 기준', verified: false, source: 'academic' },
  { id: 'dp-1216', date: '2026-12-16', grade: 2, lastPeriod: 6, reason: '학사일정 표 기준', verified: false, source: 'academic' },
  { id: 'dp-1217', date: '2026-12-17', grade: null, lastPeriod: 3, reason: '일반동아리', verified: true, source: 'academic' },
  { id: 'dp-1223', date: '2026-12-23', grade: 2, lastPeriod: 5, reason: '학사일정 표 기준', verified: false, source: 'academic' },
  { id: 'dp-1224', date: '2026-12-24', grade: 2, lastPeriod: 6, reason: '학사일정 표 기준', verified: false, source: 'academic' },
  { id: 'dp-1229', date: '2026-12-29', grade: null, lastPeriod: 3, reason: '동해학예제', verified: true, source: 'academic' },
  { id: 'dp-1231', date: '2026-12-31', grade: null, lastPeriod: 4, reason: '학사일정 표 기준', verified: false, source: 'academic' },
  { id: 'dp-0106', date: '2027-01-06', grade: null, lastPeriod: 0, reason: '졸업식·종업식', verified: true, source: 'academic' },
];

/** 화면에 보이는 주(주말에는 다음 주)의 월요일 기준 n번째 날짜 (월=0) */
function thisWeekDate(dayIndex: number): string {
  return toISODate(addDays(schoolWeekStart(new Date()), dayIndex));
}

/**
 * 이번 주 임시시간표 샘플 (관리자 등록 예시)
 *  - 화 2교시 과학 결강   : 선생님 출장
 *  - 수 6교시 자율 → 수학 보강
 *  - 목 5교시 영어 특별실 : 원어민 수업, 영어실 2
 *  - 금 7교시 동아리 단축 : 학급 행사 준비로 30분 수업
 */
export const sampleTimetableOverrides: TimetableOverride[] = [
  {
    id: 'ov-sample-1',
    date: thisWeekDate(1),
    day: 'tue',
    period: 2,
    kind: '결강',
    originalSubject: '과학',
    reason: '담당 선생님 출장',
    source: 'admin',
    createdAt: '2026-12-06T08:10:00+09:00',
  },
  {
    id: 'ov-sample-2',
    date: thisWeekDate(2),
    day: 'wed',
    period: 6,
    kind: '보강',
    originalSubject: '자율',
    subject: '수학',
    teacher: '이준호',
    room: '2-1 교실',
    reason: '기말고사 대비 보강',
    source: 'admin',
    createdAt: '2026-12-06T08:20:00+09:00',
  },
  {
    id: 'ov-sample-3',
    date: thisWeekDate(3),
    day: 'thu',
    period: 5,
    kind: '특별실',
    originalSubject: '영어',
    subject: '영어',
    teacher: '박서연',
    room: '영어실 2',
    reason: '원어민 회화 수업',
    source: 'admin',
    createdAt: '2026-12-06T08:30:00+09:00',
  },
  {
    id: 'ov-sample-4',
    date: thisWeekDate(4),
    day: 'fri',
    period: 7,
    kind: '단축',
    originalSubject: '동아리',
    subject: '동아리',
    teacher: '담임 선생님',
    room: '2-1 교실',
    start: '15:20',
    end: '15:50',
    reason: '학급 행사 준비로 30분 수업',
    source: 'admin',
    createdAt: '2026-12-06T08:40:00+09:00',
  },
];
