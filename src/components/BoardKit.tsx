/**
 * TV 보드 공통 조각 — 교무실(`/board/teachers`)·현관(`/board/classes`)이 함께 쓴다.
 *
 * 두 화면 모두 1440×900(16:9 모니터·TV)에서 스크롤 없이 한눈에 읽히도록
 * 글자를 앱 화면보다 크게 잡고, 여백은 8pt 그리드를 따른다.
 * 색은 `src/theme.ts` 토큰만 쓴다 (hex 하드코딩 금지 — AGENTS.md 9번).
 */

import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

import Pill from './Pill';
import { radius, spacing, typography, useColors, type Palette } from '../theme';
import type { BoardDay } from '../data/boards';
import type { TimetableChangeKind } from '../types';

type IconName = ComponentProps<typeof Ionicons>['name'];

export const BOARD_WIDE_BREAKPOINT = 1180;

/** 지금 시각 — 20초마다 갱신해 시계·현재 교시가 따라간다 */
export function useBoardClock(intervalMs = 20_000): Date {
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

export function clockText(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/** 변경 유형 색 — PillTone과 같은 계열 */
export function changeTone(kind: TimetableChangeKind) {
  switch (kind) {
    case '보강':
      return 'blue' as const;
    case '결강':
      return 'red' as const;
    case '단축':
      return 'orange' as const;
    case '특별실':
    default:
      return 'purple' as const;
  }
}

/** 변경 유형의 옅은 바탕색 (칸 강조) */
export function changeSoft(c: Palette, kind: TimetableChangeKind): string {
  switch (kind) {
    case '보강':
      return c.blueSoft;
    case '결강':
      return c.redSoft;
    case '단축':
      return c.orangeSoft;
    case '특별실':
    default:
      return c.purpleSoft;
  }
}

/** 변경 유형의 진한 글자색 */
export function changeInk(c: Palette, kind: TimetableChangeKind): string {
  switch (kind) {
    case '보강':
      return c.blueOnSoft;
    case '결강':
      return c.redOnSoft;
    case '단축':
      return c.orangeOnSoft;
    case '특별실':
    default:
      return c.purpleOnSoft;
  }
}

export const CHANGE_KINDS: TimetableChangeKind[] = ['보강', '결강', '단축', '특별실'];

/** 보드 상단 — 보드 이름 · 학교 · 날짜 · 현재 시각 · 요약 숫자 */
export function BoardHeader({
  kicker,
  title,
  caption,
  day,
  now,
  current,
  stats,
  icon,
  right,
}: {
  kicker: string;
  title: string;
  caption: string;
  day: BoardDay;
  now: Date;
  current: number | null;
  stats: { label: string; value: string }[];
  icon: IconName;
  right?: React.ReactNode;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <View style={s.header} accessibilityRole="header">
      <View style={s.headerLeft}>
        <View style={s.mark}>
          <Ionicons name={icon} size={24} color={c.white} />
        </View>
        <View style={s.headerText}>
          <Text style={s.kicker}>{kicker}</Text>
          <Text style={s.title} numberOfLines={1}>
            {title}
          </Text>
          <Text style={s.caption} numberOfLines={1}>
            {caption}
          </Text>
        </View>
      </View>

      <View style={s.headerRight}>
        <View style={s.dateBlock}>
          <View style={s.dateRow}>
            <Text style={s.dateText}>{day.dateLabel}</Text>
            {day.isToday ? (
              <Pill label="오늘" tone="blue" solid />
            ) : (
              <Pill label="다음 수업일" tone="gray" />
            )}
          </View>
          <Text style={s.dateSub}>
            {day.semesterLabel} · {day.isToday ? '오늘 시간표' : '주말이라 다음 수업일 시간표'}
          </Text>
        </View>

        <View style={s.statRow}>
          <View style={s.statBox}>
            <Text style={s.statLabel}>현재</Text>
            <Text style={[s.statValue, current ? s.statValueLive : null]}>
              {current ? `${current}교시` : day.isToday ? '수업 전·후' : '수업 전'}
            </Text>
          </View>
          {stats.map((stat) => (
            <View key={stat.label} style={s.statBox}>
              <Text style={s.statLabel}>{stat.label}</Text>
              <Text style={s.statValue}>{stat.value}</Text>
            </View>
          ))}
          <View style={[s.statBox, s.clockBox]}>
            <Text style={s.statLabel}>지금 시각</Text>
            <Text style={s.clockValue}>{clockText(now)}</Text>
          </View>
        </View>
        {right}
      </View>
    </View>
  );
}

/** 변경 유형 범례 — 보드 아래·옆에 붙인다 */
export function ChangeLegend({ compact = false }: { compact?: boolean }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <View style={[s.legend, compact ? s.legendCompact : null]}>
      {CHANGE_KINDS.map((kind) => (
        <View key={kind} style={s.legendItem} accessible accessibilityLabel={`${kind} 색상 표시`}>
          <View style={[s.legendDot, { backgroundColor: changeInk(c, kind) }]} />
          <Text style={s.legendText}>{kind}</Text>
        </View>
      ))}
      <View style={s.legendItem}>
        <View style={[s.legendDot, { backgroundColor: c.hairline }]} />
        <Text style={s.legendText}>변경 없음</Text>
      </View>
    </View>
  );
}

/** 실시간 갱신 안내 + 미리보기 고지 */
export function BoardFooterNote({ live = false, note }: { live?: boolean; note?: string }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <View style={s.footerNote}>
      <View style={[s.liveDot, !live && s.previewDot]} />
      <Text style={s.footerText}>
        {note ??
          (live
            ? '20초마다 자동 갱신 · 오늘 변경은 Supabase 실시간으로 반영돼요'
            : '20초마다 자동 갱신 · 지금은 미리보기 데이터예요 (교사로 로그인하면 실시간)')}
      </Text>
    </View>
  );
}

export function createStyles(c: Palette) {
  return StyleSheet.create({
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: spacing.s24,
      flexWrap: 'wrap',
    },
    headerLeft: { flexDirection: 'row', alignItems: 'center', gap: spacing.s12, minWidth: 320 },
    mark: {
      width: 48,
      height: 48,
      borderRadius: radius.md,
      backgroundColor: c.blueSolid,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerText: { gap: 1, flexShrink: 1 },
    kicker: { ...typography.captionBold, color: c.blueOnSoft },
    title: { ...typography.largeTitle, color: c.text },
    caption: { ...typography.footnote, color: c.secondaryText },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, flexWrap: 'wrap' },
    dateBlock: { alignItems: 'flex-end', gap: 2 },
    dateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    dateText: { ...typography.title2, color: c.text },
    dateSub: { ...typography.caption, color: c.secondaryText },
    statRow: { flexDirection: 'row', gap: spacing.sm },
    statBox: {
      minWidth: 78,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.s12,
      borderRadius: radius.md,
      backgroundColor: c.glassRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.hairline,
      gap: 1,
    },
    clockBox: { backgroundColor: c.blueSoft, borderColor: 'transparent' },
    statLabel: { ...typography.caption2, color: c.secondaryText },
    statValue: { ...typography.title3, color: c.text },
    statValueLive: { color: c.blueOnSoft },
    clockValue: { ...typography.title3, color: c.blueOnSoft },

    legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
    legendCompact: { gap: spacing.s12 },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    legendDot: { width: 10, height: 10, borderRadius: 5 },
    legendText: { ...typography.caption, color: c.secondaryText },

    footerNote: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: c.green },
    previewDot: { backgroundColor: c.tertiaryText },
    footerText: { ...typography.caption, color: c.secondaryText },
  });
}
