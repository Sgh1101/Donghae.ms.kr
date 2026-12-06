import React from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { palette, radius } from '../theme';

export type PillTone = 'blue' | 'green' | 'orange' | 'red' | 'purple' | 'gray';

interface PillProps {
  label: string;
  tone?: PillTone;
  /** 진한 배경 + 흰 글자 */
  solid?: boolean;
  style?: ViewStyle;
}

const TONES: Record<PillTone, { bg: string; fg: string; solidBg: string }> = {
  blue: { bg: palette.blueSoft, fg: palette.blue, solidBg: palette.blue },
  green: { bg: palette.greenSoft, fg: '#1E8E3E', solidBg: palette.green },
  orange: { bg: palette.orangeSoft, fg: '#B26A00', solidBg: palette.orange },
  red: { bg: palette.redSoft, fg: palette.red, solidBg: palette.red },
  purple: { bg: palette.purpleSoft, fg: palette.purple, solidBg: palette.purple },
  gray: { bg: '#EFEFF4', fg: palette.secondaryText, solidBg: palette.secondaryText },
};

/** 상태·분류를 나타내는 작은 알약 라벨 (D-3, 수행평가, 학사 …) */
export default function Pill({ label, tone = 'gray', solid = false, style }: PillProps) {
  const toneSet = TONES[tone];

  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: solid ? toneSet.solidBg : toneSet.bg },
        style,
      ]}
    >
      <Text style={[styles.label, { color: solid ? palette.white : toneSet.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderRadius: radius.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.1,
  },
});
