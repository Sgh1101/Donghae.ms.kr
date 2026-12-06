/**
 * ClassBoard 디자인 토큰
 * 애플 iOS 톤: 화이트/라이트그레이 배경, 흰 카드, 둥근 모서리, 포인트 블루.
 * 모든 화면은 이 파일의 값만 사용하고, 색을 하드코딩하지 않습니다.
 */

export const palette = {
  background: '#F5F5F7',
  card: '#FFFFFF',
  cardPressed: '#EFEFF4',
  text: '#1C1C1E',
  secondaryText: '#6E6E73',
  tertiaryText: '#8E8E93',
  separator: '#E5E5EA',
  hairline: '#D9D9DE',
  blue: '#007AFF',
  blueSoft: '#EAF3FF',
  green: '#34C759',
  greenSoft: '#EAF9EE',
  orange: '#FF9500',
  orangeSoft: '#FFF4E5',
  red: '#FF3B30',
  redSoft: '#FFECEB',
  purple: '#AF52DE',
  purpleSoft: '#F6ECFB',
  white: '#FFFFFF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 20,
  xl: 28,
  xxl: 40,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 26,
  pill: 999,
} as const;

export const typography = {
  largeTitle: {
    fontSize: 34,
    fontWeight: '700' as const,
    letterSpacing: -0.6,
  },
  title: {
    fontSize: 22,
    fontWeight: '700' as const,
    letterSpacing: -0.3,
  },
  headline: {
    fontSize: 17,
    fontWeight: '600' as const,
  },
  body: {
    fontSize: 16,
    fontWeight: '400' as const,
    lineHeight: 23,
  },
  subhead: {
    fontSize: 15,
    fontWeight: '400' as const,
    lineHeight: 21,
  },
  footnote: {
    fontSize: 13,
    fontWeight: '400' as const,
    lineHeight: 18,
  },
  caption: {
    fontSize: 12,
    fontWeight: '600' as const,
    letterSpacing: 0.2,
  },
} as const;

/** 카드 그림자: iOS는 shadow, Android는 elevation */
export const shadow = {
  shadowColor: '#000000',
  shadowOpacity: 0.06,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
} as const;
