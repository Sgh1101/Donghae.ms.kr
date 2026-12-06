import type { CompositeNavigationProp, NavigatorScreenParams } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

export type TabParamList = {
  School: undefined;
  Timetable: undefined;
  Class: undefined;
  Chat: undefined;
  Admin: undefined;
};

export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<TabParamList> | undefined;
  NoticeDetail: { noticeId: string };
  QuestionForm: { questionId?: string };
  /** 선생님 모바일 화면 — 웹 경로 `/teacher` */
  Teacher: undefined;
  /** 선생님 PC 대시보드 — 웹 경로 `/admin` (1280px 이상 2단) */
  AdminDashboard: undefined;
};

export type SchoolNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, 'School'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export type ClassNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, 'Class'>,
  NativeStackNavigationProp<RootStackParamList>
>;
