/**
 * ClassBoard 디자인 토큰 v2
 *
 * 기준 문서: Apple Human Interface Guidelines (2026-12 확인)
 *  - Color       https://developer.apple.com/design/human-interface-guidelines/color
 *  - Typography  https://developer.apple.com/design/human-interface-guidelines/typography
 *  - Accessibility https://developer.apple.com/design/human-interface-guidelines/accessibility
 *  - Dark Mode   https://developer.apple.com/design/human-interface-guidelines/dark-mode
 *
 * 원칙
 *  1. 값은 이 파일에서만 정의한다. 화면·컴포넌트에 hex·radius·fontSize를 쓰지 않는다.
 *  2. 색은 "역할(semantic)"로 이름 붙인다. iOS의 label / secondaryLabel / separator /
 *     systemGroupedBackground 같은 의미 단위를 그대로 옮겼다.
 *  3. 라이트/다크 두 벌을 제공한다. 앱 안에 별도 다크모드 스위치를 두지 않고
 *     기기 설정(useColorScheme)을 따른다. (HIG: Dark Mode — 앱 전용 설정 지양)
 *  4. 기존 palette 표기는 라이트 팔레트 별칭으로 남겨 Phase 1 코드가 그대로 동작한다.
 *
 * 값 출처 메모
 *  - hex는 iOS 시스템 컬러의 라이트/다크 값(참고용). iOS 빌드에서는 가능하면
 *    PlatformColor/DynamicColorIOS로 시스템 컬러를 직접 쓰는 편이 좋다(HIG: 색 하드코딩 지양).
 *  - Android는 시스템 컬러 API가 없으므로 의미별 hex 토큰이 현실적인 대안이다.
 */

import { useColorScheme } from 'react-native';

export interface Palette {
  /** 화면 바탕 (iOS systemGroupedBackground) */
  background: string;
  /** 카드·셀 (secondarySystemGroupedBackground) */
  card: string;
  /** 카드가 아니라 한 단계 들어간 면 (입력창, 답변 박스 바탕) */
  surface: string;
  /** 누른 상태 하이라이트 (systemFill) */
  cardPressed: string;
  /** 본문 글자 (label) */
  text: string;
  /** 보조 글자 (secondaryLabel 계열, 4.5:1 확보) */
  secondaryText: string;
  /** 3차 글자 — 꼭 읽지 않아도 되는 곳에만. 작은 글자 본문에는 쓰지 않는다. */
  tertiaryText: string;
  /** 구분선 (separator) */
  separator: string;
  /** 구분선보다 진한 테두리 (opaqueSeparator) */
  hairline: string;
  /** 진행바 트랙·체크박스 테두리 같은 도형 채움 (systemFill) */
  fill: string;
  /** 시트 뒤를 덮는 반투명 막 */
  overlay: string;
  /** 포인트 컬러 (systemBlue) */
  blue: string;
  green: string;
  orange: string;
  red: string;
  purple: string;
  /** 배지·알약의 옅은 바탕 */
  blueSoft: string;
  greenSoft: string;
  orangeSoft: string;
  redSoft: string;
  purpleSoft: string;
  /** 옅은 바탕 위 글자 — 4.5:1 이상 확보한 값 */
  blueOnSoft: string;
  greenOnSoft: string;
  orangeOnSoft: string;
  redOnSoft: string;
  purpleOnSoft: string;
  /** 꽉 찬 배지 바탕 — 흰 글자와 5:1 이상 나오도록 조정한 값 */
  blueSolid: string;
  greenSolid: string;
  orangeSolid: string;
  redSolid: string;
  purpleSolid: string;
  graySolid: string;
  white: string;

  /* ── Liquid Glass (iOS 26/27) ──
   * 유리 면은 "반투명 바탕 + 흐림(BlurView) + 얇은 광택 테두리" 3겹으로 만든다.
   * 참고: https://developer.apple.com/kr/design/resources/
   */
  /** 카드 유리 바탕 (반투명) */
  glass: string;
  /** 한 겹 더 진한 유리 — 플로팅 탭바·시트·입력창 */
  glassRaised: string;
  /** 유리 테두리 (얇은 광택) */
  glassBorder: string;
  /** 유리 위쪽 하이라이트 */
  glassSheen: string;
  /** 유리 그림자 색 */
  glassShadow: string;
  /** 유리 그림자 농도 */
  glassShadowOpacity: number;
  /** 탭바 선택 캡슐 바탕 */
  tabCapsule: string;
  /** 탭바 선택 캡슐 테두리 */
  tabCapsuleBorder: string;
  /** 유리 위에 한 단계 들어간 면 (입력창·칩·세그먼트 트랙) */
  inputFill: string;
  /** 화면 바탕 그라데이션 — 위 → 중간 → 아래 3단 */
  backdrop: readonly [string, string, string];
  /** 그라데이션 위에 얹는 대각선 광택 */
  backdropSheen: string;
  /** 내 말풍선 그라데이션 (왼쪽 위 → 오른쪽 아래) */
  bubble: readonly [string, string];
  /** 색을 얹은 유리 (반 톡 공지 배너 등) */
  noticeGlass: string;
  /**
   * 반 톡 안 읽음 수 — 카톡 단톡방의 노란 숫자 톤.
   * 11pt 작은 글자이므로 밝은 바탕에서 4.4~5.1:1이 나오는 진한 호박색을 쓴다.
   */
  chatUnread: string;
  /** 반 톡 날짜 알약 글자·바탕 (반투명 캡슐) */
  chatDayPill: string;
  /** BlurView 틴트 — expo-blur는 라이트/다크를 따로 받는다 */
  blurTint: 'light' | 'dark';
}

export const paletteLight: Palette = {
  background: '#F2F2F7', // systemGroupedBackground (light)
  card: '#FFFFFF', // secondarySystemGroupedBackground (light)
  surface: '#EFEFF4', // 입력창·답변 박스 등 한 단계 들어간 면
  cardPressed: 'rgba(120, 120, 128, 0.20)', // systemFill (light)
  text: '#1C1C1E',
  secondaryText: '#6E6E73', // 흰 바탕 5.07:1, 회색 바탕 4.54:1
  tertiaryText: '#8E8E93', // 장식·아이콘용. 본문 캡션에는 secondaryText 사용
  separator: 'rgba(60, 60, 67, 0.29)', // system separator (light)
  hairline: '#C7C7CC', // systemGray4 (light)
  fill: 'rgba(120, 120, 128, 0.16)',
  overlay: 'rgba(0, 0, 0, 0.40)',
  blue: '#007AFF',
  green: '#34C759',
  orange: '#FF9500',
  red: '#FF3B30',
  purple: '#AF52DE',
  blueSoft: '#EAF3FF',
  greenSoft: '#EAF9EE',
  orangeSoft: '#FFF4E5',
  redSoft: '#FFECEB',
  purpleSoft: '#F6ECFB',
  blueOnSoft: '#0062CC', // 5.18:1 on blueSoft
  greenOnSoft: '#1A7F37', // 4.66:1 on greenSoft
  orangeOnSoft: '#B84A00', // 4.81:1 on orangeSoft — 갈색으로 보이던 #9A5B00을 주황 쪽으로 옮김
  redOnSoft: '#C4271D', // 5.05:1 on redSoft
  purpleOnSoft: '#8E3DC0', // 5.12:1 on purpleSoft
  blueSolid: '#0062CC', // 흰 글자 5.80:1
  greenSolid: '#1A7F37', // 흰 글자 5.08:1
  orangeSolid: '#C2410C', // 흰 글자 5.18:1 — #9A5B00은 갈색으로 읽혀 주황 계열을 연하게 조정
  redSolid: '#C4271D', // 흰 글자 5.75:1
  purpleSolid: '#8E3DC0', // 흰 글자 5.87:1
  graySolid: '#6E6E73', // 흰 글자 5.07:1
  white: '#FFFFFF',

  /* Liquid Glass — 라이트 */
  glass: 'rgba(255, 255, 255, 0.58)',
  glassRaised: 'rgba(255, 255, 255, 0.84)',
  glassBorder: 'rgba(255, 255, 255, 0.92)',
  glassSheen: 'rgba(255, 255, 255, 0.90)',
  glassShadow: '#1B2A4A',
  glassShadowOpacity: 0.1,
  tabCapsule: 'rgba(0, 122, 255, 0.12)',
  tabCapsuleBorder: 'rgba(255, 255, 255, 0.60)',
  inputFill: 'rgba(120, 120, 128, 0.10)',
  backdrop: ['#D9E7FF', '#F2F5FC', '#E9DEF9'],
  backdropSheen: 'rgba(255, 255, 255, 0.42)',
  bubble: ['#0A84FF', '#0066EE'],
  noticeGlass: 'rgba(255, 159, 10, 0.12)',
  chatUnread: '#A35200', // 흰 바탕 5.58:1 / #F2F5FC 5.11:1 / #D9E7FF 4.47:1
  chatDayPill: 'rgba(255, 255, 255, 0.62)',
  blurTint: 'light',
};

export const paletteDark: Palette = {
  background: '#000000', // systemGroupedBackground (dark)
  card: '#1C1C1E', // secondarySystemGroupedBackground (dark)
  surface: '#2C2C2E', // tertiarySystemGroupedBackground (dark)
  cardPressed: 'rgba(120, 120, 128, 0.36)', // systemFill (dark)
  text: '#FFFFFF',
  secondaryText: 'rgba(235, 235, 245, 0.60)', // secondaryLabel (dark)
  tertiaryText: 'rgba(235, 235, 245, 0.30)', // tertiaryLabel (dark)
  separator: 'rgba(84, 84, 88, 0.60)', // separator (dark)
  hairline: '#3A3A3C', // systemGray4 (dark)
  fill: 'rgba(120, 120, 128, 0.32)',
  overlay: 'rgba(0, 0, 0, 0.60)',
  blue: '#0A84FF',
  green: '#30D158',
  orange: '#FF9F0A',
  red: '#FF453A',
  purple: '#BF5AF2',
  blueSoft: 'rgba(10, 132, 255, 0.20)',
  greenSoft: 'rgba(48, 209, 88, 0.20)',
  orangeSoft: 'rgba(255, 159, 10, 0.20)',
  redSoft: 'rgba(255, 69, 58, 0.20)',
  purpleSoft: 'rgba(191, 90, 242, 0.20)',
  blueOnSoft: '#64D2FF', // 어두운 바탕 위 옅은 파랑에 얹는 글자
  greenOnSoft: '#5BE37D',
  orangeOnSoft: '#FFB340',
  redOnSoft: '#FF6961',
  purpleOnSoft: '#DA8FFF',
  blueSolid: '#0062CC',
  greenSolid: '#1A7F37',
  orangeSolid: '#C2410C',
  redSolid: '#C4271D',
  purpleSolid: '#8E3DC0',
  graySolid: '#6E6E73',
  white: '#FFFFFF',

  /* Liquid Glass — 다크 (미드나잇 유리) */
  glass: 'rgba(30, 34, 46, 0.62)',
  glassRaised: 'rgba(28, 28, 30, 0.84)',
  glassBorder: 'rgba(255, 255, 255, 0.16)',
  glassSheen: 'rgba(255, 255, 255, 0.12)',
  glassShadow: '#000000',
  glassShadowOpacity: 0.55,
  tabCapsule: 'rgba(10, 132, 255, 0.20)',
  tabCapsuleBorder: 'rgba(255, 255, 255, 0.14)',
  inputFill: 'rgba(120, 120, 128, 0.22)',
  backdrop: ['#0B1226', '#05070D', '#140E22'],
  backdropSheen: 'rgba(120, 150, 255, 0.10)',
  bubble: ['#0A84FF', '#0066EE'],
  noticeGlass: 'rgba(255, 159, 10, 0.16)',
  chatUnread: '#FFD60A', // 어두운 바탕(#0B1226) 13.2:1
  chatDayPill: 'rgba(28, 32, 46, 0.62)',
  blurTint: 'dark',
};

/** 기존 코드 호환용 (라이트 고정). 새 코드는 useColors()를 쓴다. */
export const palette = paletteLight;

/** 기기 다크모드 설정에 따라 팔레트를 돌려준다. */
export function useColors(): Palette {
  return useColorScheme() === 'dark' ? paletteDark : paletteLight;
}

/**
 * 간격 — 8pt 그리드.
 * Phase 1 이름(md=16, lg=20, xl=28, xxl=40)은 그대로 두고 12/24/32 단계를 채웠다.
 */
export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  s12: 12,
  md: 16,
  lg: 20,
  s24: 24,
  xl: 28,
  s32: 32,
  xxl: 40,
  /** 화면 좌우 여백 (iOS 표준 16pt) */
  gutter: 16,
} as const;

export const radius = {
  /** 입력창·작은 버튼 */
  sm: 10,
  /** 카드 안에 들어가는 박스(답변 등) */
  md: 14,
  /** 카드 */
  lg: 20,
  /** 큰 시트·모달 */
  xl: 26,
  /** 말풍선 모서리 — 꼬리 쪽만 작게 깎는다 */
  bubble: 18,
  bubbleTail: 6,
  pill: 999,
} as const;

/** iOS는 연속 곡률(squircle)을 쓴다. iOS 16+ / RN 0.73+에서만 적용되고 Android는 무시된다. */
export const corner = { borderCurve: 'continuous' as const };

/**
 * iOS Dynamic Type 텍스트 스타일 (Large = 기본 크기 기준)
 * size / lineHeight / weight 는 HIG Typography 표의 값.
 * 강조(emphasized)가 필요하면 같은 스타일에 fontWeight를 올려 쓴다.
 */
export const typography = {
  /** Large Title 34 / 41 */
  largeTitle: {
    fontSize: 34,
    lineHeight: 41,
    fontWeight: '700' as const,
    letterSpacing: 0, // Apple 표 +0.4pt(SF Pro 전제). Roboto에서는 0
  },
  /** Title 1 28 / 34 */
  title1: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700' as const,
    letterSpacing: 0, // Apple 표 +0.38pt
  },
  /** Title 2 22 / 28 */
  title2: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700' as const,
    letterSpacing: -0.2, // Apple 표 -0.26pt
  },
  /** Title 2 별칭 — Phase 1 코드 호환 (typography.title) */
  title: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '700' as const,
    letterSpacing: -0.2, // Apple 표 -0.26pt
  },
  /** Title 3 20 / 25 */
  title3: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '600' as const,
    letterSpacing: -0.3, // Apple 표 -0.45pt
  },
  /** Headline 17 / 22 (Semibold) */
  headline: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600' as const,
    letterSpacing: -0.2, // Apple 표 -0.41pt
  },
  /** Body 17 / 22 */
  body: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '400' as const,
    letterSpacing: -0.2, // Apple 표 -0.41pt
  },
  /** Callout 16 / 21 */
  callout: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '400' as const,
    letterSpacing: -0.2,
  },
  /** Subheadline 15 / 20 */
  subhead: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '400' as const,
    letterSpacing: -0.1,
  },
  /** Footnote 13 / 18 */
  footnote: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400' as const,
    letterSpacing: 0,
  },
  /** Caption 1 12 / 16 */
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400' as const,
    letterSpacing: 0,
  },
  /** Caption 1 강조 — 배지·라벨용 */
  captionBold: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600' as const,
    letterSpacing: 0,
  },
  /** Caption 2 11 / 13 — 앱에서 쓸 수 있는 가장 작은 크기 */
  caption2: {
    fontSize: 11,
    lineHeight: 13,
    fontWeight: '400' as const,
    letterSpacing: 0.07,
  },
} as const;

/**
 * Liquid Glass 규격 — 플로팅 탭바·유리 카드의 치수.
 * 32pt 알약 반경 · 64pt 높이 · 좌우 15pt · 안전영역 위 9pt.
 */
export const glassMetrics = {
  /** 카드 유리 테두리 두께 */
  borderWidth: 1,
  /** 유리 그림자 — 낮고 넓게 */
  shadow: {
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
  tabBar: {
    height: 64,
    sideMargin: 15,
    floatGap: 9,
    radius: 32,
    capsuleRadius: 24,
    capsuleInset: 5,
    icon: 21,
    iconActive: 22,
    label: 11,
  },
} as const;

/** 플로팅 탭바가 화면 아래에서 차지하는 전체 높이 — 화면 하단 여백 계산에 쓴다 */
export function tabBarSpace(bottomInset: number): number {
  return bottomInset + glassMetrics.tabBar.floatGap + glassMetrics.tabBar.height;
}

/** 카드 그림자 — iOS는 그림자를 거의 쓰지 않는다. Android elevation만 사용. */
export const shadow = {
  shadowColor: '#000000',
  shadowOpacity: 0.04,
  shadowRadius: 8,
  shadowOffset: { width: 0, height: 2 },
  elevation: 1,
} as const;

/** 터치 영역 (HIG Accessibility: iOS 기본 44x44pt, 최소 28x28pt) */
export const touch = {
  min: 44,
  minCompact: 28,
  /** 아이콘만 있는 버튼에 줄 hitSlop (44 - 아이콘 크기)/2 이상 */
  hitSlop: 12,
} as const;

/** 인라인 아이콘 크기 — 글자 스타일과 짝을 맞춘다 (SF Symbols가 텍스트에 정렬되는 방식) */
export const iconSize = {
  caption: 13,
  footnote: 15,
  body: 17,
  title: 20,
  tab: 25,
} as const;
