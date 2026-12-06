import React, { useMemo } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AdminScreen from '../screens/AdminScreen';
import ChatScreen from '../screens/ChatScreen';
import ClassScreen from '../screens/ClassScreen';
import SchoolScreen from '../screens/SchoolScreen';
import TimetableScreen from '../screens/TimetableScreen';
import { typography, useColors } from '../theme';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

const Tab = createBottomTabNavigator();

const TAB_ICONS: Record<string, { active: IoniconsName; inactive: IoniconsName }> = {
  School: { active: 'school', inactive: 'school-outline' },
  Timetable: { active: 'calendar', inactive: 'calendar-outline' },
  Class: { active: 'people', inactive: 'people-outline' },
  Chat: { active: 'chatbubbles', inactive: 'chatbubbles-outline' },
  Admin: { active: 'settings', inactive: 'settings-outline' },
};

export default function RootTabs() {
  const insets = useSafeAreaInsets();
  const c = useColors();
  const scheme = useColorScheme();
  const navigationTheme = useMemo(
    () => ({
      ...DefaultTheme,
      dark: scheme === 'dark',
      colors: {
        ...DefaultTheme.colors,
        background: c.background,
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
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: c.blue,
          tabBarInactiveTintColor: c.tertiaryText,
          tabBarStyle: {
            backgroundColor: c.card,
            borderTopColor: c.separator,
            borderTopWidth: StyleSheet.hairlineWidth,
            // iOS 표준 탭바 49pt + 기기 하단 안전영역.
            // 높이를 직접 주면 React Navigation이 insets.bottom을 더하지 않으므로 직접 포함한다.
            // (targetSdk 36 = Android 15 edge-to-edge, 3버튼 내비게이션에서 라벨이 시스템 바에 가리는 문제)
            height: 49 + insets.bottom,
            paddingTop: 4,
            paddingBottom: insets.bottom,
          },
          tabBarLabelStyle: {
            ...typography.caption2,
            fontWeight: '500',
          },
          tabBarIcon: ({ color, size, focused }) => {
            const icons = TAB_ICONS[route.name] ?? TAB_ICONS.School;
            return (
              <Ionicons
                name={focused ? icons.active : icons.inactive}
                size={size}
                color={color}
              />
            );
          },
        })}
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
