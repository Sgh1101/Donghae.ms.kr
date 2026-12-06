import React, { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import LiquidGlassTabBar from './LiquidGlassTabBar';
import AdminScreen from '../screens/AdminScreen';
import ChatScreen from '../screens/ChatScreen';
import ClassScreen from '../screens/ClassScreen';
import SchoolScreen from '../screens/SchoolScreen';
import TimetableScreen from '../screens/TimetableScreen';
import { useColors } from '../theme';

const Tab = createBottomTabNavigator();

/**
 * 하단 탭바는 커스텀 플로팅 Liquid Glass 컴포넌트를 쓴다 (LiquidGlassTabBar).
 * 탭바가 화면 위에 떠 있으므로 기본 tabBarStyle(높이·구분선·흰 바탕)은 두지 않는다.
 */
export default function RootTabs() {
  const c = useColors();
  const scheme = useColorScheme();
  const navigationTheme = useMemo(
    () => ({
      ...DefaultTheme,
      dark: scheme === 'dark',
      colors: {
        ...DefaultTheme.colors,
        // 화면이 직접 그라데이션을 그리므로 그 첫 색을 바탕으로 둔다 (전환 중 번쩍임 방지)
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
    <NavigationContainer theme={navigationTheme}>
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
    </NavigationContainer>
  );
}
