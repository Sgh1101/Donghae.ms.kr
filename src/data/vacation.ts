/**
 * 겨울방학 계획 — 방학 과제·생활 안내·개학일
 *
 * 출처: 동해중학교 학사일정(2026학년도 2학기) — 1/6(수) 졸업식·종업식, 겨울방학, 3/2(화) 2027학년도 시업식.
 *       방학 과제는 학교 홈페이지 `방학` 공지(작년 겨울방학 과제 조회 401회)의 구성을 참고한 **화면 확인용 예시**다.
 *       학급·학년마다 실제 과제와 제출일이 다르므로, 화면에서 "선생님 공지를 기준으로 확인" 안내를 함께 보여 준다.
 */

export type VacationTaskKind = '과제' | '생활';

export interface VacationTask {
  id: string;
  kind: VacationTaskKind;
  /** 과목 또는 생활 영역 (예: 국어, 안전) */
  subject: string;
  title: string;
  /** 제출·확인 기한 YYYY-MM-DD (생활 항목은 방학 중 계속) */
  due?: string;
  note?: string;
}

export interface VacationPlan {
  title: string;
  /** 방학식(종업식) — 방학 시작 전 마지막 수업일 */
  closingDay: string;
  start: string;
  end: string;
  /** 2027학년도 시업식(개학) */
  openingDay: string;
  /** 학사일정에서 옮긴 값인지 (false면 선생님 확인 전) */
  verified: boolean;
  note: string;
}

export const winterVacation: VacationPlan = {
  title: '2026학년도 겨울방학',
  closingDay: '2027-01-06',
  start: '2027-01-07',
  end: '2027-02-28',
  openingDay: '2027-03-02',
  verified: true,
  note: '학사일정 기준 · 졸업식·종업식 1월 6일, 2027학년도 시업식 3월 2일',
};

/** 방학 과제 — 제출일이 빠른 순 */
export const vacationTasks: VacationTask[] = [
  {
    id: 'vac-1',
    kind: '과제',
    subject: '미술',
    title: '겨울 풍경 스케치 3점',
    due: '2027-02-05',
    note: '8절 도화지, 연필·색연필 자유',
  },
  {
    id: 'vac-2',
    kind: '과제',
    subject: '과학',
    title: '겨울 탐구 보고서 (주제 자유)',
    due: '2027-02-10',
    note: 'A4 2장 이내, 사진 첨부 가능',
  },
  {
    id: 'vac-3',
    kind: '과제',
    subject: '사회',
    title: '지역 사회 문제 조사 보고서',
    due: '2027-02-12',
    note: '온천천 일대 교통·환경 문제 중 1가지',
  },
  {
    id: 'vac-4',
    kind: '과제',
    subject: '수학',
    title: '2학기 오답노트 정리',
    due: '2027-02-16',
    note: '기말고사 오답 포함 10문항 이상',
  },
  {
    id: 'vac-5',
    kind: '과제',
    subject: '국어',
    title: '한 학기 한 권 읽기 독서 감상문',
    due: '2027-02-19',
    note: 'A4 1장, 200자 원고지 3매도 가능',
  },
  {
    id: 'vac-6',
    kind: '과제',
    subject: '영어',
    title: '단어 500개 복습 + 본문 3편 암기',
    due: '2027-02-23',
    note: '개학 첫 주 말하기 평가 대비',
  },
  {
    id: 'vac-7',
    kind: '과제',
    subject: '체육',
    title: '건강 기록장 (주 3회 운동)',
    due: '2027-02-26',
    note: '운동 종류·시간 기록, 보호자 확인',
  },
  {
    id: 'vac-8',
    kind: '생활',
    subject: '생활',
    title: '일어나는 시간 지키기 (7:20)',
    note: '개학 뒤 생활 리듬을 위해 방학에도 유지',
  },
  {
    id: 'vac-9',
    kind: '생활',
    subject: '독서',
    title: '아침 독서 책.몰.이 20분',
    note: '아침자습 시간(08:30~08:50)에 이어서',
  },
  {
    id: 'vac-10',
    kind: '생활',
    subject: '미디어',
    title: '화면 시간 하루 2시간 이내',
    note: '게임·영상 시간을 정해 두고 지키기',
  },
  {
    id: 'vac-11',
    kind: '생활',
    subject: '안전',
    title: '외출·귀가 시간 보호자에게 알리기',
    note: '늦은 시간 혼자 다니지 않기',
  },
  {
    id: 'vac-12',
    kind: '생활',
    subject: '안전',
    title: '난방기구·전기 안전 확인',
    note: '외출 전 전원·문단속 확인',
  },
  {
    id: 'vac-13',
    kind: '생활',
    subject: '준비',
    title: '개학 전 가방·준비물 점검',
    note: '2월 마지막 주에 한 번에 확인',
  },
];

export function tasksOf(kind: VacationTaskKind): VacationTask[] {
  return vacationTasks.filter((task) => task.kind === kind);
}
