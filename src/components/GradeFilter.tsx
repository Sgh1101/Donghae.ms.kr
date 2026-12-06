import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';

import { radius, spacing, touch, typography, useColors } from '../theme';
import type { GradeFilterKey, GradeFilterOption } from '../utils/audience';

interface GradeFilterProps {
  options: GradeFilterOption[];
  value: GradeFilterKey;
  onChange: (value: GradeFilterKey) => void;
  /** 접근성 라벨 앞에 붙는 대상 이름 (예: '공지 학년 필터') */
  accessibilityPrefix?: string;
}

/**
 * 대상 학년 필터 칩 줄 (전체 / 1학년 / 2학년 / 3학년 / 해당 없음)
 *
 * - 가로 스크롤 — 390pt 화면에서 '해당 없음'까지 들어가지 않을 때 밀어서 고른다.
 * - 선택 상태는 색 + 굵기 + `accessibilityState.selected`로 함께 알린다 (색 단독 금지).
 * - 칩 높이는 44pt 터치 최소값을 지킨다.
 */
export default function GradeFilter({
  options,
  value,
  onChange,
  accessibilityPrefix = '대상 학년',
}: GradeFilterProps) {
  const c = useColors();

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      accessibilityRole="tablist"
      style={styles.scroll}
    >
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            accessibilityLabel={`${accessibilityPrefix} ${option.description}`}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: selected ? c.blueSolid : c.card,
                borderColor: selected ? c.blueSolid : c.separator,
              },
              pressed && styles.pressed,
            ]}
          >
            <Text style={[styles.label, { color: selected ? c.white : c.text }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    marginBottom: spacing.sm,
  },
  row: {
    gap: spacing.sm,
    paddingRight: spacing.md,
  },
  chip: {
    minHeight: touch.min,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
  },
  label: {
    ...typography.subhead,
    fontWeight: '600',
  },
  pressed: {
    opacity: 0.75,
  },
});
