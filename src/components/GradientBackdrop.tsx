import React from 'react';
import { StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

import { useColors } from '../theme';

/**
 * 화면 바탕의 앰비언트 그라데이션 (iOS 26/27 Liquid Glass 배경).
 *
 * 단색 회색 대신 아주 옅은 파스텔 하늘빛 → 회백색 → 라벤더로 이어지고,
 * 그 위에 대각선 광택을 한 겹 더 얹어 유리가 놓일 바탕에 깊이를 준다.
 *  - 라이트 #EEF4FF → #F5F7FB → #F2EEFA
 *  - 다크   #0A1224 → #05070B → #120D1E
 *
 * 터치를 받지 않는다 — 항상 화면 맨 아래 레이어.
 */
export default function GradientBackdrop() {
  const c = useColors();

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={c.backdrop}
        locations={[0, 0.5, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0.35, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={['transparent', c.backdropSheen, 'transparent'] as const}
        locations={[0, 0.45, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}
