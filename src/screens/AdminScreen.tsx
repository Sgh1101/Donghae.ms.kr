import React from 'react';

import AdminStackNavigator from '../navigation/AdminStackNavigator';

/** 설정 탭의 기존 진입점을 유지하면서 학생 계정 화면으로 이동하는 내부 스택을 제공한다. */
export default function AdminScreen() {
  return <AdminStackNavigator />;
}
