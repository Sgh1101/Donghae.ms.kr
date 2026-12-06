import React, { useMemo } from 'react';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useColorScheme } from 'react-native';

import AdminDashboardScreen from '../screens/AdminDashboardScreen';
import BoardClassesScreen from '../screens/BoardClassesScreen';
import BoardTeachersScreen from '../screens/BoardTeachersScreen';
import ExamsScreen from '../screens/ExamsScreen';
import FormsScreen from '../screens/FormsScreen';
import GuideScreen from '../screens/GuideScreen';
import MealsScreen from '../screens/MealsScreen';
import NewsletterDetailScreen from '../screens/NewsletterDetailScreen';
import NewslettersScreen from '../screens/NewslettersScreen';
import NoticeDetailScreen from '../screens/NoticeDetailScreen';
import NoticesScreen from '../screens/NoticesScreen';
import PrivacyScreen from '../screens/PrivacyScreen';
import QuestionFormScreen from '../screens/QuestionFormScreen';
import TeacherMobileScreen from '../screens/TeacherMobileScreen';
import VacationScreen from '../screens/VacationScreen';
import { useColors } from '../theme';
import RootTabs from './RootTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * 웹 경로 → 화면 매핑
 *  - `/`                학생용 5탭 (MainTabs)
 *  - `/teacher`         선생님 모바일 화면 (390~430pt)
 *  - `/admin`           선생님 PC 대시보드 (1280px 이상 2단, 좁으면 1단)
 *  - `/board/teachers`  교무실 PC·모니터 보드 (교사별 오늘 시간표)
 *  - `/board/classes`   현관·복도 TV 보드 (학년·반별 오늘 시간표)
 *  - `/notice/:noticeId`, `/question`
 *  - `/newsletters`, `/newsletters/:id`, `/forms` (서식·출결 도우미), `/meals` (급식 주간·월간)
 *
 * `vercel.json`의 SPA rewrite가 어떤 경로든 `index.html`을 돌려주므로,
 * 처음 열린 URL을 이 설정이 화면으로 바꾼다. (웹에서는 prefixes를 쓰지 않는다)
 */
const linking = {
  prefixes: ['donghaeon://', 'https://donghaeon.vercel.app', 'https://teacher-donghaeon.vercel.app'],
  config: {
    screens: {
      MainTabs: '',
      Teacher: 'teacher',
      AdminDashboard: 'admin',
      BoardTeachers: 'board/teachers',
      BoardClasses: 'board/classes',
      NoticeDetail: 'notice/:noticeId',
      Notices: 'notices',
      QuestionForm: 'question',
      Newsletters: 'newsletters',
      NewsletterDetail: 'newsletters/:newsletterId',
      Forms: 'forms',
      Meals: 'meals',
      Vacation: 'vacation',
      Guide: 'guide',
      Exams: 'exams',
      Privacy: 'privacy',
    },
  },
};

export default function RootNavigator() {
  const c = useColors();
  const scheme = useColorScheme();
  const navigationTheme = useMemo(
    () => ({
      ...DefaultTheme,
      dark: scheme === 'dark',
      colors: {
        ...DefaultTheme.colors,
        background: c.backdrop[0],
        card: c.card,
        text: c.text,
        primary: c.blue,
        border: c.separator,
      },
    }),
    [c, scheme],
  );

  return (
    <NavigationContainer theme={navigationTheme} linking={linking}>
      <Stack.Navigator
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
      >
        <Stack.Screen name="MainTabs" component={RootTabs} />
        <Stack.Screen name="Teacher" component={TeacherMobileScreen} />
        <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} />
        <Stack.Screen name="BoardTeachers" component={BoardTeachersScreen} />
        <Stack.Screen name="BoardClasses" component={BoardClassesScreen} />
        <Stack.Screen name="NoticeDetail" component={NoticeDetailScreen} />
        <Stack.Screen name="Notices" component={NoticesScreen} />
        <Stack.Screen name="Newsletters" component={NewslettersScreen} />
        <Stack.Screen name="NewsletterDetail" component={NewsletterDetailScreen} />
        <Stack.Screen name="Forms" component={FormsScreen} />
        <Stack.Screen name="Meals" component={MealsScreen} />
        <Stack.Screen name="Vacation" component={VacationScreen} />
        <Stack.Screen name="Guide" component={GuideScreen} />
        <Stack.Screen name="Exams" component={ExamsScreen} />
        <Stack.Screen name="Privacy" component={PrivacyScreen} />
        <Stack.Screen name="QuestionForm" component={QuestionFormScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
