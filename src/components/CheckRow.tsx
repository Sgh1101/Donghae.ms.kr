import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { palette, spacing, typography } from '../theme';

interface CheckRowProps {
  title: string;
  subtitle?: string;
  checked: boolean;
  onToggle: () => void;
  isLast?: boolean;
}

/** 제출물 체크리스트 한 줄 — 누르면 제출 완료로 표시 */
export default function CheckRow({ title, subtitle, checked, onToggle, isLast = false }: CheckRowProps) {
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={title}
      style={({ pressed }) => [styles.row, !isLast && styles.divider, pressed && styles.pressed]}
    >
      <View style={[styles.box, checked && styles.boxChecked]}>
        {checked ? <Ionicons name="checkmark" size={16} color={palette.white} /> : null}
      </View>
      <View style={styles.textBlock}>
        <Text style={[styles.title, checked && styles.titleChecked]}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 13,
    gap: 12,
  },
  divider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.separator,
  },
  pressed: {
    opacity: 0.55,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: palette.hairline,
    backgroundColor: palette.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  boxChecked: {
    backgroundColor: palette.blue,
    borderColor: palette.blue,
  },
  textBlock: {
    flex: 1,
  },
  title: {
    ...typography.body,
    color: palette.text,
  },
  titleChecked: {
    color: palette.tertiaryText,
    textDecorationLine: 'line-through',
  },
  subtitle: {
    ...typography.footnote,
    color: palette.tertiaryText,
    marginTop: 2,
  },
});
