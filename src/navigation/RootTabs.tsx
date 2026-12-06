import React from 'react';
import { Platform } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';

import AdminScreen from '../screens/AdminScreen';
import ClassScreen from '../screens/ClassScreen';
import SchoolScreen from '../screens/SchoolScreen';
import { palette } from '../theme';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

const Tab = createBottomTabNavigator();

const TAB_ICONS: Record<string, { active: IoniconsName; inactive: IoniconsName }> = {
  School: { active: 'school', inactive: 'school-outline' },
  Class: { active: 'people', inactive: 'people-outline' },
  Admin: { active: 'settings', inactive: 'settings-outline' },
};

const navigationTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: palette.background,
    card: palette.card,
    text: palette.text,
    primary: palette.blue,
    border: palette.separator,
  },
};

export default function RootTabs() {
  return (
    <NavigationContainer theme={navigationTheme}>
      <Tab.Navigator
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: palette.blue,
          tabBarInactiveTintColor: palette.tertiaryText,
          tabBarStyle: {
            backgroundColor: palette.card,
            borderTopColor: palette.separator,
            borderTopWidth: 0.5,
            height: Platform.OS === 'ios' ? 88 : 62,
            paddingTop: 6,
            paddingBottom: Platform.OS === 'ios' ? 28 : 8,
          },
          tabBarLabelStyle: {
            fontSize: 11,
            fontWeight: '600',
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
        <Tab.Screen name="Class" component={ClassScreen} options={{ title: '우리 반' }} />
        <Tab.Screen name="Admin" component={AdminScreen} options={{ title: '관리자·설정' }} />
      </Tab.Navigator>
    </NavigationContainer>
  );
}
