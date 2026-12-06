import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Card from '../components/Card';
import GradientBackdrop from '../components/GradientBackdrop';
import Pill from '../components/Pill';
import {
  BoardFooterNote,
  BoardHeader,
  ChangeLegend,
  changeInk,
  changeSoft,
  changeTone,
  useBoardClock,
} from '../components/BoardKit';
import {
  boardSchool,
  clockLabel,
  currentPeriod,
  type BoardClassDay,
  type BoardPeriodCell,
} from '../data/boards';
import { useBoardData } from '../data/useBoardData';
import type { RootStackParamList } from '../navigation/types';
import { radius, spacing, typography, useColors, type Palette } from '../theme';

type GradeFilter = 'all' | 1 | 2 | 3;

/**
 * 학교 현관·복도 TV용 보드 — `/board/classes`
 *
 * 지나가는 학생이 3초 안에 자기 반을 찾도록 학년 탭 + 반별 카드로 보여 준다.
 *  - 학년 필터(전체 / 1·2·3학년) — 전체일 때 1학년 1~2반, 2학년 1~3반, 3학년 1~2반
 *  - 반별 카드: 담임 · 1~7교시 과목·교사·교실 + 보강·결강·단축·특별실 색상 강조
 *  - 상단에 날짜·현재 교시·오늘 변경 건수
 */
export default function BoardClassesScreen() {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const now = useBoardClock();
  const board = useBoardData(now);
  const day = board.day;
  const current = currentPeriod(day, now);
  const [grade, setGrade] = useState<GradeFilter>('all');

  const classes = grade === 'all' ? day.classes : day.classes.filter((item) => item.classInfo.grade === grade);

  /**
   * 1440px에서 4장, 좁아지면 3·2·1장.
   * flexWrap과 `width: '25%'` 조합은 gap 때문에 4장이 한 줄에 안 들어가므로
   * 화면 폭에서 카드 폭(px)을 직접 계산한다.
   */
  const columns = width >= 1320 ? 4 : width >= 980 ? 3 : width >= 680 ? 2 : 1;
  const cardWidth = Math.max(
    250,
    Math.floor((width - spacing.s24 * 2 - spacing.s12 * (columns - 1)) / columns),
  );

  /**
   * 교시 줄 높이 — 화면 높이에 맞춰 늘려 1440×900·1920×1080 TV에서 스크롤 없이 채운다.
   *  - 116 = 카드 머리(반 이름·담임) + 안쪽 여백 + 줄 사이 간격
   *  - 215 = 보드 머리·학년 탭·아래 안내가 쓰는 높이 (1440×900 실측)
   *  - 카드가 한 줄뿐인 학년 필터에서는 더 크게 잡아도 되므로 rows로 나눈다
   */
  const rows = Math.max(1, Math.ceil(classes.length / columns));
  const cardChrome = 215 + spacing.s12 * (rows - 1);
  const cardBudget = (height - 20 - cardChrome) / rows;
  /** 그날 실제 교시 수 (월·수·금 6, 화·목 7) — 줄 높이를 교시 수로 나눈다 */
  const periodsToday = day.classes[0]?.periods.length ?? 6;
  const periodHeight = Math.round(Math.min(44, Math.max(28, (cardBudget - 116) / Math.max(1, periodsToday))));

  /** 마지막 줄이 덜 찼으면(예: 7개 반 = 4+3) 그 줄 카드를 넓혀 빈 칸을 없앤다 */
  const lastRowCount = ((classes.length - 1 + columns) % columns) + 1;
  const lastRowStart = classes.length - lastRowCount;
  const lastRowWidth = Math.max(
    250,
    Math.floor((width - spacing.s24 * 2 - spacing.s12 * (lastRowCount - 1)) / lastRowCount),
  );

  return (
    <View style={s.root}>
      <GradientBackdrop />
      <ScrollView
        contentContainerStyle={[
          s.page,
          { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <BoardHeader
          icon="easel-outline"
          kicker="동해온 · 현관 TV 보드"
          title="오늘 전 학년·반별 시간표"
          caption={`${boardSchool.name} · ${boardSchool.region} · 보강·결강·특별실 표시`}
          day={day}
          now={now}
          current={current}
          stats={[
            { label: '학반', value: `${day.classes.length}개` },
            { label: '변경', value: `${day.changeCount}건` },
          ]}
          right={
            <Pressable
              onPress={() => navigation.navigate('BoardTeachers')}
              accessibilityRole="button"
              accessibilityLabel="교사별 시간표 보드로 이동"
              style={({ pressed }) => [s.linkButton, pressed && s.pressed]}
            >
              <Ionicons name="tv-outline" size={16} color={c.blueOnSoft} />
              <Text style={s.linkText}>교무실 보드</Text>
            </Pressable>
          }
        />

        {/* 학년 필터 */}
        <View style={s.filterRow}>
          <View style={s.tabs} accessibilityRole="tablist" accessibilityLabel="학년 선택">
            {GRADE_TABS.map((tab) => {
              const active = tab.value === grade;
              const count = tab.value === 'all' ? day.classes.length : day.classes.filter((item) => item.classInfo.grade === tab.value).length;
              return (
                <Pressable
                  key={String(tab.value)}
                  onPress={() => setGrade(tab.value)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${tab.label} ${count}개 반`}
                  style={({ pressed }) => [s.tab, active && s.tabActive, pressed && s.pressed]}
                >
                  <Text style={[s.tabText, active && s.tabTextActive]}>{tab.label}</Text>
                  <Text style={[s.tabCount, active && s.tabTextActive]}>{count}</Text>
                </Pressable>
              );
            })}
          </View>
          <ChangeLegend />
        </View>

        <View style={s.grid}>
          {classes.length === 0 ? (
            <View style={s.emptyBox}>
              <Text style={s.emptyText}>
                {board.loading
                  ? '학반 정보를 불러오는 중…'
                  : '보여 줄 학반이 없어요. 관리자가 학기·반을 설정하고 담임을 배정하면 여기에 보여요.'}
              </Text>
            </View>
          ) : null}
          {classes.map((classDay, index) => (
            <View
              key={classDay.classInfo.id}
              style={{ width: index >= lastRowStart ? lastRowWidth : cardWidth }}
            >
              <ClassCard classDay={classDay} current={current} periodHeight={periodHeight} />
            </View>
          ))}
        </View>

        <View style={s.footRow}>
          <Text style={s.footText}>
            지금 {current ? `${current}교시` : '수업 시간 아님'} · 오늘 {periodsToday}교시까지 (화·목은
            7교시) · 변경된 칸은 색으로 표시돼요
          </Text>
          <BoardFooterNote live={board.live} note={board.error ? `오류: ${board.error}` : board.note} />
        </View>
      </ScrollView>
    </View>
  );
}

const GRADE_TABS: { value: GradeFilter; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 1, label: '1학년' },
  { value: 2, label: '2학년' },
  { value: 3, label: '3학년' },
];

function ClassCard({
  classDay,
  current,
  periodHeight,
}: {
  classDay: BoardClassDay;
  current: number | null;
  periodHeight: number;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <Card style={[s.classCard, classDay.changeCount > 0 ? s.classCardChanged : null]}>
      <View style={s.cardHeader}>
        <View style={s.cardHeaderText}>
          <View style={s.classTitleRow}>
            <Text style={s.classTitle}>{classDay.classInfo.label}</Text>
            {classDay.changeCount > 0 ? (
              <Pill label={`변경 ${classDay.changeCount}`} tone="orange" solid />
            ) : (
              <Pill label="변경 없음" tone="gray" />
            )}
          </View>
          <Text style={s.classMeta}>담임 {classDay.homeroomName}</Text>
        </View>
        <View style={s.classMark}>
          <Text style={s.classMarkText}>{classDay.classInfo.shortLabel}</Text>
        </View>
      </View>

      <View style={s.periods}>
        {classDay.periods.map((cell) => (
          <PeriodRow
            key={`${classDay.classInfo.id}-${cell.period}`}
            cell={cell}
            live={cell.period === current}
            minHeight={periodHeight}
          />
        ))}
      </View>
    </Card>
  );
}

function PeriodRow({ cell, live, minHeight }: { cell: BoardPeriodCell; live: boolean; minHeight: number }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const kind = cell.change?.kind;
  const canceled = kind === '결강';

  return (
    <View
      style={[
        s.periodRow,
        { minHeight },
        live && s.periodRowLive,
        kind ? { backgroundColor: changeSoft(c, kind) } : null,
      ]}
      accessible
      accessibilityLabel={
        cell.hasClass
          ? `${cell.period}교시 ${cell.subject} ${cell.teacherName ?? ''}${kind ? ` (${kind})` : ''}`
          : `${cell.period}교시 수업 없음`
      }
    >
      <View style={[s.periodNo, live && s.periodNoLive]}>
        <Text style={[s.periodNoText, live && s.periodNoTextLive]}>{cell.period}</Text>
      </View>

      <View style={s.periodBody}>
        <Text
          style={[s.periodSubject, kind ? { color: changeInk(c, kind) } : null]}
          numberOfLines={1}
        >
          {canceled
            ? `${cell.change?.originalSubject} 결강`
            : cell.hasClass || cell.subject === '수업 정보 없음'
              ? cell.subject
              : '수업 없음'}
        </Text>
        <Text style={s.periodMeta} numberOfLines={1}>
          {canceled
            ? cell.change?.reason ?? '수업 없음'
            : cell.hasClass
              ? `${cell.teacherName ?? ''} · ${cell.room ?? ''}`
              : '—'}
        </Text>
      </View>

      <View style={s.periodRight}>
        {kind ? (
          <Pill label={kind} tone={changeTone(kind)} />
        ) : (
          <Text style={s.periodTime}>
            {clockLabel(cell.start).replace('오전 ', '').replace('오후 ', '')}
          </Text>
        )}
      </View>
    </View>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.backdrop[0] },
    page: { paddingHorizontal: spacing.s24, gap: spacing.s12, minHeight: '100%' },

    linkButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      minHeight: 36,
      paddingHorizontal: spacing.s12,
      borderRadius: radius.pill,
      backgroundColor: c.blueSoft,
    },
    linkText: { ...typography.footnote, fontWeight: '600', color: c.blueOnSoft },
    pressed: { opacity: 0.72 },

    filterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      flexWrap: 'wrap',
    },
    tabs: {
      flexDirection: 'row',
      gap: spacing.xs,
      backgroundColor: c.inputFill,
      borderRadius: radius.pill,
      padding: 4,
    },
    tab: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      minHeight: 38,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.pill,
    },
    tabActive: { backgroundColor: c.card },
    tabText: { ...typography.subhead, fontWeight: '600', color: c.secondaryText },
    tabTextActive: { color: c.blueOnSoft },
    tabCount: { ...typography.caption, color: c.secondaryText },

    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.s12, alignItems: 'stretch' },
    emptyBox: { flex: 1, minHeight: 160, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
    emptyText: { ...typography.subhead, color: c.secondaryText, textAlign: 'center' },

    classCard: { padding: spacing.s12, gap: spacing.sm, borderWidth: StyleSheet.hairlineWidth, borderColor: c.glassBorder },
    classCardChanged: { borderColor: c.orange, borderWidth: 1 },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    cardHeaderText: { flex: 1, gap: 2 },
    classTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
    classTitle: { ...typography.headline, color: c.text },
    classMeta: { ...typography.caption, color: c.secondaryText },
    classMark: {
      width: 38,
      height: 38,
      borderRadius: radius.sm,
      backgroundColor: c.blueSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    classMarkText: { ...typography.subhead, fontWeight: '700', color: c.blueOnSoft },

    periods: { gap: 3 },
    periodRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 30,
      paddingHorizontal: spacing.sm,
      paddingVertical: 2,
      borderRadius: radius.sm,
      backgroundColor: c.glassRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.hairline,
    },
    periodRowLive: { borderColor: c.blue, borderWidth: 1 },
    periodNo: {
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: c.inputFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    periodNoLive: { backgroundColor: c.blueSolid },
    periodNoText: { ...typography.captionBold, color: c.secondaryText },
    periodNoTextLive: { color: c.white },
    /* 한 줄에 과목(굵게) + 선생님·교실(작게)을 나란히 둔다 — 7개 반 × 7교시가
       1440×900 두 줄 안에 들어가야 현관 TV에서 스크롤 없이 보인다 */
    periodBody: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
    periodSubject: { ...typography.subhead, fontWeight: '700', color: c.text },
    periodMeta: { ...typography.caption2, color: c.secondaryText, flexShrink: 1 },
    periodRight: { minWidth: 46, alignItems: 'flex-end' },
    periodTime: { ...typography.caption2, color: c.tertiaryText },

    footRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      flexWrap: 'wrap',
      paddingHorizontal: spacing.xs,
    },
    footText: { ...typography.caption, color: c.secondaryText },
  });
}
