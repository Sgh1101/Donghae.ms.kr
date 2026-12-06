import React, { useMemo } from 'react';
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
  clockText,
  useBoardClock,
} from '../components/BoardKit';
import {
  boardSchool,
  clockLabel,
  currentPeriod,
  type BoardTeacherCell,
} from '../data/boards';
import { useBoardData } from '../data/useBoardData';
import type { RootStackParamList } from '../navigation/types';
import { radius, spacing, typography, useColors, type Palette } from '../theme';

/** 칸 폭이 좁아 긴 과목명은 짧게 쓴다 (교무실 보드 1칸 ≈ 100px) */
const SHORT_SUBJECT: Record<string, string> = {
  '기술·가정': '기술',
};

/**
 * 교무실 PC·모니터용 보드 — `/board/teachers`
 *
 * 교무실에 띄워 놓는 화면이라 1440×900에서 스크롤 없이 다음을 한눈에 보여 준다.
 *  - 오늘 날짜·요일·현재 교시·오늘 변경 건수 (20초마다 갱신)
 *  - 교사별 행 × 1~7교시 열 — 그 교시에 어느 반의 무슨 수업인지
 *  - 보강·결강·단축·특별실은 유형 색으로 칸 전체를 강조
 *  - 오른쪽에 오늘 변경 요약(시간·반·사유)과 범례
 *
 * Supabase Realtime 연결 전이므로 값은 `src/data/boards.ts`의 미리보기 데이터다.
 */
export default function BoardTeachersScreen() {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const now = useBoardClock();
  const board = useBoardData(now);
  const day = board.day;
  const current = currentPeriod(day, now);

  const periodTimes = day.classes[0]?.periods ?? [];

  /**
   * 교사 줄 높이 — 화면 높이에 맞춰 늘려 1440×900·1920×1080 TV에서 스크롤 없이 채운다.
   * 250 = 보드 머리·표 머리·아래 안내·여백 (실측), 9 = 교사 수
   */
  const rowHeight = Math.round(
    Math.min(88, Math.max(56, (height - 250) / Math.max(1, day.teachers.length))),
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
          icon="tv"
          kicker="동해온 교사용 · 교무실 보드"
          title="오늘 교사별 전체 시간표"
          caption={`${boardSchool.name} · ${boardSchool.region} · 보강·결강 한눈에`}
          day={day}
          now={now}
          current={current}
          stats={[
            { label: '변경', value: `${day.changeCount}건` },
            { label: '수업 교사', value: `${day.teachingTeacherCount}명` },
          ]}
          right={
            <Pressable
              onPress={() => navigation.navigate('BoardClasses')}
              accessibilityRole="button"
              accessibilityLabel="학반 시간표 보드로 이동"
              style={({ pressed }) => [s.linkButton, pressed && s.pressed]}
            >
              <Ionicons name="grid-outline" size={16} color={c.blueOnSoft} />
              <Text style={s.linkText}>학반 보드</Text>
            </Pressable>
          }
        />

        <View style={s.body}>
          <Card style={s.matrixCard}>
            <View style={s.matrixHeadRow}>
              <View style={s.teacherHead}>
                <Text style={s.headTitle}>교사</Text>
                <Text style={s.headSub}>담임 · 과목</Text>
              </View>
              {periodTimes.map((period) => {
                const live = period.period === current;
                return (
                  <View key={period.period} style={[s.periodHead, live && s.periodHeadLive]}>
                    <Text style={[s.headTitle, live && s.headTitleLive]}>{period.period}교시</Text>
                    <Text style={[s.headSub, live && s.headTitleLive]}>{period.start}</Text>
                  </View>
                );
              })}
            </View>

            {day.teachers.length === 0 ? (
              <View style={s.emptyRow}>
                <Text style={s.emptyText}>
                  {board.loading
                    ? '교사 명단을 불러오는 중…'
                    : '보여 줄 교사 명단이 없어요. 교사 계정을 승인하고 담당 반을 배정해 주세요.'}
                </Text>
              </View>
            ) : null}

            {day.teachers.map((row) => (
              <View key={row.teacher.id} style={[s.teacherRow, { minHeight: rowHeight }]}>
                <View style={s.teacherCell}>
                  <Text style={s.teacherName} numberOfLines={1}>
                    {row.teacher.name}
                  </Text>
                  <View style={s.teacherMetaRow}>
                    <Text style={s.teacherMeta} numberOfLines={1}>
                      {row.teacher.subjectLabel}
                    </Text>
                    {row.homeroomLabel ? (
                      <Text style={s.homeroomBadge}>담임 {row.homeroomLabel.replace('학년 ', '-').replace('반', '')}</Text>
                    ) : (
                      <Text style={s.teacherMeta}>교과 전담</Text>
                    )}
                  </View>
                </View>

                {row.cells.map((cell) => (
                  <TeacherCell key={`${row.teacher.id}-${cell.period}`} cell={cell} live={cell.period === current} />
                ))}
              </View>
            ))}

            <View style={s.matrixFoot}>
              <Text style={s.matrixFootText}>
                한 칸 = 그 교시에 그 선생님이 가르는 반 · 과목 · 교실. 빈 칸(—)은 공강이에요.
              </Text>
              <Text style={s.matrixFootText}>
                {day.dateLabel} 기준 · {day.isToday ? '오늘' : '다음 수업일'} · 변경 {day.changeCount}건
              </Text>
            </View>
          </Card>

          <View style={s.side}>
            <Card style={s.sideCard}>
              <View style={s.sideHeader}>
                <Text style={s.sideTitle}>오늘의 변경</Text>
                <Pill label={`${day.changeCount}건`} tone="orange" solid />
              </View>
              <Text style={s.sideSub}>등록 즉시 이 보드와 학생 앱 시간표에 반영돼요.</Text>

              {day.changes.length === 0 ? (
                <Text style={s.changeEmpty}>
                  {board.loading ? '오늘 변경을 불러오는 중…' : '오늘 등록된 변경이 없어요.'}
                </Text>
              ) : null}

              {day.changes.map((change) => (
                <View key={change.id} style={s.changeRow}>
                  <View style={s.changeTime}>
                    <Text style={[s.changePeriod, { color: changeInk(c, change.kind) }]}>
                      {change.period}교시
                    </Text>
                    <Text style={s.changeClock}>{clockLabel(periodTimes[change.period - 1]?.start ?? '')}</Text>
                  </View>
                  <View style={s.changeText}>
                    <Text style={s.changeClass} numberOfLines={1}>
                      {change.classLabel} · {change.subjectLabel}
                    </Text>
                    <Text style={s.changeReason} numberOfLines={1}>
                      {change.reason}
                    </Text>
                  </View>
                  <Pill label={change.kind} tone={changeTone(change.kind)} />
                </View>
              ))}

              <View style={s.sideDivider} />
              <ChangeLegend compact />
            </Card>

            <Card style={s.sideCard}>
              <Text style={s.sideTitle}>보드 상태</Text>
              <View style={s.statusRow}>
                <Ionicons name="time-outline" size={16} color={c.secondaryText} />
                <Text style={s.statusText}>현재 시각 {clockText(now)} · 기준 {day.shortDateLabel}</Text>
              </View>
              <View style={s.statusRow}>
                <Ionicons name="school-outline" size={16} color={c.secondaryText} />
                <Text style={s.statusText}>
                  {day.classes.length}개 반 · 교사 {day.teachers.length}명 · {periodTimes.length}교시
                  {periodTimes.length === 7 ? ' (화·목)' : ''}
                </Text>
              </View>
              <View style={s.statusRow}>
                <Ionicons
                  name={board.live ? 'flash-outline' : 'cloud-offline-outline'}
                  size={16}
                  color={board.live ? c.blue : c.secondaryText}
                />
                <Text style={s.statusText}>
                  {board.live ? '실시간 · Supabase 반·교사·오늘 변경' : '미리보기 · 교사 로그인 후 실시간'}
                </Text>
              </View>
              <BoardFooterNote live={board.live} note={board.error ? `오류: ${board.error}` : board.note} />
            </Card>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function TeacherCell({ cell, live }: { cell: BoardTeacherCell; live: boolean }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const kind = cell.change?.kind;
  const canceled = kind === '결강';

  return (
    <View
      style={[
        s.cell,
        live && s.cellLive,
        kind ? { backgroundColor: changeSoft(c, kind) } : null,
        canceled && s.cellCanceled,
      ]}
      accessible
      accessibilityLabel={
        cell.hasClass
          ? `${cell.period}교시 ${cell.classLabel} ${cell.subject}${kind ? ` (${kind})` : ''}`
          : `${cell.period}교시 공강`
      }
    >
      {kind === '결강' ? (
        <>
          <Text style={[s.cellMain, { color: changeInk(c, kind) }]} numberOfLines={1}>
            {cell.classShortLabel} 결강
          </Text>
          <Text style={s.cellSub} numberOfLines={1}>
            {cell.change?.originalSubject} 수업 없음
          </Text>
        </>
      ) : cell.hasClass ? (
        <>
          <Text style={[s.cellMain, kind ? { color: changeInk(c, kind) } : null]} numberOfLines={1}>
            {cell.classShortLabel} {SHORT_SUBJECT[cell.subject] ?? cell.subject}
          </Text>
          <Text style={s.cellSub} numberOfLines={1}>
            {kind ?? cell.room ?? ''}
          </Text>
        </>
      ) : (
        <Text style={s.cellFree}>—</Text>
      )}
    </View>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.backdrop[0] },
    page: { paddingHorizontal: spacing.s24, gap: spacing.md, minHeight: '100%' },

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

    body: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
    matrixCard: { flex: 1, minWidth: 0, padding: spacing.s12 },
    matrixHeadRow: { flexDirection: 'row', alignItems: 'stretch', gap: 2, paddingBottom: spacing.xs },
    teacherHead: {
      width: 190,
      paddingHorizontal: spacing.s12,
      paddingVertical: spacing.xs,
      justifyContent: 'flex-end',
      gap: 1,
    },
    periodHead: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      gap: 1,
    },
    periodHeadLive: { backgroundColor: c.blueSoft },
    headTitle: { ...typography.footnote, fontWeight: '700', color: c.text },
    headTitleLive: { color: c.blueOnSoft },
    headSub: { ...typography.caption2, color: c.secondaryText },

    teacherRow: { flexDirection: 'row', alignItems: 'stretch', gap: 2, minHeight: 68 },
    teacherCell: {
      width: 190,
      justifyContent: 'center',
      gap: 2,
      paddingHorizontal: spacing.s12,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      backgroundColor: c.inputFill,
    },
    teacherName: { ...typography.headline, color: c.text },
    teacherMetaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    teacherMeta: { ...typography.caption, color: c.secondaryText },
    homeroomBadge: { ...typography.caption2, fontWeight: '700', color: c.orangeOnSoft },

    cell: {
      flex: 1,
      minWidth: 0,
      justifyContent: 'center',
      gap: 2,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      backgroundColor: c.glassRaised,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.hairline,
    },
    cellLive: { borderColor: c.blue, borderWidth: 1 },
    cellCanceled: { borderStyle: 'dashed' },
    cellMain: { ...typography.callout, fontWeight: '700', color: c.text },
    cellSub: { ...typography.caption, color: c.secondaryText },
    cellFree: { ...typography.subhead, color: c.tertiaryText, textAlign: 'center' },

    matrixFoot: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingHorizontal: spacing.s12,
      paddingTop: spacing.sm,
      flexWrap: 'wrap',
    },
    matrixFootText: { ...typography.caption, color: c.secondaryText },

    side: { width: 372, gap: spacing.sm },
    sideCard: { padding: spacing.md, gap: spacing.sm },
    sideHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    sideTitle: { ...typography.headline, color: c.text },
    sideSub: { ...typography.caption, color: c.secondaryText },
    changeEmpty: { ...typography.footnote, color: c.secondaryText, paddingVertical: spacing.sm },
    changeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.separator,
    },
    changeTime: { width: 66, gap: 1 },
    changePeriod: { ...typography.footnote, fontWeight: '700' },
    changeClock: { ...typography.caption2, color: c.secondaryText },
    changeText: { flex: 1, minWidth: 0, gap: 1 },
    changeClass: { ...typography.subhead, fontWeight: '600', color: c.text },
    changeReason: { ...typography.caption, color: c.secondaryText },
    sideDivider: { height: StyleSheet.hairlineWidth, backgroundColor: c.separator, marginVertical: spacing.xs },
    statusRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    emptyRow: { paddingVertical: spacing.s24, paddingHorizontal: spacing.md },
    emptyText: { ...typography.subhead, color: c.secondaryText, textAlign: 'center' },
    statusText: { ...typography.footnote, color: c.secondaryText, flex: 1 },
  });
}
