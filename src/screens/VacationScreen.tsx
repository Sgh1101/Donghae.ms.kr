import React, { useMemo } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Card from '../components/Card';
import CheckRow from '../components/CheckRow';
import Pill from '../components/Pill';
import ProgressBar from '../components/ProgressBar';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { tasksOf, winterVacation } from '../data/vacation';
import { useVacationChecklist } from '../data/useVacationChecklist';
import type { RootStackParamList } from '../navigation/types';
import { iconSize, radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import { formatDeadlineLabel, daysUntilDate } from '../utils/deadline';
import { toISODate } from '../utils/timetable';

type Props = NativeStackScreenProps<RootStackParamList, 'Vacation'>;

/** 오늘 기준 방학 단계 — 방학 전 / 방학 중 / 개학 후 */
function vacationPhase(iso: string): 'before' | 'during' | 'after' {
  if (iso < winterVacation.start) return 'before';
  if (iso >= winterVacation.openingDay) return 'after';
  return 'during';
}

/**
 * 방학 준비 — `/vacation`
 *
 * 조사보고 P5: 작년 겨울방학 공지의 조회수가 386·401회로 서식 다음으로 높았다. 학생이 실제로 찾는 것은
 * **"방학 과제를 뭘 언제까지 해야 하는지"와 "언제 개학하는지"** 다. 학교 게시판은 과제를 한 글에 모아
 * 두지만 체크·진행률이 없어 스스로 확인하기 어렵다.
 *
 * - 개학 D-day와 방학식(종업식) D-day를 맨 위에 둔다.
 * - 과제·생활 항목을 체크하면 기기(AsyncStorage)에 저장되고 진행률이 갱신된다.
 * - 실제 과제는 학급마다 다르므로 "선생님 공지를 기준으로" 안내를 함께 둔다.
 */
export default function VacationScreen({ navigation }: Props) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const { isChecked, toggle, reset, loading } = useVacationChecklist();

  const now = new Date();
  const today = toISODate(now);
  const phase = vacationPhase(today);
  const openingDays = daysUntilDate(winterVacation.openingDay, now);
  const closingDays = daysUntilDate(winterVacation.closingDay, now);

  const assignments = tasksOf('과제');
  const habits = tasksOf('생활');
  const assignmentDone = assignments.filter((task) => isChecked(task.id)).length;
  const habitDone = habits.filter((task) => isChecked(task.id)).length;
  const totalDone = assignmentDone + habitDone;
  const totalCount = assignments.length + habits.length;

  const confirmReset = () => {
    Alert.alert('체크를 모두 지울까요?', '방학 과제·생활 체크가 이 기기에서 사라져요.', [
      { text: '취소', style: 'cancel' },
      { text: '모두 지우기', style: 'destructive', onPress: reset },
    ]);
  };

  return (
    <Screen
      title="방학 준비"
      subtitle="겨울방학 과제 · 생활 · 개학 D-day"
      right={
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="이전 화면으로 돌아가기"
          hitSlop={touch.hitSlop}
          style={({ pressed }) => [s.headerButton, pressed && s.pressed]}
        >
          <Ionicons name="chevron-back" size={iconSize.footnote} color={c.blue} />
          <Text style={s.headerButtonText}>뒤로</Text>
        </Pressable>
      }
    >
      {/* 개학 D-day */}
      <Card>
        <View style={s.heroTop}>
          <Pill label="겨울방학" tone="blue" />
          <Pill label={winterVacation.verified ? '학사일정 기준' : '선생님 확인 전'} tone="gray" />
          <Text style={s.heroRange}>
            {formatDeadlineLabel(winterVacation.start).replace(/\\s*\\(.*\\)/, '')} ~{' '}
            {formatDeadlineLabel(winterVacation.end).replace(/\\s*\\(.*\\)/, '')}
          </Text>
        </View>

        {phase === 'after' ? (
          <>
            <Text style={s.heroNumber}>개학</Text>
            <Text style={s.heroTitle}>새 학년이 시작됐어요</Text>
            <Text style={s.heroSub}>{formatDeadlineLabel(winterVacation.openingDay)} 시업식</Text>
          </>
        ) : (
          <>
            <Text style={s.heroNumber}>D-{Math.max(openingDays, 0)}</Text>
            <Text style={s.heroTitle}>개학까지</Text>
            <Text style={s.heroSub}>
              {formatDeadlineLabel(winterVacation.openingDay)} 시업식
              {phase === 'before'
                ? ` · 방학식 ${closingDays >= 0 ? `D-${closingDays}` : '지남'}`
                : ' · 방학 중'}
            </Text>
          </>
        )}

        <View style={s.heroProgress}>
          <View style={s.progressLabelRow}>
            <Text style={s.progressLabel}>내 체크</Text>
            <Text style={s.progressValue}>
              {totalDone} / {totalCount} 완료
            </Text>
          </View>
          <ProgressBar value={totalCount === 0 ? 0 : totalDone / totalCount} />
        </View>

        <Pressable
          onPress={confirmReset}
          accessibilityRole="button"
          accessibilityLabel="방학 체크 모두 지우기"
          hitSlop={touch.hitSlop}
          style={({ pressed }) => [s.resetButton, pressed && s.pressed]}
        >
          <Ionicons name="refresh-outline" size={iconSize.caption} color={c.secondaryText} />
          <Text style={s.resetText}>체크 초기화</Text>
        </Pressable>
      </Card>

      {/* 방학 과제 */}
      <SectionHeader
        title="방학 과제"
        caption={`${assignments.length}개 · ${assignmentDone}개 완료${loading ? ' · 불러오는 중' : ''}`}
      />
      <Card style={s.progressCard}>
        <ProgressBar value={assignments.length === 0 ? 0 : assignmentDone / assignments.length} />
      </Card>
      <Card padded={false} style={s.listCard}>
        {assignments.map((task, index) => (
          <View key={task.id} style={s.checkRowWrap}>
            <CheckRow
              title={task.title}
              subtitle={`${task.subject}${task.due ? ` · ${formatDeadlineLabel(task.due)} 제출` : ''}${
                task.note ? ` · ${task.note}` : ''
              }`}
              checked={isChecked(task.id)}
              onToggle={() => toggle(task.id)}
              isLast={index === assignments.length - 1}
              inset={spacing.md}
            />
          </View>
        ))}
      </Card>

      {/* 방학 생활 */}
      <SectionHeader
        title="방학 생활"
        caption={`${habits.length}개 · ${habitDone}개 지키는 중`}
      />
      <Card style={s.progressCard}>
        <ProgressBar value={habits.length === 0 ? 0 : habitDone / habits.length} />
      </Card>
      <Card padded={false} style={s.listCard}>
        {habits.map((task, index) => (
          <View key={task.id} style={s.checkRowWrap}>
            <CheckRow
              title={task.title}
              subtitle={`${task.subject}${task.note ? ` · ${task.note}` : ''}`}
              checked={isChecked(task.id)}
              onToggle={() => toggle(task.id)}
              isLast={index === habits.length - 1}
              inset={spacing.md}
            />
          </View>
        ))}
      </Card>

      <Card>
        <View style={s.noteRow}>
          <Ionicons name="information-circle-outline" size={iconSize.footnote} color={c.blue} />
          <Text style={s.noteText}>
            학급·학년마다 실제 과제와 제출일이 달라요. 선생님이 공지한 내용을 기준으로 확인해 주세요.
            체크는 이 기기에만 저장되고 친구·선생님께 보이지 않아요.
          </Text>
        </View>
        <Text style={s.sourceText}>{winterVacation.note}</Text>
      </Card>
    </Screen>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    headerButton: {
      minHeight: touch.min,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xxs,
      paddingHorizontal: spacing.xs,
    },
    headerButtonText: { ...typography.footnote, fontWeight: '600', color: c.blue },
    pressed: { opacity: 0.75 },
    heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.sm },
    heroRange: { ...typography.caption, color: c.secondaryText, marginLeft: 'auto' },
    heroNumber: {
      ...typography.largeTitle,
      color: c.blue,
      fontVariant: ['tabular-nums'],
      marginTop: spacing.xs,
    },
    heroTitle: { ...typography.headline, color: c.text, marginTop: 2 },
    heroSub: { ...typography.footnote, color: c.secondaryText, marginTop: spacing.xs },
    heroProgress: { marginTop: spacing.md, gap: spacing.xs },
    progressLabelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    progressLabel: { ...typography.footnote, fontWeight: '600', color: c.text },
    progressValue: { ...typography.footnote, color: c.secondaryText },
    resetButton: {
      minHeight: touch.min,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-end',
      gap: spacing.xxs,
      marginTop: spacing.xs,
    },
    resetText: { ...typography.caption, color: c.secondaryText },
    progressCard: { paddingVertical: spacing.s12 },
    listCard: { overflow: 'hidden', paddingVertical: 2 },
    checkRowWrap: { paddingHorizontal: spacing.md },
    noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
    noteText: { ...typography.footnote, color: c.secondaryText, flex: 1, lineHeight: 19 },
    sourceText: { ...typography.caption, color: c.tertiaryText, marginTop: spacing.sm, lineHeight: 16 },
  });
}
