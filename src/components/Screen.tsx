import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import GradientBackdrop from './GradientBackdrop';
import { spacing, tabBarSpace, typography, useColors, type Palette } from '../theme';

interface ScreenProps {
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  refreshControl?: ScrollViewProps['refreshControl'];
}

/**
 * 큰 제목 + 스크롤 본문. 모든 탭 화면의 공통 껍데기.
 * 카드·섹션 제목이 같은 16pt 여백선에서 시작하도록 header의 추가 여백을 두지 않는다.
 *
 * 바탕은 앰비언트 그라데이션(GradientBackdrop)이고, 플로팅 탭바가 화면 위에 떠 있으므로
 * 본문 아래 여백에 탭바 높이 + 안전영역을 더한다 (마지막 카드가 유리 뒤로 숨지 않게).
 */
export default function Screen({ title, subtitle, right, children, refreshControl }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);

  return (
    <View style={styles.root}>
      <GradientBackdrop />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing.sm, paddingBottom: tabBarSpace(insets.bottom) + spacing.s24 },
        ]}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      >
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
        {children}
        <View style={styles.bottomSpacer} />
      </ScrollView>
    </View>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: c.backdrop[0],
    },
    content: {
      paddingHorizontal: spacing.gutter,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      marginBottom: spacing.s12,
    },
    headerText: {
      flex: 1,
    },
    title: {
      ...typography.largeTitle,
      color: c.text,
    },
    subtitle: {
      ...typography.subhead,
      color: c.secondaryText,
      marginTop: 4,
    },
    bottomSpacer: {
      height: spacing.xl,
    },
  });
}
