import React from 'react';
import { type ViewProps } from 'react-native';

import Glass from './Glass';

interface CardProps extends ViewProps {
  /** 안쪽 여백을 직접 잡고 싶을 때 padding={false} */
  padded?: boolean;
}

/**
 * Liquid Glass 카드 (iOS 26/27).
 *  - 반투명 유리 바탕 + 흐림 + 1px 광택 테두리 + 낮고 넓은 그림자
 *  - 여백 16pt (iOS 표준 콘텐츠 여백), 모서리 20pt 연속 곡률
 *  - 배경 그라데이션이 유리 너머로 옅게 비친다
 *
 * 유리 질감·테두리·그림자는 `Glass`가 담당한다 (탭바·시트와 같은 한 벌).
 */
export default function Card({ style, padded = true, children, ...rest }: CardProps) {
  return (
    <Glass style={style} padded={padded} {...rest}>
      {children}
    </Glass>
  );
}
