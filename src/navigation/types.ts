import type { CompositeNavigationProp, NavigatorScreenParams } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

export type TabParamList = {
  School: undefined;
  Timetable: undefined;
  Class: undefined;
  Chat: undefined;
  Admin: undefined;
  /** 학부모 화면 — 가정통신문 목록 */
  ParentLetters: undefined;
  /** 학부모 화면 — 급식 */
  ParentMeals: undefined;
  /** 학부모 화면 — 시험 D-day */
  ParentExams: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<TabParamList> | undefined;
  NoticeDetail: { noticeId: string };
  QuestionForm: { questionId?: string };
  /** 공지사항 목록 — 웹 경로 `/notices` */
  Notices: undefined;
  /** 가정통신문 목록 — 웹 경로 `/newsletters` */
  Newsletters: undefined;
  /** 가정통신문 상세 — 웹 경로 `/newsletters/:newsletterId` */
  NewsletterDetail: { newsletterId: string };
  /** 서식·출결 도우미 — 웹 경로 `/forms` */
  Forms: undefined;
  /** 급식 주간·월간 + 알레르기 — 웹 경로 `/meals` */
  Meals: undefined;
  /** 방학 과제·생활 체크리스트 + 개학 D-day — 웹 경로 `/vacation` */
  Vacation: undefined;
  /** 학교 생활 안내 (부서 연락처·교내 공간·상벌점) — 웹 경로 `/guide` */
  Guide: undefined;
  /** 시험 D-day · 시험 범위 · 수행평가 마감 — 웹 경로 `/exams` */
  Exams: undefined;
  /** 개인정보처리방침 · 계정 탈퇴 · 14세 미만 동의 — 웹 경로 `/privacy` */
  Privacy: undefined;
  /** 선생님 모바일 화면 — 웹 경로 `/teacher` */
  Teacher: undefined;
  /** 선생님 PC 대시보드 — 웹 경로 `/admin` (1280px 이상 2단) */
  AdminDashboard: undefined;
  /** 교무실 PC·모니터 보드 — 웹 경로 `/board/teachers` (1440×900 기준) */
  BoardTeachers: undefined;
  /** 학교 현관·복도 TV 보드 — 웹 경로 `/board/classes` (1440×900 기준) */
  BoardClasses: undefined;
};

export type SchoolNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, 'School'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export type ClassNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, 'Class'>,
  NativeStackNavigationProp<RootStackParamList>
>;
