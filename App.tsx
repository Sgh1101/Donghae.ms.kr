import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { QaProvider } from './src/data/QaContext';
import RootNavigator from './src/navigation/RootNavigator';
import { AuthProvider } from './src/state/AuthProvider';
import { ContentProvider } from './src/state/ContentProvider';
import { TimetableProvider } from './src/state/TimetableProvider';

/**
 * 동해온 (Donghae On) — 학교·시간표·반 통합 공지 앱
 * 화면 구성: 우리 학교 / 시간표 / 우리 반 / 반 톡 / 설정
 * 색은 기기 라이트·다크 설정을 따른다 (app.json userInterfaceStyle: automatic).
 *
 * Supabase Auth 세션이 있으면 학교·반 데이터는 서버에서 읽는다.
 * (환경변수가 없으면 각 Provider가 미리보기 데이터로 대체한다.)
 */
export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="auto" />
      <AuthProvider>
        <ContentProvider>
          <TimetableProvider>
            <QaProvider>
              <RootNavigator />
            </QaProvider>
          </TimetableProvider>
        </ContentProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
