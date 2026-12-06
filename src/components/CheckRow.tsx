import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { spacing, typography, useColors } from '../theme';

interface CheckRowProps {
  title: string;
  subtitle?: string;
  checked: boolean;
  onToggle: () => void;
  isLast?: boolean;
  inset?: number;
}

/**
 * 제출물 체크리스트 한 줄
 *  - 행 전체가 터치 영역(세로 46 이상) → 체크박스만 24pt여도 규칙에 맞다
 *  - accessibilityRole="checkbox" + state 유지
 *  - 완료 표시는 색이 아니라 체크 아이콘 + 취소선으로도 구분된다 (색 단독 금지)
 */
export default function CheckRow({
  title,
  subtitle,
  checked,
  onToggle,
  isLast = false,
  inset = spacing.md,
}: CheckRowProps) {
  const c = useColors();

  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={title}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.cardPressed }]}
    >
      <View
        style={[
          styles.box,
          { borderColor: checked ? c.blue : c.hairline, backgroundColor: checked ? c.blue : 'transparent' },
        ]}
      >
        {checked ? <Ionicons name="checkmark" size={15} color={c.white} /> : null}
      </View>
      <View style={styles.textBlock}>
        <Text style={[styles.title, { color: checked ? c.secondaryText : c.text }, checked && styles.titleChecked]}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: c.secondaryText }]}>{subtitle}</Text>
        ) : null}
      </View>
      {!isLast ? (
        <View
          pointerEvents="none"
          style={[styles.separator, { left: inset, backgroundColor: c.separator }]}
        />
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    minHeight: 46,
    paddingVertical: 11,
    gap: 12,
  },
  separator: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  textBlock: {
    flex: 1,
  },
  title: {
    ...typography.body,
  },
  titleChecked: {
    textDecorationLine: 'line-through',
  },
  subtitle: {
    ...typography.footnote,
    marginTop: 2,
  },
});
