import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import AdminSettingsHomeScreen from '../screens/AdminSettingsHomeScreen';
import PrivacyScreen from '../screens/PrivacyScreen';
import {
  StudentAccountScreen,
  StudentApprovalScreen,
  StudentLoginScreen,
  StudentSettingsScreen,
  StudentSignupScreen,
} from '../screens/StudentAccountScreens';
import type { AdminStackParamList } from './AdminStackTypes';

const Stack = createNativeStackNavigator<AdminStackParamList>();

/** 계정 화면은 설정 탭 안에 둔다. NavigationContainer는 RootTabs 한 곳에서만 사용한다. */
export default function AdminStackNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="AdminHome"
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: 'transparent' } }}
    >
      <Stack.Screen name="AdminHome" component={AdminSettingsHomeScreen} />
      <Stack.Screen name="StudentAccount" component={StudentAccountScreen} />
      <Stack.Screen name="StudentLogin" component={StudentLoginScreen} />
      <Stack.Screen name="StudentSignup" component={StudentSignupScreen} />
      <Stack.Screen name="StudentApproval" component={StudentApprovalScreen} />
      <Stack.Screen name="StudentSettings" component={StudentSettingsScreen} />
      <Stack.Screen name="Privacy" component={PrivacyScreen} />
    </Stack.Navigator>
  );
}
