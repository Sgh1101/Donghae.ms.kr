import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { spacing, typography, useColors } from '../theme';

interface ListRowProps {
  title: string;
  subtitle?: string;
  trailing?: React.ReactNode;
  onPress?: () => void;
  showChevron?: boolean;
  isLast?: boolean;
  /** 카드 안쪽 여백을 row가 직접 갖는 경우(카드 padded={false}) 왼쪽 구분선 시작점 */
  inset?: number;
}

/**
 * 카드 안의 한 줄 (설정·시험 범위·앱 정보 등)
 *
 * iOS 그룹 리스트 규칙
 *  - 행 최소 높이 44pt (제목 17pt + 상하 12 → 46)
 *  - 구분선은 왼쪽만 16pt 들어가고 오른쪽은 카드 끝까지 (HIG Lists and tables)
 *  - 누르면 투명도가 아니라 옅은 회색 하이라이트 (systemFill)
 */
export default function ListRow({
  title,
  subtitle,
  trailing,
  onPress,
  showChevron = false,
  isLast = false,
  inset = spacing.md,
}: ListRowProps) {
  const c = useColors();

  const body = (
    <>
      <View style={styles.textBlock}>
        <Text style={[styles.title, { color: c.text }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: c.secondaryText }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
      {showChevron ? (
        <Ionicons
          name="chevron-forward"
          size={15}
          color={c.tertiaryText}
          style={styles.chevron}
        />
      ) : null}
    </>
  );

  const separator = !isLast ? (
    <View
      pointerEvents="none"
      style={[styles.separator, { left: inset, backgroundColor: c.separator }]}
    />
  ) : null;

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
        style={({ pressed }) => [styles.row, pressed && { backgroundColor: c.cardPressed }]}
      >
        {body}
        {separator}
      </Pressable>
    );
  }

  return (
    <View style={styles.row}>
      {body}
      {separator}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    paddingVertical: 11,
    gap: spacing.sm,
  },
  separator: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
  },
  textBlock: {
    flex: 1,
  },
  title: {
    ...typography.body,
  },
  subtitle: {
    ...typography.footnote,
    marginTop: 2,
  },
  chevron: {
    marginLeft: 2,
  },
});
