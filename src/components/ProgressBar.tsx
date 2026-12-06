import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useColors } from '../theme';

interface ProgressBarProps {
  /** 0 ~ 1 */
  value: number;
}

/**
 * 진행률 막대
 *  - 트랙은 systemFill + hairline 테두리, 채움은 포인트 컬러
 *  - 0%일 때는 채움이 없어 흰 카드 위에서 트랙이 사라져 보이므로 테두리로 경계를 만든다
 *  - 색만으로 구분하지 않도록 옆에 "3 / 5 완료" 같은 텍스트를 함께 둔다 (HIG Color: 색 단독 금지)
 */
export default function ProgressBar({ value }: ProgressBarProps) {
  const c = useColors();
  const clamped = Math.max(0, Math.min(1, value));

  return (
    <View
      style={[styles.track, { backgroundColor: c.fill, borderColor: c.separator }]}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
    >
      <View style={[styles.fill, { width: `${clamped * 100}%`, backgroundColor: c.blue }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 8,
    borderRadius: 4,
    borderWidth: 1,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 3,
  },
});
