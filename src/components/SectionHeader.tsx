import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { spacing, touch, typography, useColors } from '../theme';

interface SectionHeaderProps {
  title: string;
  caption?: string;
  actionLabel?: string;
  onPressAction?: () => void;
}

/**
 * 카드 묶음 위의 섹션 제목 + 선택적 액션
 *  - 카드와 같은 16pt 여백선에 맞춘다 (HIG Layout: 정렬로 그룹을 보여 준다)
 *  - 액션은 최소 44×44pt 터치 영역 (HIG Accessibility / Buttons)
 */
export default function SectionHeader({
  title,
  caption,
  actionLabel,
  onPressAction,
}: SectionHeaderProps) {
  const c = useColors();

  return (
    <View style={styles.row}>
      <View style={styles.textBlock}>
        <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">
          {title}
        </Text>
        {caption ? <Text style={[styles.caption, { color: c.secondaryText }]}>{caption}</Text> : null}
      </View>
      {actionLabel ? (
        <Pressable
          onPress={onPressAction}
          accessibilityRole="button"
          accessibilityLabel={`${title} ${actionLabel}`}
          hitSlop={touch.hitSlop}
          style={styles.action}
        >
          {({ pressed }) => (
            <Text style={[styles.actionText, { color: c.blue }, pressed && styles.pressedText]}>
              {actionLabel}
            </Text>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  textBlock: {
    flex: 1,
    paddingRight: spacing.sm,
  },
  title: {
    ...typography.title3,
    fontWeight: '700',
  },
  caption: {
    ...typography.footnote,
    marginTop: 2,
  },
  action: {
    minHeight: touch.min,
    minWidth: touch.min,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  actionText: {
    ...typography.subhead,
    fontWeight: '600',
  },
  pressedText: {
    opacity: 0.4,
  },
});
