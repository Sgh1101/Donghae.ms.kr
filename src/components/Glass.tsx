import React from 'react';
import { BlurView } from 'expo-blur';
import { StyleSheet, View, type ViewProps } from 'react-native';

import { glassMetrics, radius, spacing, useColors } from '../theme';

interface GlassProps extends ViewProps {
  /** card = 카드 유리, raised = 탭바·시트처럼 한 겹 더 진한 유리 */
  tone?: 'card' | 'raised';
  /** 모서리 반경 (기본 20pt 카드) */
  cornerRadius?: number;
  /** 흐림 강도 0~100. 0이면 반투명 레이어만 남는다. */
  intensity?: number;
  /**
   * 안드로이드에서도 실제 흐림(RenderEffect)을 쓸지.
   * 화면에 한 장뿐인 플로팅 탭바에만 켠다 — 카드마다 켜면 스크롤이 무거워진다.
   */
  nativeBlur?: boolean;
  /** 그림자를 끈다 (이미 부모가 그림자를 그리는 경우) */
  flat?: boolean;
  /** 유리 위에 덮는 색 — 배너처럼 색을 얹은 유리를 만들 때 */
  veil?: string;
  /** 안쪽 16pt 여백 */
  padded?: boolean;
}

/**
 * Liquid Glass 면 (iOS 26/27).
 *
 * 겹 구조 — 아래에서 위로
 *  1. 흐림: expo-blur `BlurView` (iOS·웹은 backdrop-filter, 안드로이드는 nativeBlur일 때만)
 *  2. 바탕: 반투명 유리색 `rgba(255,255,255,0.72)` / 다크 `rgba(28,32,42,0.68)`
 *  3. 광택: 1px 유리 테두리 `rgba(255,255,255,0.75)` (다크 0.16)
 *  4. 그림자: 낮고 넓게 (shadowOpacity 0.10 / 0.55)
 *
 * 흐린 바탕 위에 얹으므로 콘텐츠는 항상 반투명 레이어보다 위에 그린다.
 */
export default function Glass({
  tone = 'card',
  cornerRadius = radius.lg,
  intensity = 25,
  nativeBlur = false,
  flat = false,
  veil,
  padded = false,
  style,
  children,
  ...rest
}: GlassProps) {
  const c = useColors();
  const fill = veil ?? (tone === 'raised' ? c.glassRaised : c.glass);

  return (
    <View
      style={[
        !flat && {
          shadowColor: c.glassShadow,
          shadowOpacity: c.glassShadowOpacity,
          ...glassMetrics.shadow,
        },
        style,
      ]}
      {...rest}
    >
      <View style={[styles.clip, { borderRadius: cornerRadius }, padded && styles.padded]}>
        {/* 유리 시각 레이어 — zIndex 0. 콘텐츠(zIndex 1)가 항상 위에 그려진다 */}
        <View pointerEvents="none" style={styles.backdrop}>
          {intensity > 0 ? (
            <BlurView
              intensity={intensity}
              tint={c.blurTint}
              // iOS·웹은 이 값과 무관하게 항상 흐린다. 안드로이드는 SDK 31+ 에서만 실제 흐림.
              blurMethod={nativeBlur ? 'dimezisBlurViewSdk31Plus' : 'none'}
              pointerEvents="none"
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <View
            style={[StyleSheet.absoluteFill, { backgroundColor: fill, borderRadius: cornerRadius }]}
          />
          <View style={[styles.sheen, { borderColor: c.glassBorder, borderRadius: cornerRadius }]} />
        </View>
        <View style={styles.content}>{children}</View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    // auto 높이에서는 콘텐츠만큼, 늘어난 높이(같은 줄의 카드끼리)에서는 남는 만큼 유리가 채운다
    flexGrow: 1,
    overflow: 'hidden',
    borderCurve: 'continuous',
  },
  /** 유리 바탕·광택 레이어 묶음 (rasterization 순서상 콘텐츠 아래) */
  backdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 0,
  },
  /** 콘텐츠 — 반드시 유리 레이어 위 (react-native-web은 absolute 레이어가 static 글자보다 위에 그려진다) */
  content: {
    position: 'relative',
    zIndex: 1,
    flexGrow: 1,
  },
  padded: {
    padding: spacing.md,
  },
  /** 1px 광택 테두리 — 유리 윗면이 빛을 받는 느낌 */
  sheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: glassMetrics.borderWidth,
  },
});
