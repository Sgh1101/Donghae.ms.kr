import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import RootTabs from './src/navigation/RootTabs';

/**
 * ClassBoard — 학교·반 통합 공지 앱
 * 화면 구성: 우리 학교 / 우리 반 / 설정 (하단 탭)
 * 색은 기기 라이트·다크 설정을 따른다 (app.json userInterfaceStyle: automatic).
 */
export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <RootTabs />
    </SafeAreaProvider>
  );
}
