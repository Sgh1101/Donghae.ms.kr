import React, { useMemo } from 'react';
import { StyleSheet, Text, View, type ViewStyle } from 'react-native';

import { radius, typography, useColors, type Palette } from '../theme';

export type PillTone = 'blue' | 'green' | 'orange' | 'red' | 'purple' | 'gray';

interface PillProps {
  label: string;
  tone?: PillTone;
  /** 진한 바탕 + 흰 글자. 꼭 필요한 곳(긴급·NEW)에만 쓴다. */
  solid?: boolean;
  style?: ViewStyle;
}

/**
 * 상태·분류를 나타내는 작은 알약 라벨 (D-3, 수행평가, 학사 …)
 *
 * 색 대비 메모
 *  - 옅은 바탕 + 진한 글자 조합은 12pt 600에서 4.5:1 이상 (아래 tones 주석)
 *  - solid 조합은 흰 글자와 5:1 이상 나오는 *Solid 토큰을 쓴다.
 *    (systemGreen #34C759 위 흰 글자는 2.2:1로 읽기 어렵다 — HIG Accessibility 4.5:1)
 */
function tones(c: Palette) {
  return {
    blue: { bg: c.blueSoft, fg: c.blueOnSoft, solidBg: c.blueSolid },
    green: { bg: c.greenSoft, fg: c.greenOnSoft, solidBg: c.greenSolid },
    orange: { bg: c.orangeSoft, fg: c.orangeOnSoft, solidBg: c.orangeSolid },
    red: { bg: c.redSoft, fg: c.redOnSoft, solidBg: c.redSolid },
    purple: { bg: c.purpleSoft, fg: c.purpleOnSoft, solidBg: c.purpleSolid },
    gray: { bg: c.surface, fg: c.secondaryText, solidBg: c.graySolid },
  } as const;
}

export default function Pill({ label, tone = 'gray', solid = false, style }: PillProps) {
  const c = useColors();
  const toneSet = useMemo(() => tones(c), [c])[tone];

  return (
    <View style={[styles.pill, { backgroundColor: solid ? toneSet.solidBg : toneSet.bg }, style]}>
      <Text style={[styles.label, { color: solid ? c.white : toneSet.fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    borderRadius: radius.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  label: {
    ...typography.captionBold,
  },
});
