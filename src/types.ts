/**
 * ClassBoard 공용 타입
 * 화면과 샘플 데이터가 같은 모양을 쓰도록 여기서만 정의합니다.
 * Phase 3에서 NEIS API·관리자 서버 응답을 붙일 때도 이 타입을 어댑터에서 채웁니다.
 */

export type TabKey = 'school' | 'class' | 'admin';

export type NoticeCategory = '학사' | '행사' | '안전' | '일반';

export interface SchoolNotice {
  id: string;
  title: string;
  summary: string;
  category: NoticeCategory;
  date: string;
  isNew?: boolean;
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
  dishes: string[];
  /** 알레르기 유발 식품 번호 (NEIS 표기) */
  allergens: string[];
  /** 원산지·영양 정보 등 보조 문구 */
  note?: string;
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
  /** 내가 쓴 질문이면 true — 수정·삭제 버튼을 노출 */
  isMine?: boolean;
}
