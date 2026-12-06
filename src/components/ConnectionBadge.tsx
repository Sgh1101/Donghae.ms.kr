import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ROLE_LABEL, useAuth } from '../state/AuthProvider';
import { radius, spacing, typography, useColors, type Palette } from '../theme';

/**
 * 지금 화면이 **실서버 데이터**인지 **미리보기(샘플)**인지 한 줄로 밝힌다.
 * 미리보기와 실데이터가 섞여 보이지 않게 모든 주요 화면 위에 붙인다.
 */
export default function ConnectionBadge({ compact = false }: { compact?: boolean }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();

  let icon: React.ComponentProps<typeof Ionicons>['name'] = 'cloud-offline-outline';
  let tone = 'preview';
  let text = '미리보기 · Supabase 환경변수가 없어 샘플 데이터로 보여요.';

  if (auth.configured && !auth.ready) {
    icon = 'sync-outline';
    text = '서버 연결 확인 중…';
  } else if (auth.configured && !auth.session) {
    icon = 'cloud-done-outline';
    text = '서버 연결됨 · 로그인하면 실제 학교 데이터가 보여요. (지금은 미리보기)';
  } else if (auth.session && auth.profile && auth.status === 'pending') {
    icon = 'hourglass-outline';
    tone = 'pending';
    text = `승인 대기 · ${auth.displayName ?? '학생'} (${auth.role ? ROLE_LABEL[auth.role] : '학생'}) — 담임 선생님 승인 후 우리 반 데이터가 열려요.`;
  } else if (auth.session && auth.profile && auth.status === 'rejected') {
    icon = 'close-circle-outline';
    tone = 'pending';
    text = '가입이 거절됐어요. 담임 선생님께 학번·이름을 확인해 주세요.';
  } else if (auth.serverMode) {
    icon = 'cloud-done-outline';
    tone = 'server';
    text = `실서버 연결 · ${auth.displayName ?? '사용자'} (${auth.role ? ROLE_LABEL[auth.role] : '사용자'})${auth.classLabel ? ` · ${auth.classLabel}` : ''}${auth.canManageTimetable ? ' · 시간표 관리자' : ''}`;
  }

  return (
    <View
      style={[s.wrap, tone === 'server' && s.wrapServer, tone === 'pending' && s.wrapPending, compact && s.wrapCompact]}
      accessibilityRole="summary"
      accessibilityLabel={text}
    >
      <Ionicons
        name={(auth.configured && auth.ready ? icon : 'cloud-offline-outline') as React.ComponentProps<typeof Ionicons>['name']}
        size={15}
        color={tone === 'server' ? c.greenOnSoft : tone === 'pending' ? c.orangeOnSoft : c.blueOnSoft}
      />
      <Text
        style={[s.text, tone === 'server' && s.textServer, tone === 'pending' && s.textPending]}
        numberOfLines={2}
      >
        {text}
      </Text>
    </View>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    wrap: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.s12,
      paddingVertical: spacing.xs,
      borderRadius: radius.md,
      backgroundColor: c.blueSoft,
      marginTop: spacing.xs,
    },
    wrapCompact: { paddingVertical: 4 },
    wrapServer: { backgroundColor: c.greenSoft },
    wrapPending: { backgroundColor: c.orangeSoft },
    text: { ...typography.caption, color: c.blueOnSoft, flex: 1, lineHeight: 17 },
    textServer: { color: c.greenOnSoft },
    textPending: { color: c.orangeOnSoft },
  });
}
