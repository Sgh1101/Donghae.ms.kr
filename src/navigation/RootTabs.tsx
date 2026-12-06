import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import LiquidGlassTabBar from './LiquidGlassTabBar';
import AdminScreen from '../screens/AdminScreen';
import ChatScreen from '../screens/ChatScreen';
import ClassScreen from '../screens/ClassScreen';
import ExamsScreen from '../screens/ExamsScreen';
import MealsScreen from '../screens/MealsScreen';
import NewslettersScreen from '../screens/NewslettersScreen';
import ParentHomeScreen from '../screens/ParentHomeScreen';
import SchoolScreen from '../screens/SchoolScreen';
import TimetableScreen from '../screens/TimetableScreen';
import { useViewMode } from '../data/useViewMode';
import type { TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();

/**
 * 플로팅 Liquid Glass 탭바를 사용한다.
 * NavigationContainer는 RootNavigator 한 곳에서만 소유한다.
 *
 * 보기 모드(`useViewMode`)에 따라 탭 구성이 바뀐다.
 *  - 학생: 우리 학교 · 시간표 · 우리 반 · 반 톡 · 설정
 *  - 학부모: 학교 공지 · 가정통신문 · 급식 · 시험 D-day · 설정
 *    → 학급 단톡(반 톡)과 반 단위 화면은 숨긴다.
 * React Navigation은 이렇게 화면 목록을 조건부로 그리는 방식을 지원한다.
 * 모드가 바뀌면 사라진 탭에서 첫 탭으로 자동 이동한다.
 */
export default function RootTabs() {
  const { isParent } = useViewMode();

  return (
    <Tab.Navigator
      tabBar={(props) => <LiquidGlassTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: 'transparent' },
      }}
    >
      {isParent ? (
        <>
          <Tab.Screen name="School" component={ParentHomeScreen} options={{ title: '학교 공지' }} />
          <Tab.Screen name="ParentLetters" component={NewslettersScreen} options={{ title: '가정통신문' }} />
          <Tab.Screen name="ParentMeals" component={MealsScreen} options={{ title: '급식' }} />
          <Tab.Screen name="ParentExams" component={ExamsScreen} options={{ title: '시험 D-day' }} />
          <Tab.Screen name="Admin" component={AdminScreen} options={{ title: '설정' }} />
        </>
      ) : (
        <>
          <Tab.Screen name="School" component={SchoolScreen} options={{ title: '우리 학교' }} />
          <Tab.Screen name="Timetable" component={TimetableScreen} options={{ title: '시간표' }} />
          <Tab.Screen name="Class" component={ClassScreen} options={{ title: '우리 반' }} />
          <Tab.Screen name="Chat" component={ChatScreen} options={{ title: '반 톡' }} />
          <Tab.Screen name="Admin" component={AdminScreen} options={{ title: '설정' }} />
        </>
      )}
    </Tab.Navigator>
  );
}
