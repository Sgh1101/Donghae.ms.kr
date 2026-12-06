import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import LiquidGlassTabBar from './LiquidGlassTabBar';
import AdminScreen from '../screens/AdminScreen';
import ChatScreen from '../screens/ChatScreen';
import ClassScreen from '../screens/ClassScreen';
import SchoolScreen from '../screens/SchoolScreen';
import TimetableScreen from '../screens/TimetableScreen';
import { useColors } from '../theme';
import type { TabParamList } from './types';

const Tab = createBottomTabNavigator<TabParamList>();

/**
 * 플로팅 Liquid Glass 탭바를 사용한다.
 * NavigationContainer는 RootNavigator 한 곳에서만 소유한다.
 */
export default function RootTabs() {
  const c = useColors();

  return (
    <Tab.Navigator
      tabBar={(props) => <LiquidGlassTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: c.blue,
        tabBarInactiveTintColor: c.secondaryText,
        sceneStyle: { backgroundColor: 'transparent' },
      }}
    >
      <Tab.Screen name="School" component={SchoolScreen} options={{ title: '우리 학교' }} />
      <Tab.Screen name="Timetable" component={TimetableScreen} options={{ title: '시간표' }} />
      <Tab.Screen name="Class" component={ClassScreen} options={{ title: '우리 반' }} />
      <Tab.Screen name="Chat" component={ChatScreen} options={{ title: '반 톡' }} />
      <Tab.Screen name="Admin" component={AdminScreen} options={{ title: '설정' }} />
    </Tab.Navigator>
  );
}
