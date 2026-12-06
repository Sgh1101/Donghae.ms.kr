import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import Card from '../components/Card';
import ConnectionBadge from '../components/ConnectionBadge';
import ListRow from '../components/ListRow';
import Pill from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { schoolProfile } from '../data/sample';
import { useAuth } from '../state/AuthProvider';
import { useContent } from '../state/ContentProvider';
import { useTimetable } from '../state/TimetableProvider';
import type { RootStackParamList } from '../navigation/types';
import { iconSize, spacing, touch, typography, useColors, type Palette } from '../theme';
import { daysUntilDate, formatDeadlineLabel } from '../utils/deadline';
import { resolveDayPlan } from '../utils/timetable';

/**
 * 시험 D-day — `/exams`
 *
 * 학부모 화면의 '시험 D-day' 탭이자, 학생 화면에서도 열 수 있는 전용 화면이다.
 *  - 가장 가까운 시험의 남은 날짜와 기간 중 일과(4교시·하교 시각)
 *  - 과목별 시험 범위
 *  - 수행평가·과제 마감 (D-day 순)
 *
 * 학사일정은 서버/샘플 `events`를, 시험 범위·수행평가는 `ContentProvider`를 쓴다.
 * 학부모는 자녀 반 자료를 읽기만 한다 (쓰기 버튼 없음).
 */
export default function ExamsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const { events, examScopes, assignments, source, loading } = useContent();
  const { dayOverrides, grade } = useTimetable();
  const now = new Date();

  const exams = useMemo(
    () =>
      events
        .filter((event) => event.kind === '시험')
        .map((event) => ({ ...event, days: daysUntilDate(event.date, now) }))
        .sort((a, b) => a.days - b.days),
    [events, now.getDate(), now.getMonth(), now.getFullYear()],
  );
  const nextExam = exams.find((exam) => exam.days >= 0) ?? null;
  const pastExam = exams.filter((exam) => exam.days < 0).slice(-1)[0] ?? null;
  const targetExam = nextExam ?? pastExam;

  // 시험 기간 일과 — 학사일정의 날짜별 교시 수(예: 기말고사 4교시)를 그대로 보여 준다
  const examDays = useMemo(() => {
    if (!targetExam) return [];
    const start = new Date(`${targetExam.date}T00:00:00`);
    return Array.from({ length: 3 }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index);
      const iso = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
        date.getDate(),
      ).padStart(2, '0')}`;
      const plan = resolveDayPlan(iso, { dayOverrides, grade });
      return { iso, plan };
    }).filter((day) => day.plan.lastPeriod > 0 || day.plan.reason);
  }, [targetExam, dayOverrides, grade, now.getDate(), now.getMonth()]);

  const sortedAssignments = useMemo(
    () =>
      [...assignments]
        .map((assignment) => ({ ...assignment, days: daysUntilDate(assignment.due, now) }))
        .sort((a, b) => a.days - b.days),
    [assignments, now.getDate(), now.getMonth(), now.getFullYear()],
  );

  const classLabel = auth.classLabel ?? schoolProfile.classLabel;

  return (
    <Screen
      title="시험 D-day"
      subtitle={`${classLabel} · 시험 범위와 수행평가`}
      right={
        navigation.canGoBack() ? (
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
        ) : undefined
      }
    >
      <ConnectionBadge />

      <Card style={s.heroCard}>
        {targetExam ? (
          <>
            <View style={s.heroTop}>
              <Pill label="시험" tone="red" />
              <Text style={s.heroDate}>{formatDeadlineLabel(targetExam.date)}</Text>
            </View>
            <Text style={s.heroTitle}>{targetExam.title}</Text>
            <Text style={targetExam.days >= 0 ? s.heroDday : s.heroPast}>
              {targetExam.days >= 0 ? `D-${targetExam.days}` : '지난 시험'}
            </Text>
            {examDays.length > 0 ? (
              <View style={s.dayList}>
                {examDays.map((day) => (
                  <View key={day.iso} style={s.dayRow}>
                    <Text style={s.dayDate}>
                      {Number(day.iso.slice(5, 7))}/{Number(day.iso.slice(8, 10))}
                    </Text>
                    <Text style={s.dayText} numberOfLines={1}>
                      {day.plan.lastPeriod > 0 ? `${day.plan.lastPeriod}교시까지` : '수업 없음'}
                      {day.plan.dismissal ? ` · 하교 ${day.plan.dismissal}` : ''}
                      {day.plan.reason ? ` · ${day.plan.reason}` : ''}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        ) : (
          <Text style={s.heroEmpty}>등록된 시험 일정이 없어요.</Text>
        )}
      </Card>

      <SectionHeader title="과목별 시험 범위" caption={`${examScopes.length}과목`} />
      <Card padded={false}>
        {examScopes.length === 0 ? (
          <Text style={s.emptyText}>
            {loading
              ? '시험 범위를 불러오는 중…'
              : source === 'server'
                ? '아직 등록된 시험 범위가 없어요. 선생님이 올리면 여기에 보여요.'
                : '시험 범위가 없어요.'}
          </Text>
        ) : null}
        {examScopes.map((scope, index) => (
          <ListRow
            key={scope.id}
            title={scope.subject}
            subtitle={scope.note ? `${scope.range} · ${scope.note}` : scope.range}
            isLast={index === examScopes.length - 1}
          />
        ))}
      </Card>

      <SectionHeader title="수행평가 · 과제 마감" caption="마감이 가까운 순서" />
      <Card padded={false}>
        {sortedAssignments.length === 0 ? (
          <Text style={s.emptyText}>
            {loading ? '수행평가를 불러오는 중…' : '등록된 수행평가·과제가 없어요.'}
          </Text>
        ) : null}
        {sortedAssignments.map((assignment, index) => (
          <View
            key={assignment.id}
            style={[s.assignmentRow, index < sortedAssignments.length - 1 && s.divider]}
          >
            <View style={s.assignmentText}>
              <View style={s.assignmentTop}>
                <Text style={s.assignmentSubject}>{assignment.subject}</Text>
                <Pill
                  label={assignment.kind}
                  tone={assignment.kind === '수행평가' ? 'purple' : 'gray'}
                />
              </View>
              <Text style={s.assignmentTitle}>{assignment.title}</Text>
              <Text style={s.assignmentDue}>
                마감 {formatDeadlineLabel(assignment.due)}
                {assignment.description ? ` · ${assignment.description}` : ''}
              </Text>
            </View>
            <Pill
              label={assignment.days < 0 ? '마감' : assignment.days === 0 ? 'D-DAY' : `D-${assignment.days}`}
              tone={assignment.days <= 1 ? 'red' : assignment.days <= 3 ? 'orange' : 'blue'}
            />
          </View>
        ))}
      </Card>

      <Text style={s.footnote}>
        학사일정·시험 범위는 학교가 등록한 자료를 그대로 보여 줘요. 시험 기간에는 4교시 후 하교하는
        날이 있어요(12:30 하교).
      </Text>
    </Screen>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    headerButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      minHeight: touch.min,
      paddingHorizontal: spacing.xs,
    },
    headerButtonText: {
      ...typography.footnote,
      color: c.blue,
    },
    heroCard: {
      marginTop: spacing.sm,
      gap: spacing.xs,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    heroDate: {
      ...typography.caption,
      color: c.secondaryText,
    },
    heroTitle: {
      ...typography.title2,
      color: c.text,
      marginTop: spacing.xs,
    },
    heroDday: {
      ...typography.largeTitle,
      color: c.redOnSoft,
      fontVariant: ['tabular-nums'],
      marginTop: spacing.xs,
    },
    heroPast: {
      ...typography.headline,
      color: c.secondaryText,
      marginTop: spacing.xs,
    },
    dayList: {
      marginTop: spacing.sm,
      gap: 6,
    },
    dayRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      alignItems: 'center',
    },
    dayDate: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.text,
      minWidth: 48,
      fontVariant: ['tabular-nums'],
    },
    dayText: {
      ...typography.footnote,
      color: c.secondaryText,
      flex: 1,
    },
    heroEmpty: {
      ...typography.body,
      color: c.secondaryText,
      paddingVertical: spacing.sm,
    },
    emptyText: {
      ...typography.footnote,
      color: c.secondaryText,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      lineHeight: 19,
    },
    assignmentRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.s12,
    },
    divider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    assignmentText: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    assignmentTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    assignmentSubject: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.secondaryText,
    },
    assignmentTitle: {
      ...typography.body,
      fontWeight: '600',
      color: c.text,
    },
    assignmentDue: {
      ...typography.caption,
      color: c.secondaryText,
    },
    footnote: {
      ...typography.caption,
      color: c.secondaryText,
      textAlign: 'center',
      marginTop: spacing.md,
      lineHeight: 18,
    },
    pressed: {
      opacity: 0.7,
    },
  });
}
