import React, { useMemo } from 'react';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useColorScheme } from 'react-native';

import NoticeDetailScreen from '../screens/NoticeDetailScreen';
import QuestionFormScreen from '../screens/QuestionFormScreen';
import { useColors } from '../theme';
import RootTabs from './RootTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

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
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator
        screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
      >
        <Stack.Screen name="MainTabs" component={RootTabs} />
        <Stack.Screen name="NoticeDetail" component={NoticeDetailScreen} />
        <Stack.Screen name="QuestionForm" component={QuestionFormScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
