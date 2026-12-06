import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Glass from '../components/Glass';
import { glassMetrics, typography, useColors, type Palette } from '../theme';
import { useKeyboardVisible } from '../utils/useKeyboardVisible';

type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

/** 선택 시 채운 아이콘, 비선택 시 외곽선 (HIG Tab Bars) */
const TAB_ICONS: Record<string, { active: IoniconsName; inactive: IoniconsName }> = {
  School: { active: 'school', inactive: 'school-outline' },
  Timetable: { active: 'calendar', inactive: 'calendar-outline' },
  Class: { active: 'people', inactive: 'people-outline' },
  Chat: { active: 'chatbubbles', inactive: 'chatbubbles-outline' },
  Admin: { active: 'settings', inactive: 'settings-outline' },
  ParentLetters: { active: 'mail', inactive: 'mail-outline' },
  ParentMeals: { active: 'restaurant', inactive: 'restaurant-outline' },
  ParentExams: { active: 'alarm', inactive: 'alarm-outline' },
};

/**
 * 플로팅 Liquid Glass 탭바 (iOS 26/27).
 *
 *  - 화면 하단 안전영역 위 9pt 띄운 64pt 알약 (좌우 15pt 여백, 반경 32pt)
 *  - 유리 면: 흐림 + rgba(255,255,255,0.84) / 다크 rgba(28,28,30,0.84) + 1px 광택 테두리
 *  - 선택된 탭 뒤로 반경 24pt 유리 캡슐 (파랑 12% / 다크 20%) 이 들어간다
 *  - 콘텐츠가 유리 아래로 지나가도록 탭바는 absolute — 화면들은 `tabBarSpace()`로
 *    하단 여백을 확보한다 (Screen·ChatScreen)
 */
export default function LiquidGlassTabBar({
  state,
  descriptors,
  navigation,
}: BottomTabBarProps) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const styles = useMemo(() => createStyles(c), [c]);
  const bar = glassMetrics.tabBar;

  // 안드로이드는 키보드가 열리면 창이 줄어들어 탭바가 키보드 위에 떠 버린다 — 그동안은 숨긴다
  if (keyboardVisible) return null;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        {
          paddingBottom: insets.bottom + bar.floatGap,
          paddingHorizontal: bar.sideMargin,
        },
      ]}
    >
      <Glass
        style={[styles.bar, { height: bar.height, borderRadius: bar.radius }]}
        tone="raised"
        cornerRadius={bar.radius}
        intensity={45}
        nativeBlur
      >
        <View style={styles.row}>
          {state.routes.map((route, index) => {
            const options = descriptors[route.key]?.options;
            const label = options?.title ?? route.name;
            const focused = state.index === index;
            const icons = TAB_ICONS[route.name] ?? TAB_ICONS.School;

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };

            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={label}
                style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
              >
                {/* 선택 캡슐 — 항목 안쪽 5pt 여백을 두고 반경 24pt */}
                {focused ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.capsule,
                      {
                        borderRadius: bar.capsuleRadius,
                        top: bar.capsuleInset,
                        bottom: bar.capsuleInset,
                        left: bar.capsuleInset,
                        right: bar.capsuleInset,
                      },
                    ]}
                  />
                ) : null}
                <Ionicons
                  name={focused ? icons.active : icons.inactive}
                  size={focused ? bar.iconActive : bar.icon}
                  color={focused ? c.blue : c.secondaryText}
                />
                <Text
                  numberOfLines={1}
                  style={[styles.label, focused && styles.labelActive]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Glass>
    </View>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    wrap: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      alignItems: 'stretch',
    },
    bar: {
      width: '100%',
    },
    row: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'stretch',
      paddingHorizontal: 5,
    },
    item: {
      flex: 1,
      minHeight: 48,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 1,
      paddingTop: 2,
    },
    itemPressed: {
      opacity: 0.6,
    },
    capsule: {
      position: 'absolute',
      backgroundColor: c.tabCapsule,
      borderWidth: 1,
      borderColor: c.tabCapsuleBorder,
    },
    label: {
      ...typography.caption2,
      fontSize: glassMetrics.tabBar.label,
      lineHeight: 14,
      fontWeight: '500',
      color: c.secondaryText,
      // 웹(react-native-web)은 Text에 flex-shrink:1을 주므로 라벨이 눌린다.
      flexShrink: 0,
    },
    labelActive: {
      fontWeight: '600',
      color: c.blue,
    },
  });
}
