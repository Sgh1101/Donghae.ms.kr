import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { QaProvider } from './src/data/QaContext';
import RootNavigator from './src/navigation/RootNavigator';
import { TimetableProvider } from './src/state/TimetableProvider';

/**
 * 동해온 (Donghae On) — 학교·시간표·반 통합 공지 앱
 * 화면 구성: 우리 학교 / 시간표 / 우리 반 / 반 톡 / 설정
 * 색은 기기 라이트·다크 설정을 따른다 (app.json userInterfaceStyle: automatic).
 */
export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <TimetableProvider>
        <QaProvider>
          <RootNavigator />
        </QaProvider>
      </TimetableProvider>
    </SafeAreaProvider>
  );
}
