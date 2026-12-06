import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import Card from '../components/Card';
import ConnectionBadge from '../components/ConnectionBadge';
import Pill from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { schoolProfile } from '../data/sample';
import { useMeals } from '../data/useMeals';
import { useNewsletterResponses } from '../data/useNewsletterResponses';
import { useAuth } from '../state/AuthProvider';
import { useContent } from '../state/ContentProvider';
import { useTimetable } from '../state/TimetableProvider';
import type { RootStackParamList } from '../navigation/types';
import { spacing, touch, typography, useColors, type Palette } from '../theme';
import { targetGradesLabel, targetGradesOf } from '../utils/audience';
import { daysUntilDate, deadlineInfo, formatDeadlineLabel } from '../utils/deadline';
import { addDays, formatDateLabel, toISODate } from '../utils/timetable';

/**
 * 학부모 홈 — 학부모 화면(`parent`)의 첫 탭
 *
 * 학부모는 학급 단톡(반 톡) 대신 **학교 공지 · 가정통신문(동의/제출) · 급식 ·
 * 시험 D-day**를 중심으로 본다. (회장님 지시: 학부모 뷰 분리)
 *
 * - 동의·제출이 필요한 가정통신문은 마감 D-day와 완료 여부를 맨 위에 모은다.
 * - 시험 D-day 카드를 누르면 `/exams`(시험 범위·수행평가)로 간다.
 */
export default function ParentHomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const { notices, newsletters, assignments, events, source } = useContent();
  const { grade } = useTimetable();
  const { isDone } = useNewsletterResponses();

  const now = new Date();
  const classLabel = auth.classLabel ?? schoolProfile.classLabel;

  // 시험 D-day — 학사일정에서 가장 가까운 시험
  const nextExam = useMemo(
    () =>
      events
        .filter((event) => event.kind === '시험')
        .map((event) => ({ ...event, days: daysUntilDate(event.date, now) }))
        .filter((event) => event.days >= 0)
        .sort((a, b) => a.days - b.days)[0] ?? null,
    [events, now.getDate(), now.getMonth(), now.getFullYear()],
  );

  // 학부모가 처리해야 할 가정통신문 — 동의/제출 필요 + 마감 순 (자녀 학년 대상만)
  const responseLetters = useMemo(
    () =>
      newsletters
        .filter((newsletter) => {
          if (!newsletter.requiresResponse) return false;
          const grades = targetGradesOf(newsletter);
          return grades.length === 0 || grade == null || grades.includes(grade);
        })
        .map((newsletter) => ({
          newsletter,
          done: isDone(newsletter.id),
          deadline: deadlineInfo(newsletter.responseDeadline, now),
        }))
        .sort((a, b) => {
          if (a.done !== b.done) return a.done ? 1 : -1;
          return (a.deadline?.days ?? 99) - (b.deadline?.days ?? 99);
        }),
    [newsletters, isDone, grade, now.getDate(), now.getMonth(), now.getFullYear()],
  );
  const needResponse = responseLetters.filter((item) => !item.done).length;

  // 학교 공지 — 신청 마감이 있는 글 + 최신 글 (자녀 학년 대상만)
  const deadlineNotices = useMemo(
    () =>
      notices
        .filter((notice) => {
          if (!notice.applyDeadline || daysUntilDate(notice.applyDeadline, now) < 0) return false;
          const grades = targetGradesOf(notice);
          return grades.length === 0 || grade == null || grades.includes(grade);
        })
        .sort((a, b) => (a.applyDeadline ?? '').localeCompare(b.applyDeadline ?? '')),
    [notices, grade, now.getDate(), now.getMonth(), now.getFullYear()],
  );

  // 오늘 급식
  const mealRange = useMemo(
    () => ({ from: toISODate(now), to: toISODate(addDays(now, 7)) }),
    [now.getDate(), now.getMonth(), now.getFullYear()],
  );
  const { meals } = useMeals(mealRange.from, mealRange.to);
  const todayMeal = meals.find((meal) => meal.date === toISODate(now)) ?? null;

  return (
    <Screen title="우리 학교" subtitle={`학부모 화면 · ${classLabel}`}>
      <ConnectionBadge />

      {/* 시험 D-day — 학부모가 가장 먼저 보는 카드 */}
      <Pressable
        onPress={() => navigation.navigate('Exams')}
        accessibilityRole="button"
        accessibilityLabel={`시험 D-day. ${nextExam ? `${nextExam.title} D-${nextExam.days}` : '예정된 시험 없음'}. 시험 범위 열기`}
        style={({ pressed }) => [styles.heroWrap, pressed && styles.pressed]}
      >
        <Card style={styles.heroCard}>
          <View style={styles.heroTop}>
            <Pill label="시험 D-day" tone="red" />
            <Text style={styles.heroDate}>
              {nextExam ? formatDeadlineLabel(nextExam.date) : '예정된 시험 없음'}
            </Text>
          </View>
          <Text style={styles.heroTitle}>{nextExam ? nextExam.title : '다가오는 시험이 없어요'}</Text>
          <View style={styles.heroRow}>
            <Text style={styles.heroDday}>{nextExam ? `D-${nextExam.days}` : '—'}</Text>
            <View style={styles.heroSide}>
              <Text style={styles.heroSideText}>시험 범위 · 수행평가 마감 · 하교 시각</Text>
              <Text style={styles.heroSideLink}>자세히 보기</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.tertiaryText} />
          </View>
        </Card>
      </Pressable>

      {/* 가정통신문 동의·제출 — 학부모가 실제로 해야 하는 일 */}
      <SectionHeader
        title="가정통신문 동의·제출"
        caption={needResponse > 0 ? `${needResponse}건 필요` : '처리할 동의·제출이 없어요'}
        actionLabel="전체 보기"
        onPressAction={() => navigation.navigate('Newsletters')}
      />
      <Card padded={false} style={styles.listCard}>
        {responseLetters.length === 0 ? (
          <Text style={styles.emptyText}>
            {source === 'server'
              ? '동의·제출이 필요한 가정통신문이 아직 없어요.'
              : '동의·제출이 필요한 가정통신문이 없어요.'}
          </Text>
        ) : null}
        {responseLetters.slice(0, 3).map((item, index) => (
          <Pressable
            key={item.newsletter.id}
            onPress={() =>
              navigation.navigate('NewsletterDetail', { newsletterId: item.newsletter.id })
            }
            accessibilityRole="button"
            accessibilityLabel={`${item.newsletter.title}, ${
              item.done ? '완료' : `${item.newsletter.responseKind ?? '동의'} 필요`
            }${item.deadline ? `, ${item.deadline.label}` : ''}`}
            style={({ pressed }) => [
              styles.listRow,
              index < Math.min(responseLetters.length, 3) - 1 && styles.divider,
              pressed && styles.rowPressed,
            ]}
          >
            <View style={styles.rowTop}>
              <Pill
                label={item.done ? '완료' : `${item.newsletter.responseKind ?? '동의'} 필요`}
                tone={item.done ? 'green' : 'orange'}
                solid={!item.done}
              />
              {item.deadline && !item.done ? (
                <Pill
                  label={item.deadline.label}
                  tone={item.deadline.days <= 1 ? 'red' : item.deadline.days <= 3 ? 'orange' : 'blue'}
                />
              ) : null}
              <Pill label={targetGradesLabel(targetGradesOf(item.newsletter))} tone="purple" />
            </View>
            <Text style={styles.rowTitle}>{item.newsletter.title}</Text>
            {item.newsletter.responseDeadline ? (
              <Text style={styles.rowSub}>
                회신 기한 {formatDeadlineLabel(item.newsletter.responseDeadline)}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </Card>

      {/* 학교 공지 — 신청 마감이 있는 글부터 */}
      <SectionHeader
        title="학교 공지"
        caption={deadlineNotices.length > 0 ? `신청 가능 ${deadlineNotices.length}건` : undefined}
        actionLabel="모두 보기"
        onPressAction={() => navigation.navigate('Notices')}
      />
      <Card padded={false} style={styles.listCard}>
        {deadlineNotices.length === 0 ? (
          <Text style={styles.emptyText}>지금은 신청·접수 중인 공지가 없어요.</Text>
        ) : null}
        {deadlineNotices.slice(0, 3).map((notice, index) => {
          const deadline = deadlineInfo(notice.applyDeadline, now);
          return (
            <Pressable
              key={notice.id}
              onPress={() => navigation.navigate('NoticeDetail', { noticeId: notice.id })}
              accessibilityRole="button"
              accessibilityLabel={`${notice.title}, 신청 마감 ${deadline?.label ?? ''}`}
              style={({ pressed }) => [
                styles.listRow,
                index < Math.min(deadlineNotices.length, 3) - 1 && styles.divider,
                pressed && styles.rowPressed,
              ]}
            >
              <View style={styles.rowTop}>
                <Pill label={notice.category} tone="blue" />
                {targetGradesOf(notice).length > 0 ? (
                  <Pill label={targetGradesLabel(targetGradesOf(notice))} tone="purple" />
                ) : null}
                {deadline ? (
                  <Pill
                    label={deadline.label}
                    tone={deadline.days <= 1 ? 'red' : deadline.days <= 3 ? 'orange' : 'blue'}
                  />
                ) : null}
              </View>
              <Text style={styles.rowTitle}>{notice.title}</Text>
              <Text style={styles.rowSub} numberOfLines={1}>
                {notice.summary}
              </Text>
            </Pressable>
          );
        })}
      </Card>

      {/* 급식 — 오늘 또는 다음 급식일 */}
      <SectionHeader
        title="오늘 급식"
        caption={todayMeal ? `${formatDateLabel(new Date(`${todayMeal.date}T00:00:00`))} · ${todayMeal.type}` : '오늘은 급식 없음'}
        actionLabel="주간 식단"
        onPressAction={() => navigation.navigate('Meals')}
      />
      <Pressable
        onPress={() => navigation.navigate('Meals')}
        accessibilityRole="button"
        accessibilityLabel="급식 주간 식단 열기"
        style={({ pressed }) => [pressed && styles.pressed]}
      >
        <Card>
          <Text style={styles.mealTitle}>{todayMeal ? todayMeal.dishes.slice(0, 5).join(' · ') : '오늘은 급식이 없어요.'}</Text>
          <Text style={styles.mealSub}>
            {todayMeal
              ? `${todayMeal.calories || '칼로리 정보 없음'} · 알레르기 ${todayMeal.allergens.join('·')}`
              : '주간 식단에서 다음 급식일을 확인할 수 있어요.'}
          </Text>
        </Card>
      </Pressable>

      {/* 학부모 화면 안내 — 반 톡이 보이지 않는 이유와 학생 화면 전환 */}
      <Card style={styles.noteCard}>
        <View style={styles.noteRow}>
          <Ionicons name="people-outline" size={18} color={c.secondaryText} />
          <Text style={styles.noteText}>
            학부모 화면에서는 학급 단톡(반 톡)과 우리 반 제출물 대신 학교 공지·가정통신문·급식·시험
            D-day를 보여 줘요. 학생 화면은 설정에서 볼 수 있어요.
          </Text>
        </View>
      </Card>
      <Text style={styles.footnote}>
        {source === 'server' ? '학부모 계정은 담임 선생님 승인 후 자녀의 반 자료를 봐요.' : '화면 미리보기 · 학부모 계정으로 가입하면 승인 후 자녀 반 자료가 열려요.'}
      </Text>
    </Screen>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    heroWrap: {
      marginTop: spacing.sm,
    },
    heroCard: {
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
    heroRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: spacing.s12,
      marginTop: spacing.sm,
    },
    heroDday: {
      ...typography.largeTitle,
      color: c.redOnSoft,
      fontVariant: ['tabular-nums'],
    },
    heroSide: {
      flex: 1,
      gap: 2,
      paddingBottom: 6,
    },
    heroSideText: {
      ...typography.footnote,
      color: c.secondaryText,
    },
    heroSideLink: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.blue,
    },
    listCard: {
      overflow: 'hidden',
    },
    emptyText: {
      ...typography.footnote,
      color: c.secondaryText,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
      lineHeight: 19,
    },
    listRow: {
      minHeight: touch.min,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.s12,
    },
    divider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    rowPressed: {
      backgroundColor: c.cardPressed,
    },
    rowTop: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.xs,
      marginBottom: spacing.xs,
    },
    rowTitle: {
      ...typography.body,
      fontWeight: '600',
      color: c.text,
    },
    rowSub: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: 2,
    },
    mealTitle: {
      ...typography.body,
      color: c.text,
      lineHeight: 23,
    },
    mealSub: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: spacing.sm,
    },
    noteCard: {
      marginTop: spacing.lg,
    },
    noteRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      alignItems: 'flex-start',
    },
    noteText: {
      ...typography.footnote,
      color: c.secondaryText,
      flex: 1,
      lineHeight: 20,
    },
    footnote: {
      ...typography.caption,
      color: c.secondaryText,
      textAlign: 'center',
      marginTop: spacing.md,
      lineHeight: 18,
    },
    pressed: {
      opacity: 0.75,
    },
  });
}
