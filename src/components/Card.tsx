import React from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { corner, radius, shadow, spacing, useColors } from '../theme';

interface CardProps extends ViewProps {
  /** 안쪽 여백을 직접 잡고 싶을 때 padding={false} */
  padded?: boolean;
}

/**
 * 애플 그룹 리스트 스타일 카드
 *  - 바탕: 회색(systemGroupedBackground) 위 흰 카드(secondarySystemGroupedBackground)
 *  - 여백 16pt (iOS 표준 콘텐츠 여백)
 *  - 모서리 20pt + 연속 곡률(borderCurve: 'continuous')
 *  - 그림자는 아주 얕게. iOS는 카드에 그림자를 거의 쓰지 않고 "면 대비"로 구분한다.
 */
export default function Card({ style, padded = true, children, ...rest }: CardProps) {
  const c = useColors();

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: c.card },
        padded && styles.padded,
        style,
      ]}
      {...rest}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radius.lg,
    ...corner,
    ...shadow,
  },
  padded: {
    padding: spacing.md,
  },
});
