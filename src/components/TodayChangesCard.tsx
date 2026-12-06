import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Card from './Card';
import Pill from './Pill';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import type { TodayChangeItem, TodayChanges } from '../utils/todayChanges';

/**
 * '오늘 달라진 것' 요약 카드 — 우리 학교 홈 최상단
 *
 * 바깥 피드백(Threads `@lawlow_korea_official`)을 반영한 카드다.
 *  - ① 오늘 바뀐 시간표(보강·결강·단축·특별실)와 이번 주 다음 변경
 *  - ② 마감이 D-3 이내인 수행평가·신청 공지·동의/제출 가정통신문
 * 한 줄을 누르면 그 내용이 있는 화면으로 바로 이동한다.
 *
 * 데이터 계산은 `utils/todayChanges.ts`가 하고, 이 컴포넌트는 그리기만 한다.
 */
export default function TodayChangesCard({
  changes,
  onPressItem,
}: {
  changes: TodayChanges;
  onPressItem: (item: TodayChangeItem) => void;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const hasTimetable = changes.timetableItems.length > 0;
  const hasDeadlines = changes.deadlineItems.length > 0;
  const nothing = !hasTimetable && !hasDeadlines && !changes.nextChange;

  const summary = nothing
    ? '오늘은 달라진 것이 없어요'
    : [
        hasTimetable ? `시간표 변경 ${changes.timetableItems.length}건` : '시간표 변경 없음',
        hasDeadlines ? `마감 임박 ${changes.deadlineTotal}건` : '마감 임박 없음',
      ].join(' · ');
  /** 헤더 한 줄 — 날짜를 짧게 줄여 폭 390pt에서도 잘리지 않게 한다 */
  const shortDate = changes.todayLabel.replace(/ (\d+)월 (\d+)일/, ' $1/$2');

  const extraDeadlines = Math.max(changes.deadlineTotal - changes.deadlineItems.length, 0);

  return (
    <Card padded={false} style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconBadge}>
          <Ionicons name="sparkles" size={18} color={c.blue} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title} accessibilityRole="header">
            오늘 달라진 것
          </Text>
          <Text style={styles.summary} numberOfLines={1}>
            {shortDate} · {summary}
          </Text>
        </View>
        {changes.total > 0 ? <Pill label={`${changes.total}건`} tone="blue" solid /> : null}
      </View>

      {nothing ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>
            오늘은 시간표 변경도, 3일 안에 마감되는 수행평가·신청도 없어요.
          </Text>
        </View>
      ) : null}

      {/* ① 시간표 — 오늘 변경이 없으면 이번 주 다음 변경을 한 줄로 */}
      {hasTimetable || changes.nextChange ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            시간표{changes.weekChangeCount > 0 ? ` · 이번 주 ${changes.weekChangeCount}건` : ''}
          </Text>
          {changes.timetableItems.map((item) => (
            <ChangeRow key={item.id} item={item} onPress={() => onPressItem(item)} styles={styles} />
          ))}
          {!hasTimetable && changes.nextChange ? (
            <>
              <Text style={styles.noneToday}>오늘은 시간표 변경이 없어요. 이번 주 다음 변경은 아래와 같아요.</Text>
              <ChangeRow
                item={changes.nextChange}
                onPress={() => onPressItem(changes.nextChange as TodayChangeItem)}
                styles={styles}
              />
            </>
          ) : null}
        </View>
      ) : null}

      {/* ② 마감 임박 D-3 */}
      {hasDeadlines ? (
        <View style={[styles.section, styles.sectionDivider]}>
          <Text style={styles.sectionTitle}>마감 임박 · D-3 이내</Text>
          {changes.deadlineItems.map((item) => (
            <ChangeRow key={item.id} item={item} onPress={() => onPressItem(item)} styles={styles} />
          ))}
          {extraDeadlines > 0 ? (
            <Text style={styles.more}>외 {extraDeadlines}건 더 있어요</Text>
          ) : null}
        </View>
      ) : null}

    </Card>
  );
}

function ChangeRow({
  item,
  onPress,
  styles,
}: {
  item: TodayChangeItem;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
}) {
  const c = useColors();
  const icon =
    item.kind === 'timetable'
      ? item.tone === 'red'
        ? 'close-circle-outline'
        : 'swap-horizontal-outline'
      : item.target === 'Newsletters'
        ? 'document-attach-outline'
        : item.target === 'Notices'
          ? 'megaphone-outline'
          : 'clipboard-outline';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${item.title}${item.detail ? `, ${item.detail}` : ''}, ${item.badge}`}
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <Ionicons name={icon} size={16} color={c.secondaryText} />
      <View style={styles.rowText}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {item.title}
        </Text>
        {item.detail ? (
          <Text style={styles.rowDetail} numberOfLines={1}>
            {item.detail}
          </Text>
        ) : null}
      </View>
      <Pill label={item.badge} tone={item.tone} solid={item.tone === 'red' && item.badge === 'D-DAY'} />
      <Ionicons name="chevron-forward" size={14} color={c.tertiaryText} />
    </Pressable>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    card: {
      marginTop: spacing.xs,
      overflow: 'hidden',
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s12,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.md,
      paddingBottom: spacing.s12,
    },
    iconBadge: {
      width: 34,
      height: 34,
      borderRadius: radius.sm,
      backgroundColor: c.blueSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerText: {
      flex: 1,
      minWidth: 0,
    },
    title: {
      ...typography.headline,
      color: c.text,
    },
    summary: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: 2,
    },
    empty: {
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.md,
    },
    emptyText: {
      ...typography.footnote,
      color: c.secondaryText,
      lineHeight: 19,
    },
    section: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.separator,
      paddingBottom: spacing.xs,
    },
    sectionDivider: {
      backgroundColor: 'transparent',
    },
    sectionTitle: {
      ...typography.caption,
      fontWeight: '600',
      color: c.secondaryText,
      paddingHorizontal: spacing.md,
      paddingTop: spacing.s12,
      paddingBottom: spacing.xs,
    },
    noneToday: {
      ...typography.footnote,
      color: c.secondaryText,
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.xs,
    },
    row: {
      minHeight: touch.min,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: 7,
    },
    rowPressed: {
      backgroundColor: c.cardPressed,
    },
    rowText: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    rowTitle: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.text,
    },
    rowDetail: {
      ...typography.caption,
      color: c.secondaryText,
    },
    more: {
      ...typography.caption,
      color: c.secondaryText,
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.sm,
    },
    pressed: {
      opacity: 0.7,
    },
  });
}
