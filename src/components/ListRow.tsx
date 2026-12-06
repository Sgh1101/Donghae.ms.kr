import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { palette, spacing, typography } from '../theme';

interface ListRowProps {
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
  isLast?: boolean;
}

/** 카드 안의 한 줄 (설정·시험 범위·앱 정보 등) */
export default function ListRow({
  title,
  subtitle,
  trailing,
  onPress,
  showChevron = false,
  isLast = false,
}: ListRowProps) {
  const body = (
    <>
      <View style={styles.textBlock}>
        <Text style={styles.title} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
      {showChevron ? (
        <Ionicons name="chevron-forward" size={18} color={palette.hairline} style={styles.chevron} />
      ) : null}
    </>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
        style={({ pressed }) => [
          styles.row,
          !isLast && styles.divider,
          pressed && styles.pressed,
        ]}
      >
        {body}
      </Pressable>
    );
  }

  return <View style={[styles.row, !isLast && styles.divider]}>{body}</View>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    gap: spacing.sm,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.separator,
  },
  pressed: {
    opacity: 0.55,
  },
  textBlock: {
    flex: 1,
  },
  title: {
    ...typography.body,
    color: palette.text,
  },
  subtitle: {
    ...typography.footnote,
    color: palette.tertiaryText,
    marginTop: 2,
  },
  chevron: {
    marginLeft: 2,
  },
});
