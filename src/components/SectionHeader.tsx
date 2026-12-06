import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { palette, spacing, typography } from '../theme';

interface SectionHeaderProps {
  title: string;
  caption?: string;
  actionLabel?: string;
  onPressAction?: () => void;
}

/** 카드 묶음 위의 섹션 제목 + 선택적 '모두 보기' 액션 */
export default function SectionHeader({
  title,
  caption,
  actionLabel,
  onPressAction,
}: SectionHeaderProps) {
  return (
    <View style={styles.row}>
      <View style={styles.textBlock}>
        <Text style={styles.title}>{title}</Text>
        {caption ? <Text style={styles.caption}>{caption}</Text> : null}
      </View>
      {actionLabel ? (
        <Pressable
          onPress={onPressAction}
          accessibilityRole="button"
          accessibilityLabel={`${title} ${actionLabel}`}
          hitSlop={8}
        >
          <Text style={styles.action}>{actionLabel}</Text>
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
    paddingHorizontal: spacing.xs,
  },
  textBlock: {
    flex: 1,
  },
  title: {
    ...typography.title,
    fontSize: 20,
    color: palette.text,
  },
  caption: {
    ...typography.footnote,
    color: palette.tertiaryText,
    marginTop: 2,
  },
  action: {
    ...typography.subhead,
    color: palette.blue,
    fontWeight: '600',
  },
});
