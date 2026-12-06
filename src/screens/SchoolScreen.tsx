import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';

import Card from '../components/Card';
import ConnectionBadge from '../components/ConnectionBadge';
import Glass from '../components/Glass';
import GradeFilter from '../components/GradeFilter';
import Pill, { type PillTone } from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import TodayChangesCard from '../components/TodayChangesCard';
import { schoolProfile } from '../data/sample';
import { winterVacation } from '../data/vacation';
import { describeAllergens, matchingAllergens } from '../data/allergens';
import { hasConflict, mealDishes, mealOn, nextMealAfter } from '../data/meals';
import { useAllergies } from '../data/useAllergies';
import { useMeals } from '../data/useMeals';
import { useNewsletterResponses } from '../data/useNewsletterResponses';
import { useAuth } from '../state/AuthProvider';
import { useContent } from '../state/ContentProvider';
import { useTimetable } from '../state/TimetableProvider';
import { spacing, touch, typography, useColors, type Palette } from '../theme';
import type { AcademicEventKind, NoticeCategory } from '../types';
import {
  NOTICE_GRADE_FILTERS,
  matchesGradeFilter,
  targetGradesLabel,
  targetGradesOf,
  type GradeFilterKey,
} from '../utils/audience';
import { daysUntilDate, deadlineInfo, formatDeadlineLabel, isOpenDeadline } from '../utils/deadline';
import { buildTodayChanges, type TodayChangeItem } from '../utils/todayChanges';
import { addDays, dayPlanSummary, formatDateLabel, toISODate } from '../utils/timetable';
import type { SchoolNavigationProp } from '../navigation/types';

const CATEGORY_TONE: Record<NoticeCategory, PillTone> = {
  학사: 'blue',
  행사: 'purple',
  안전: 'orange',
  일반: 'gray',
};

const EVENT_TONE: Record<AcademicEventKind, PillTone> = {
  시험: 'red',
  행사: 'purple',
  방학: 'green',
  기타: 'gray',
};

function showComingSoon(title: string) {
  Alert.alert(title, '상세 화면은 Phase 2에서 연결됩니다.');
}

export default function SchoolScreen() {
  const navigation = useNavigation<SchoolNavigationProp>();
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const { notices, newsletters, principalMessage, events, assignments, source, loading } = useContent();
  const { timetable, overrides, dayOverrides, grade } = useTimetable();
  const { isDone } = useNewsletterResponses();
  const recentNewsletters = newsletters.slice(0, 3);
  const now = new Date();

  // 대상 학년 필터 — 신청·접수 섹션과 학교 공지 목록에 함께 적용한다.
  const [noticeFilter, setNoticeFilter] = useState<GradeFilterKey>('all');
  const filteredNotices = useMemo(
    () => notices.filter((notice) => matchesGradeFilter(notice, noticeFilter)),
    [notices, noticeFilter],
  );
  const applyNotices = useMemo(
    () =>
      filteredNotices
        .filter((notice) => isOpenDeadline(notice.applyDeadline, now))
        .sort((a, b) => (a.applyDeadline ?? '').localeCompare(b.applyDeadline ?? '')),
    [filteredNotices, now.getDate(), now.getMonth(), now.getFullYear()],
  );
  const urgentApplyCount = applyNotices.filter((notice) => {
    const days = notice.applyDeadline ? daysUntilDate(notice.applyDeadline, now) : 99;
    return days <= 3;
  }).length;

  // 오늘 몇 교시까지 · 하교 시각 (주말·휴업일이면 다음 수업일)
  const daySummary = useMemo(
    () => dayPlanSummary(timetable, overrides, now, { dayOverrides, grade }),
    [timetable, overrides, dayOverrides, grade, now.getDate(), now.getMonth()],
  );
  const plan = daySummary.plan;

  /** '오늘 달라진 것' — 오늘 시간표 변경 + D-3 이내 마감(수행평가·신청·동의) */
  const todayChanges = useMemo(() => {
    const doneIds = newsletters.filter((newsletter) => isDone(newsletter.id)).map((newsletter) => newsletter.id);
    return buildTodayChanges({
      now,
      overrides,
      dayOverrides,
      grade,
      assignments,
      notices,
      newsletters,
      doneNewsletterIds: doneIds,
    });
  }, [overrides, dayOverrides, grade, assignments, notices, newsletters, isDone, now.getDate(), now.getMonth(), now.getFullYear()]);

  const openTodayChange = (item: TodayChangeItem) => {
    if (item.target === 'Timetable') navigation.navigate('Timetable');
    else if (item.target === 'Notices') navigation.navigate('Notices');
    else if (item.target === 'Newsletters') navigation.navigate('Newsletters');
    else navigation.navigate('Class');
  };

  // 급식 — 오늘과 다음 급식일(주말·휴일)까지 2주를 받아 둔다. 알레르기는 기기 저장값을 쓴다.
  const { mine } = useAllergies();
  const mealRange = useMemo(() => {
    const base = new Date();
    return { from: toISODate(base), to: toISODate(addDays(base, 14)) };
  }, [now.getDate(), now.getMonth(), now.getFullYear()]);
  const { meals, loading: mealLoading } = useMeals(mealRange.from, mealRange.to);
  const todayIso = toISODate(now);
  const todayMeal = useMemo(() => mealOn(meals, todayIso), [meals, todayIso]);
  const upcomingMeal = useMemo(() => nextMealAfter(meals, todayIso), [meals, todayIso]);
  const mealConflict = todayMeal ? hasConflict(todayMeal, mine) : false;

  return (
    <Screen title="우리 학교" subtitle={`${auth.school?.name ?? schoolProfile.name} · ${auth.school?.region ?? schoolProfile.region}`}>
      <ConnectionBadge />

      {/* 오늘 달라진 것 — 오늘 바뀐 시간표 + 마감 임박(D-3) 수행평가·신청·동의를 한 카드에 */}
      <TodayChangesCard changes={todayChanges} onPressItem={openTodayChange} />

      {/* 오늘 몇 교시까지 · 하교 시각 */}
      <Pressable
        onPress={() => navigation.navigate('Timetable')}
        accessibilityRole="button"
        accessibilityLabel={`${daySummary.label} ${plan.lastPeriod}교시까지, ${
          plan.dismissal ?? '수업 없음'
        }. 시간표 열기`}
        style={({ pressed }) => [styles.planWrap, pressed && styles.pressedCard]}
      >
        <Card style={styles.planCard}>
          <View style={styles.planRow}>
            <View style={styles.planIcon}>
              <Ionicons name="time-outline" size={20} color={c.blue} />
            </View>
            <View style={styles.planBody}>
              <Text style={styles.planTitle}>
                {daySummary.label} {plan.lastPeriod > 0 ? `${plan.lastPeriod}교시까지` : '수업 없음'}
              </Text>
              <Text style={styles.planSub} numberOfLines={1}>
                {plan.lastPeriod > 0
                  ? `하교 ${plan.dismissal} · 조회 ${plan.homeroom?.start ?? '08:30'}${
                      plan.reason ? ` · ${plan.reason}` : ''
                    }`
                  : plan.reason ?? '행사·휴업일이라 수업이 없어요'}
              </Text>
            </View>
            {!daySummary.isToday ? <Pill label="다음 수업일" tone="gray" /> : null}
            <Ionicons name="chevron-forward" size={18} color={c.tertiaryText} />
          </View>
        </Card>
      </Pressable>

      {/* 서식·출결 도우미 — 결석신고서·교외체험학습 마감 계산 (전용 화면 /forms) */}
      <Pressable
        onPress={() => navigation.navigate('Forms')}
        accessibilityRole="button"
        accessibilityLabel="서식·출결 도우미. 결석신고서와 교외체험학습 양식, 제출 마감 계산기 열기"
        style={({ pressed }) => [styles.planWrap, pressed && styles.pressedCard]}
      >
        <Card style={styles.planCard}>
          <View style={styles.planRow}>
            <View style={[styles.planIcon, { backgroundColor: c.purpleSoft }]}>
              <Ionicons name="document-text-outline" size={20} color={c.purpleOnSoft} />
            </View>
            <View style={styles.planBody}>
              <Text style={styles.planTitle}>서식 · 출결 도우미</Text>
              <Text style={styles.planSub} numberOfLines={1}>
                결석신고서 · 교외체험학습 · 3일 전 / 10일 마감 계산
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.tertiaryText} />
          </View>
        </Card>
      </Pressable>

      {/* 신청·접수 — 마감 D-day. 마감이 있는 공지만 모아 보여 준다 (마감 순). */}
      <SectionHeader
        title="신청·접수"
        caption={
          applyNotices.length > 0
            ? `신청 가능 ${applyNotices.length}건${urgentApplyCount > 0 ? ` · 마감 임박 ${urgentApplyCount}건` : ''}`
            : '마감이 남은 신청 공지가 없어요'
        }
        actionLabel="모두 보기"
        onPressAction={() => navigation.navigate('Notices')}
      />
      <Card padded={false} style={styles.noticeCard}>
        {applyNotices.length === 0 ? (
          <View style={styles.noticeEmpty}>
            <Text style={styles.noticeSummary}>
              신청 기간이 남은 공지가 없어요. 새 공지가 올라오면 마감과 함께 여기에 보여요.
            </Text>
          </View>
        ) : null}
        {applyNotices.slice(0, 3).map((notice, index) => {
          const deadline = deadlineInfo(notice.applyDeadline, now);
          const grades = targetGradesOf(notice);
          return (
            <Pressable
              key={notice.id}
              onPress={() => navigation.navigate('NoticeDetail', { noticeId: notice.id })}
              accessibilityRole="button"
              accessibilityLabel={`${notice.title}, 신청 마감 ${deadline?.label ?? ''}, ${targetGradesLabel(grades)} 대상`}
              style={({ pressed }) => [
                styles.noticeRow,
                index < Math.min(applyNotices.length, 3) - 1 && styles.noticeDivider,
                pressed && styles.cardPressed,
              ]}
            >
              <View style={styles.noticeTop}>
                <Pill label={notice.category} tone={CATEGORY_TONE[notice.category]} />
                <Pill label={targetGradesLabel(grades)} tone={grades.length > 0 ? 'purple' : 'gray'} />
                {deadline ? (
                  <Pill
                    label={deadline.label}
                    tone={deadline.days <= 1 ? 'red' : deadline.days <= 3 ? 'orange' : 'blue'}
                    solid={deadline.urgent}
                  />
                ) : null}
              </View>
              <Text style={styles.noticeTitle}>{notice.title}</Text>
              {notice.applyDeadline ? (
                <Text style={styles.applyMethod} numberOfLines={1}>
                  신청 마감 {formatDeadlineLabel(notice.applyDeadline)}
                  {notice.applyMethod ? ` · ${notice.applyMethod}` : ''}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </Card>

      {/* 방학 준비 — 방학 과제·생활 체크리스트와 개학 D-day (전용 화면 /vacation) */}
      <Pressable
        onPress={() => navigation.navigate('Vacation')}
        accessibilityRole="button"
        accessibilityLabel={`방학 준비. 겨울방학 과제 체크리스트와 개학 D-${
          daysUntilDate(winterVacation.openingDay, now)
        } 열기`}
        style={({ pressed }) => [styles.planWrap, pressed && styles.pressedCard]}
      >
        <Card style={styles.planCard}>
          <View style={styles.planRow}>
            <View style={[styles.planIcon, { backgroundColor: c.greenSoft }]}>
              <Ionicons name="sunny-outline" size={20} color={c.greenOnSoft} />
            </View>
            <View style={styles.planBody}>
              <Text style={styles.planTitle}>방학 준비</Text>
              <Text style={styles.planSub} numberOfLines={1}>
                겨울방학 과제 · 생활 체크리스트 · 개학 D-{Math.max(daysUntilDate(winterVacation.openingDay, now), 0)}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.tertiaryText} />
          </View>
        </Card>
      </Pressable>

      {/* 학교 생활 안내 — 부서 연락처·교내 공간·상벌점 (전용 화면 /guide) */}
      <Pressable
        onPress={() => navigation.navigate('Guide')}
        accessibilityRole="button"
        accessibilityLabel="학교 생활 안내. 부서 연락처, 교내 공간, 상벌점 기준 열기"
        style={({ pressed }) => [styles.planWrap, pressed && styles.pressedCard]}
      >
        <Card style={styles.planCard}>
          <View style={styles.planRow}>
            <View style={[styles.planIcon, { backgroundColor: c.orangeSoft }]}>
              <Ionicons name="information-circle-outline" size={20} color={c.orangeOnSoft} />
            </View>
            <View style={styles.planBody}>
              <Text style={styles.planTitle}>학교 생활 안내</Text>
              <Text style={styles.planSub} numberOfLines={1}>
                교무실·행정실 전화 · 보건실·Wee Class 위치 · 상벌점
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={c.tertiaryText} />
          </View>
        </Card>
      </Pressable>

      {/* 다가오는 학사일정 */}
      <View style={styles.ddayRow}>
        {events.map((event) => (
          <Pressable
            key={event.id}
            onPress={() => showComingSoon(event.title)}
            accessibilityRole="button"
            accessibilityLabel={`${event.title}, ${event.dday}일 남음`}
            style={({ pressed }) => [styles.ddayWrap, pressed && styles.pressedCard]}
          >
            <Glass style={styles.ddayCard} padded>
              <Pill label={event.kind} tone={EVENT_TONE[event.kind]} />
              <Text style={styles.ddayNumber}>D-{event.dday}</Text>
              <Text style={styles.ddayTitle} numberOfLines={2}>
                {event.title}
              </Text>
              <Text style={styles.ddayDate}>{event.date}</Text>
            </Glass>
          </Pressable>
        ))}
      </View>

      {/* 교장 선생님 말씀 — 등록된 말씀이 없으면 섹션 자체를 숨긴다 (빈 카드·안내 문구도 두지 않음) */}
      {principalMessage ? (
        <>
          <SectionHeader title="교장 선생님 말씀" caption={principalMessage.date} />
          <Card>
            <View style={styles.quoteRow}>
              <Ionicons name="chatbox-ellipses-outline" size={22} color={c.blue} />
              <Text style={styles.quoteTitle}>{principalMessage.title}</Text>
            </View>
            <Text style={styles.quoteBody}>{principalMessage.message}</Text>
            <Text style={styles.quoteAuthor}>— {principalMessage.author}</Text>
          </Card>
        </>
      ) : null}

      {/* 급식 — 오늘 또는 다음 급식일. 주간·월간 달력과 알레르기는 `/meals` */}
      <SectionHeader
        title="급식"
        caption={
          todayMeal
            ? `${formatDateLabel(new Date(`${todayMeal.date}T00:00:00`))} · ${todayMeal.type}`
            : '오늘은 급식 없음'
        }
        actionLabel="주간 식단"
        onPressAction={() => navigation.navigate('Meals')}
      />
      <Pressable
        onPress={() => navigation.navigate('Meals')}
        accessibilityRole="button"
        accessibilityLabel="급식. 이번 주 식단과 내 알레르기 표시 열기"
        style={({ pressed }) => [pressed && styles.pressedCard]}
      >
        <Card>
          {todayMeal ? (
            <>
              <View style={styles.mealHeader}>
                <View>
                  <Text style={styles.mealType}>{todayMeal.type}</Text>
                  <Text style={styles.mealCalories}>
                    {todayMeal.calories || '칼로리 정보 없음'}
                  </Text>
                </View>
                {mealConflict ? (
                  <Pill label="⚠ 내 알레르기" tone="red" />
                ) : (
                  <Pill label="오늘" tone="blue" solid />
                )}
              </View>
              <View style={styles.mealList}>
                {mealDishes(todayMeal)
                  .slice(0, 5)
                  .map((dish) => {
                    const warned = matchingAllergens(dish.allergens, mine);
                    return (
                      <View
                        key={`${todayMeal.date}-${dish.name}`}
                        style={[styles.mealItem, warned.length > 0 && styles.mealItemWarned]}
                      >
                        <View
                          style={[styles.mealDot, warned.length > 0 && { backgroundColor: c.red }]}
                        />
                        <Text
                          style={[styles.mealDish, warned.length > 0 && { color: c.redOnSoft }]}
                          numberOfLines={1}
                        >
                          {dish.name}
                          {warned.length > 0 ? `  ⚠ ${describeAllergens(warned)}` : ''}
                        </Text>
                      </View>
                    );
                  })}
              </View>
              <Text style={styles.allergen}>
                {mealDishes(todayMeal).length > 5
                  ? `외 ${mealDishes(todayMeal).length - 5}개 · `
                  : ''}
                알레르기 {todayMeal.allergens.join('·')}
                {mine.length > 0
                  ? mealConflict
                    ? ' · 내 알레르기 포함'
                    : ' · 내 알레르기 없음'
                  : ''}
              </Text>
            </>
          ) : upcomingMeal ? (
            <>
              <View style={styles.mealHeader}>
                <View>
                  <Text style={styles.mealType}>오늘은 급식이 없어요</Text>
                  <Text style={styles.mealCalories}>
                    다음 급식일 {formatDateLabel(new Date(`${upcomingMeal.date}T00:00:00`))} ·{' '}
                    {upcomingMeal.type}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={c.tertiaryText} />
              </View>
              <Text style={styles.mealDish} numberOfLines={2}>
                {upcomingMeal.dishes.slice(0, 4).join(' · ')}
                {upcomingMeal.dishes.length > 4 ? ' …' : ''}
              </Text>
            </>
          ) : (
            <Text style={styles.allergen}>
              {mealLoading ? '급식 식단을 불러오는 중…' : '식단을 불러오지 못했어요.'}
            </Text>
          )}
        </Card>
      </Pressable>

      {/* 가정통신문 — 교사가 등록한 글을 학생이 읽는다 (목록 → 상세) */}
      <SectionHeader
        title="가정통신문"
        caption={newsletters.length > 0 ? `${newsletters.length}건` : undefined}
        actionLabel="모두 보기"
        onPressAction={() => navigation.navigate('Newsletters')}
      />
      <Card padded={false} style={styles.noticeCard}>
        {recentNewsletters.length === 0 ? (
          <View style={styles.noticeEmpty}>
            <Text style={styles.noticeSummary}>
              {source === 'server'
                ? '아직 등록된 가정통신문이 없어요. 선생님이 올리면 여기에 보여요.'
                : '가정통신문이 없어요.'}
            </Text>
          </View>
        ) : null}
        {recentNewsletters.map((newsletter, index) => (
          <Pressable
            key={newsletter.id}
            onPress={() => navigation.navigate('NewsletterDetail', { newsletterId: newsletter.id })}
            accessibilityRole="button"
            accessibilityLabel={`${newsletter.title}, ${newsletter.date}${
              targetGradesOf(newsletter).length > 0
                ? `, ${targetGradesLabel(targetGradesOf(newsletter))} 대상`
                : ', 전 학년'
            }`}
            style={({ pressed }) => [
              styles.noticeRow,
              index < recentNewsletters.length - 1 && styles.noticeDivider,
              pressed && styles.cardPressed,
            ]}
          >
            <View style={styles.noticeTop}>
              <Pill
                label={targetGradesLabel(targetGradesOf(newsletter))}
                tone={targetGradesOf(newsletter).length > 0 ? 'purple' : 'blue'}
              />
              {newsletter.requiresResponse ? (
                <Pill label={`${newsletter.responseKind ?? '동의'} 필요`} tone="orange" />
              ) : null}
              {newsletter.isNew ? <Pill label="NEW" tone="blue" solid /> : null}
              <Text style={styles.noticeDate}>{newsletter.date}</Text>
            </View>
            <Text style={styles.noticeTitle}>{newsletter.title}</Text>
            <Text style={styles.noticeSummary} numberOfLines={2}>
              {newsletter.summary || '내용을 확인해 주세요.'}
            </Text>
          </Pressable>
        ))}
      </Card>

      {/* 학교 공지 — 대상 학년 필터와 마감 D-day */}
      <SectionHeader
        title="학교 공지"
        actionLabel="모두 보기"
        onPressAction={() => navigation.navigate('Notices')}
      />
      <GradeFilter
        options={NOTICE_GRADE_FILTERS}
        value={noticeFilter}
        onChange={setNoticeFilter}
        accessibilityPrefix="학교 공지 학년 필터"
      />
      <Card padded={false} style={styles.noticeCard}>
        {loading && notices.length === 0 ? (
          <View style={styles.noticeEmpty}>
            <Text style={styles.noticeSummary}>공지를 불러오는 중…</Text>
          </View>
        ) : null}
        {!loading && filteredNotices.length === 0 ? (
          <View style={styles.noticeEmpty}>
            <Text style={styles.noticeSummary}>
              {notices.length > 0
                ? '선택한 학년 대상 공지가 없어요. 위에서 전체를 눌러 보세요.'
                : source === 'server'
                  ? '아직 등록된 공지가 없어요. 선생님이 공지를 올리면 여기에 보여요.'
                  : '공지가 없어요.'}
            </Text>
          </View>
        ) : null}
        {filteredNotices.map((notice, index) => (
          <Pressable
            key={notice.id}
            onPress={() => navigation.navigate('NoticeDetail', { noticeId: notice.id })}
            accessibilityRole="button"
            accessibilityLabel={`${notice.category}, ${notice.title}, ${notice.date}${
              notice.isNew ? ', 새 글' : ''
            }`}
            style={({ pressed }) => [
              styles.noticeRow,
              index < filteredNotices.length - 1 && styles.noticeDivider,
              pressed && styles.cardPressed,
            ]}
          >
            <View style={styles.noticeTop}>
              <Pill label={notice.category} tone={CATEGORY_TONE[notice.category]} />
              {targetGradesOf(notice).length > 0 ? (
                <Pill label={targetGradesLabel(targetGradesOf(notice))} tone="purple" />
              ) : null}
              {/* NEW와 시험 D-day가 같은 빨강을 쓰지 않도록 NEW는 파랑으로 분리 */}
              {notice.isNew ? <Pill label="NEW" tone="blue" solid /> : null}
              <Text style={styles.noticeDate}>{notice.date}</Text>
            </View>
            <Text style={styles.noticeTitle}>{notice.title}</Text>
            <Text style={styles.noticeSummary} numberOfLines={2}>
              {notice.summary}
            </Text>
          </Pressable>
        ))}
      </Card>
    </Screen>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    ddayRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    ddayWrap: {
      flex: 1,
    },
    ddayCard: {
      flex: 1,
    },
    pressedCard: {
      opacity: 0.8,
    },
    planWrap: {
      marginTop: spacing.sm,
    },
    planCard: {
      paddingVertical: spacing.s12,
    },
    planRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s12,
    },
    planIcon: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: c.blueSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    planBody: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    planTitle: {
      ...typography.headline,
      color: c.text,
    },
    planSub: {
      ...typography.footnote,
      color: c.secondaryText,
    },
    cardPressed: {
      backgroundColor: c.cardPressed,
    },
    ddayNumber: {
      ...typography.title1,
      fontVariant: ['tabular-nums'],
      color: c.text,
      marginTop: spacing.sm,
    },
    ddayTitle: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.text,
      marginTop: 2,
    },
    ddayDate: {
      ...typography.caption2,
      color: c.secondaryText,
      marginTop: 2,
    },
    quoteRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    quoteTitle: {
      ...typography.headline,
      color: c.text,
      flex: 1,
    },
    quoteBody: {
      ...typography.subhead,
      color: c.secondaryText,
      lineHeight: 22,
    },
    quoteAuthor: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: spacing.md,
      textAlign: 'right',
    },
    mealHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.md,
    },
    mealType: {
      ...typography.headline,
      color: c.text,
    },
    mealCalories: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: 2,
    },
    mealList: {
      gap: spacing.sm,
    },
    mealItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderRadius: 8,
      paddingHorizontal: 4,
      paddingVertical: 2,
    },
    mealItemWarned: {
      backgroundColor: c.redSoft,
    },
    mealDot: {
      width: 5,
      height: 5,
      borderRadius: 3,
      backgroundColor: c.blue,
    },
    mealDish: {
      ...typography.body,
      color: c.text,
    },
    allergen: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: spacing.md,
    },
    mealNote: {
      ...typography.caption,
      color: c.secondaryText,
      marginTop: 6,
    },
    noticeCard: {
      overflow: 'hidden',
    },
    noticeEmpty: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.md,
    },
    noticeRow: {
      minHeight: touch.min,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    noticeDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    noticeTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.xs,
    },
    noticeDate: {
      ...typography.caption2,
      color: c.secondaryText,
      marginLeft: 'auto',
    },
    noticeTitle: {
      ...typography.body,
      fontWeight: '600',
      color: c.text,
    },
    noticeSummary: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: spacing.xs,
    },
    applyMethod: {
      ...typography.caption,
      color: c.secondaryText,
      marginTop: spacing.xs,
    },
  });
}
