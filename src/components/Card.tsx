import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { palette, radius, shadow } from '../theme';

interface CardProps extends ViewProps {
  /** 안쪽 여백을 직접 잡고 싶을 때 padding을 0으로 */
  padded?: boolean;
}

/** 애플 스타일 흰 카드: 둥근 모서리 + 얕은 그림자 */
export default function Card({ style, padded = true, children, ...rest }: CardProps) {
  return (
    <View style={[styles.card, padded && styles.padded, style]} {...rest}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: palette.card,
    borderRadius: radius.lg,
    ...shadow,
  },
  padded: {
    padding: 18,
  },
});
