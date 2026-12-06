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
};

export type SchoolNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, 'School'>,
  NativeStackNavigationProp<RootStackParamList>
>;

export type ClassNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, 'Class'>,
  NativeStackNavigationProp<RootStackParamList>
>;
