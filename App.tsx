import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import RootTabs from './src/navigation/RootTabs';
import { TimetableProvider } from './src/state/TimetableProvider';

/**
 * 동해온 (Donghae On) — 학교·반 통합 공지 앱
 * 화면 구성: 우리 학교 / 시간표 / 우리 반 / 반 톡 / 설정 (하단 탭)
 * 색은 기기 라이트·다크 설정을 따른다 (app.json userInterfaceStyle: automatic).
 *
 * TimetableProvider가 시간표와 관리자 변경(임시시간표)을 함께 들고 있어서
 * 설정 탭에서 등록한 변경이 시간표 탭에 바로 반영된다.
 */
export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <TimetableProvider>
        <RootTabs />
      </TimetableProvider>
    </SafeAreaProvider>
  );
}
