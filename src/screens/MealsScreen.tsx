import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import AllergenPicker from '../components/AllergenPicker';
import Card from '../components/Card';
import Pill from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { ALLERGENS, describeAllergens, matchingAllergens } from '../data/allergens';
import {
  MEAL_SNAPSHOT_NOTE,
  MEAL_SNAPSHOT_RANGE,
  hasConflict,
  mealDishes,
  mealOn,
  mealsInRange,
  nextMealAfter,
} from '../data/meals';
import { useAllergies } from '../data/useAllergies';
import { useMeals } from '../data/useMeals';
import { addDays, formatDateLabel, schoolWeekStart, toISODate } from '../utils/timetable';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import type { Meal, MealDish } from '../types';
import type { RootStackParamList } from '../navigation/types';

type MealView = 'week' | 'next' | 'month';

const VIEW_LABEL: Record<MealView, string> = {
  week: '이번 주',
  next: '다음 주',
  month: '월간',
};

/** 월간 달력 요일 머리 (월요일 시작) */
const CALENDAR_WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];

function isWeekend(iso: string): boolean {
  const [year, month, day] = iso.split('-').map(Number);
  const weekday = new Date(year, month - 1, day).getDay();
  return weekday === 0 || weekday === 6;
}

/** 알레르기 경고가 붙은 접시와, 그 접시에서 겹친 번호 */
function dishWarnings(dish: MealDish, mine: string[]): string[] {
  return matchingAllergens(dish.allergens, mine);
}

export default function MealsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const { mine, toggle, clear } = useAllergies();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [view, setView] = useState<MealView>('week');

  const today = useMemo(() => new Date(), []);
  const todayIso = useMemo(() => toISODate(today), [today]);
  const [monthCursor, setMonthCursor] = useState(
    () => new Date(today.getFullYear(), today.getMonth(), 1),
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);

  // 한 번에 3개월(지난달~다다음달)을 받아 두면 주/월 전환이 다시 부르지 않는다.
  const rangeFrom = useMemo(
    () => toISODate(new Date(today.getFullYear(), today.getMonth() - 1, 1)),
    [today],
  );
  const rangeTo = useMemo(
    () => toISODate(new Date(today.getFullYear(), today.getMonth() + 3, 0)),
    [today],
  );
  const { meals, source, loading, reason, refresh } = useMeals(rangeFrom, rangeTo);

  const todayMeal = useMemo(() => mealOn(meals, todayIso), [meals, todayIso]);
  const upcomingMeal = useMemo(() => nextMealAfter(meals, todayIso), [meals, todayIso]);

  const weekStart = useMemo(() => schoolWeekStart(today), [today]);
  const weekMonday = useMemo(
    () => (view === 'next' ? addDays(weekStart, 7) : weekStart),
    [view, weekStart],
  );
  const weekDays = useMemo(
    () => Array.from({ length: 5 }, (_, index) => toISODate(addDays(weekMonday, index))),
    [weekMonday],
  );

  /** 월간 달력 칸 — 1일 앞의 빈칸 + 날짜들 */
  const calendar = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
    const lastDate = new Date(year, month + 1, 0).getDate();
    const cells: (string | null)[] = Array.from({ length: firstWeekday }, () => null);
    for (let day = 1; day <= lastDate; day += 1) {
      cells.push(toISODate(new Date(year, month, day)));
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [monthCursor]);

  const monthMeals = useMemo(() => {
    const from = toISODate(new Date(monthCursor.getFullYear(), monthCursor.getMonth(), 1));
    const to = toISODate(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 0));
    return mealsInRange(meals, from, to);
  }, [meals, monthCursor]);

  const selectedMeal = useMemo(() => mealOn(meals, selectedDate), [meals, selectedDate]);
  const conflictToday = todayMeal ? hasConflict(todayMeal, mine) : false;

  return (
    <Screen
      title="급식"
      subtitle="동해중학교 · 중식"
      right={
        <Pressable
          onPress={() => setPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={
            mine.length > 0
              ? `내 알레르기 ${mine.length}개 설정됨. 눌러서 수정`
              : '내 알레르기 설정'
          }
          style={({ pressed }) => [
            styles.allergyButton,
            { backgroundColor: mine.length > 0 ? c.orangeSoft : c.inputFill },
            pressed && styles.pressed,
          ]}
        >
          <Ionicons
            name={mine.length > 0 ? 'alert-circle' : 'alert-circle-outline'}
            size={16}
            color={mine.length > 0 ? c.orangeOnSoft : c.secondaryText}
          />
          <Text
            style={[
              styles.allergyButtonText,
              { color: mine.length > 0 ? c.orangeOnSoft : c.secondaryText },
            ]}
          >
            {mine.length > 0 ? `알레르기 ${mine.length}` : '내 알레르기'}
          </Text>
        </Pressable>
      }
    >
      {/* 오늘 급식이 없으면 다음 급식일을 먼저 보여 준다 (주말·공휴일 빈 화면 해결) */}
      {!loading && !todayMeal && upcomingMeal ? (
        <View style={[styles.nextCard, { backgroundColor: c.blueSoft }]}>
          <View style={styles.nextHeader}>
            <Ionicons name="calendar-outline" size={18} color={c.blueOnSoft} />
            <Text style={[styles.nextTitle, { color: c.blueOnSoft }]}>
              오늘은 급식이 없어요
            </Text>
          </View>
          <Text style={[styles.nextSub, { color: c.blueOnSoft }]}>
            다음 급식일 {formatDateLabel(new Date(`${upcomingMeal.date}T00:00:00`))} ·{' '}
            {upcomingMeal.type}
          </Text>
          <Text style={[styles.nextMenu, { color: c.blueOnSoft }]} numberOfLines={2}>
            {upcomingMeal.dishes.slice(0, 4).join(' · ')}
            {upcomingMeal.dishes.length > 4 ? ' …' : ''}
          </Text>
        </View>
      ) : null}

      {/* 보기 전환 */}
      <View style={[styles.segment, { backgroundColor: c.inputFill }]}>
        {(['week', 'next', 'month'] as MealView[]).map((option) => {
          const active = view === option;
          return (
            <Pressable
              key={option}
              onPress={() => setView(option)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={VIEW_LABEL[option]}
              style={[
                styles.segmentItem,
                active && { backgroundColor: c.card, ...styles.segmentActive },
              ]}
            >
              <Text style={[styles.segmentText, { color: active ? c.text : c.secondaryText }]}>
                {VIEW_LABEL[option]}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {view === 'month' ? (
        <>
          <View style={styles.monthHeader}>
            <Pressable
              onPress={() =>
                setMonthCursor(
                  (cursor) => new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1),
                )
              }
              accessibilityRole="button"
              accessibilityLabel="지난달"
              style={({ pressed }) => [styles.monthArrow, pressed && styles.pressed]}
            >
              <Ionicons name="chevron-back" size={20} color={c.blue} />
            </Pressable>
            <Text style={[styles.monthTitle, { color: c.text }]}>
              {monthCursor.getFullYear()}년 {monthCursor.getMonth() + 1}월
            </Text>
            <Pressable
              onPress={() =>
                setMonthCursor(
                  (cursor) => new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1),
                )
              }
              accessibilityRole="button"
              accessibilityLabel="다음달"
              style={({ pressed }) => [styles.monthArrow, pressed && styles.pressed]}
            >
              <Ionicons name="chevron-forward" size={20} color={c.blue} />
            </Pressable>
          </View>

          <Card style={styles.calendarCard}>
            <View style={styles.calendarRow}>
              {CALENDAR_WEEKDAYS.map((label, index) => (
                <View key={label} style={styles.calendarCell}>
                  <Text
                    style={[
                      styles.calendarWeekday,
                      { color: index >= 5 ? c.redOnSoft : c.secondaryText },
                    ]}
                  >
                    {label}
                  </Text>
                </View>
              ))}
            </View>
            {Array.from({ length: calendar.length / 7 }, (_, row) => (
              <View key={`row-${row}`} style={styles.calendarRow}>
                {calendar.slice(row * 7, row * 7 + 7).map((iso, column) => {
                  if (!iso) return <View key={`empty-${row}-${column}`} style={styles.calendarCell} />;
                  const meal = mealOn(monthMeals, iso);
                  const conflict = meal ? hasConflict(meal, mine) : false;
                  const isToday = iso === todayIso;
                  const isSelected = iso === selectedDate;
                  return (
                    <Pressable
                      key={iso}
                      onPress={() => setSelectedDate(iso)}
                      accessibilityRole="button"
                      accessibilityLabel={`${formatDateLabel(
                        new Date(`${iso}T00:00:00`),
                      )}${meal ? `, ${meal.dishes.slice(0, 2).join(', ')}` : ', 급식 없음'}${
                        conflict ? ', 내 알레르기 포함' : ''
                      }`}
                      style={[
                        styles.calendarCell,
                        styles.calendarDay,
                        isSelected && { backgroundColor: c.blueSoft },
                      ]}
                    >
                      <View style={styles.calendarDayTop}>
                        <View
                          style={[
                            styles.dayNumberWrap,
                            isToday && { backgroundColor: c.blue },
                          ]}
                        >
                          <Text
                            style={[
                              styles.dayNumber,
                              { color: isToday ? c.white : c.text },
                              !meal && { color: c.tertiaryText },
                            ]}
                          >
                            {Number(iso.slice(8, 10))}
                          </Text>
                        </View>
                        {conflict ? (
                          <Ionicons name="alert-circle" size={11} color={c.redOnSoft} />
                        ) : null}
                      </View>
                      {meal ? (
                        <Text style={[styles.dayMenu, { color: c.secondaryText }]} numberOfLines={2}>
                          {mealDishes(meal)
                            .slice(0, 2)
                            .map((dish) => dish.name)
                            .join('\n')}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </Card>

          <Text style={[styles.calendarHint, { color: c.secondaryText }]}>
            ⚠ 표시가 있는 날은 내 알레르기가 든 메뉴가 있어요. 날짜를 눌러 전체 식단을 봐요.
          </Text>

          {monthMeals.length === 0 ? (
            <Text style={[styles.calendarMonthNote, { color: c.secondaryText }]}>
              이 달에는 등록된 식단이 없어요. 지금은 {MEAL_SNAPSHOT_RANGE.from} ~{' '}
              {MEAL_SNAPSHOT_RANGE.to} 식단을 담고 있어요.
            </Text>
          ) : null}

          {/* 고른 날 상세 */}
          {selectedMeal ? (
            <DayMealCard iso={selectedDate} meal={selectedMeal} mine={mine} isToday={selectedDate === todayIso} detail />
          ) : (
            <Card style={styles.calendarEmpty}>
              <Text style={[styles.calendarEmptyText, { color: c.secondaryText }]}>
                {formatDateLabel(new Date(`${selectedDate}T00:00:00`))}에는 식단이 없어요.
                {isWeekend(selectedDate) ? ' 주말에는 급식이 없습니다.' : ''}
              </Text>
            </Card>
          )}
        </>
      ) : (
        <>
          <SectionHeader
            title={view === 'next' ? '다음 주 식단' : '이번 주 식단'}
            caption={`${formatDateLabel(weekMonday)} ~ ${formatDateLabel(
              addDays(weekMonday, 4),
            )}`}
          />
          {loading && meals.length === 0 ? (
            <Card>
              <Text style={[styles.loading, { color: c.secondaryText }]}>급식 식단을 불러오는 중…</Text>
            </Card>
          ) : null}
          {!loading && meals.length === 0 ? (
            <Card>
              <Text style={[styles.loading, { color: c.secondaryText }]}>
                식단을 불러오지 못했어요.{reason ? ` (${reason})` : ''}
              </Text>
              <Pressable
                onPress={refresh}
                accessibilityRole="button"
                accessibilityLabel="급식 다시 불러오기"
                style={({ pressed }) => [styles.retry, pressed && styles.pressed]}
              >
                <Text style={[styles.retryText, { color: c.blue }]}>다시 불러오기</Text>
              </Pressable>
            </Card>
          ) : null}
          {weekDays.map((iso) => {
            const meal = mealOn(meals, iso);
            return (
              <DayMealCard
                key={iso}
                iso={iso}
                meal={meal}
                mine={mine}
                isToday={iso === todayIso}
              />
            );
          })}
        </>
      )}

      {/* 오늘 요약 — 주간 보기에서 내 알레르기를 한 줄로 확인 */}
      {view !== 'month' && todayMeal ? (
        <View style={[styles.todayNote, { backgroundColor: conflictToday ? c.redSoft : c.greenSoft }]}>
          <Ionicons
            name={conflictToday ? 'alert-circle' : 'shield-checkmark-outline'}
            size={16}
            color={conflictToday ? c.redOnSoft : c.greenOnSoft}
          />
          <Text
            style={[
              styles.todayNoteText,
              { color: conflictToday ? c.redOnSoft : c.greenOnSoft },
            ]}
          >
            {conflictToday
              ? `오늘 급식에 내 알레르기가 들어 있어요 — ${describeAllergens(
                  matchingAllergens(todayMeal.allergens, mine),
                )}`
              : mine.length > 0
                ? '오늘 급식에는 내 알레르기 유발 식품이 없어요.'
                : '내 알레르기를 설정하면 오늘 급식에서 피할 메뉴를 표시해 드려요.'}
          </Text>
        </View>
      ) : null}

      {/* 알레르기 범례 */}
      <SectionHeader title="알레르기 번호 안내" caption="학교 급식식단 표기 ①~⑲" />
      <Card>
        <View style={styles.legendGrid}>
          {ALLERGENS.map((allergen) => (
            <Text key={allergen.no} style={[styles.legendItem, { color: c.secondaryText }]}>
              <Text style={{ color: c.text }}>{allergen.no}</Text> {allergen.name}
            </Text>
          ))}
        </View>
      </Card>

      <Text style={[styles.sourceNote, { color: c.secondaryText }]}>
        {source === 'neis' ? 'NEIS 급식 식단 실시간' : `${MEAL_SNAPSHOT_NOTE} · NEIS 인증키 연결 전`}
        {'\n'}식단과 알레르기 번호는 학교 사정으로 바뀔 수 있어요.
      </Text>

      <AllergenPicker
        visible={pickerOpen}
        selected={mine}
        onToggle={toggle}
        onClear={clear}
        onClose={() => setPickerOpen(false)}
      />
    </Screen>
  );
}

/** 하루 식단 카드 — 주간 목록과 월간 상세가 같은 모양을 쓴다 */
function DayMealCard({
  iso,
  meal,
  mine,
  isToday,
  detail = false,
}: {
  iso: string;
  meal: Meal | null;
  mine: string[];
  isToday: boolean;
  detail?: boolean;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const date = new Date(`${iso}T00:00:00`);
  const conflict = meal ? hasConflict(meal, mine) : false;

  return (
    <Card style={styles.dayCard}>
      <View style={styles.dayHeader}>
        <View style={styles.dayHeaderText}>
          <Text style={[styles.dayTitle, { color: c.text }]}>
            {formatDateLabel(date)}
          </Text>
          <Text style={[styles.daySub, { color: c.secondaryText }]}>
            {meal ? `${meal.type}${meal.calories ? ` · ${meal.calories}` : ''}` : '급식 없음'}
          </Text>
        </View>
        {isToday ? <Pill label="오늘" tone="blue" solid /> : null}
        {conflict ? <Pill label="⚠ 내 알레르기" tone="red" /> : null}
      </View>

      {meal ? (
        <>
          <View style={styles.dishList}>
            {mealDishes(meal).map((dish) => {
              const warned = dishWarnings(dish, mine);
              return (
                <View
                  key={`${iso}-${dish.name}`}
                  style={[styles.dishRow, warned.length > 0 && { backgroundColor: c.redSoft }]}
                >
                  <View
                    style={[
                      styles.dishDot,
                      { backgroundColor: warned.length > 0 ? c.red : c.blue },
                    ]}
                  />
                  <Text
                    style={[
                      styles.dishName,
                      { color: warned.length > 0 ? c.redOnSoft : c.text },
                    ]}
                    numberOfLines={detail ? undefined : 2}
                  >
                    {dish.name}
                    {warned.length > 0 ? `  ⚠ ${describeAllergens(warned)}` : ''}
                  </Text>
                </View>
              );
            })}
          </View>
          {meal.allergens.length > 0 ? (
            <Text style={[styles.allergenLine, { color: c.secondaryText }]}>
              알레르기 {meal.allergens.join('·')}
              {mine.length > 0
                ? conflict
                  ? ' · 내 알레르기 포함'
                  : ' · 내 알레르기 없음'
                : ''}
            </Text>
          ) : null}
        </>
      ) : (
        <Text style={[styles.dayEmpty, { color: c.secondaryText }]}>
          {isWeekend(iso) ? '주말에는 급식이 없어요.' : '이 날은 식단이 없어요 (공휴일·재량휴업일).'}
        </Text>
      )}
    </Card>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    allergyButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      minHeight: 36,
      paddingHorizontal: spacing.s12,
      borderRadius: radius.pill,
      marginBottom: 2,
    },
    allergyButtonText: {
      ...typography.captionBold,
    },
    pressed: {
      opacity: 0.7,
    },
    nextCard: {
      marginBottom: spacing.s12,
      gap: 2,
      padding: spacing.md,
      borderRadius: radius.lg,
    },
    nextHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    nextTitle: {
      ...typography.subhead,
      fontWeight: '700',
    },
    nextSub: {
      ...typography.footnote,
      marginTop: 2,
    },
    nextMenu: {
      ...typography.caption,
      marginTop: 4,
      lineHeight: 17,
    },
    segment: {
      flexDirection: 'row',
      borderRadius: radius.pill,
      padding: 3,
      gap: 2,
      marginBottom: spacing.s12,
    },
    segmentItem: {
      flex: 1,
      minHeight: 36,
      borderRadius: radius.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segmentActive: {
      shadowColor: c.glassShadow,
      shadowOpacity: 0.08,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    segmentText: {
      ...typography.footnote,
      fontWeight: '600',
    },
    monthHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
    },
    monthArrow: {
      width: touch.min,
      height: touch.min,
      alignItems: 'center',
      justifyContent: 'center',
    },
    monthTitle: {
      ...typography.headline,
    },
    calendarCard: {
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    calendarRow: {
      flexDirection: 'row',
    },
    calendarCell: {
      flex: 1,
      alignItems: 'center',
    },
    calendarWeekday: {
      ...typography.caption2,
      fontWeight: '600',
      paddingVertical: 4,
    },
    calendarDay: {
      minHeight: 64,
      borderRadius: radius.sm,
      paddingVertical: 3,
      paddingHorizontal: 1,
      gap: 2,
    },
    calendarDayTop: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 1,
    },
    dayNumberWrap: {
      minWidth: 17,
      height: 17,
      borderRadius: 9,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 2,
    },
    dayNumber: {
      ...typography.caption2,
      fontWeight: '700',
      fontVariant: ['tabular-nums'],
    },
    dayMenu: {
      ...typography.caption2,
      lineHeight: 12,
      textAlign: 'center',
    },
    calendarEmpty: {
      marginTop: spacing.sm,
    },
    calendarEmptyText: {
      ...typography.footnote,
    },
    calendarHint: {
      ...typography.caption2,
      marginTop: spacing.sm,
      lineHeight: 15,
    },
    calendarMonthNote: {
      ...typography.caption2,
      marginTop: spacing.sm,
      lineHeight: 15,
    },
    dayCard: {
      marginBottom: spacing.sm,
      gap: spacing.sm,
    },
    dayHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    dayHeaderText: {
      flex: 1,
      gap: 1,
    },
    dayTitle: {
      ...typography.headline,
    },
    daySub: {
      ...typography.caption,
    },
    dishList: {
      gap: 2,
    },
    dishRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      paddingVertical: 3,
      paddingHorizontal: 6,
      borderRadius: 8,
    },
    dishDot: {
      width: 5,
      height: 5,
      borderRadius: 3,
      marginTop: 7,
    },
    dishName: {
      ...typography.subhead,
      flex: 1,
      lineHeight: 21,
    },
    allergenLine: {
      ...typography.caption2,
      marginTop: 2,
    },
    dayEmpty: {
      ...typography.footnote,
    },
    loading: {
      ...typography.footnote,
    },
    retry: {
      marginTop: spacing.sm,
      minHeight: touch.min,
      justifyContent: 'center',
    },
    retryText: {
      ...typography.subhead,
      fontWeight: '600',
    },
    todayNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      padding: spacing.s12,
      borderRadius: radius.md,
      marginTop: spacing.xs,
    },
    todayNoteText: {
      ...typography.footnote,
      flex: 1,
      lineHeight: 18,
    },
    legendGrid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
    },
    legendItem: {
      ...typography.caption,
      width: '33.3%',
      lineHeight: 20,
    },
    sourceNote: {
      ...typography.caption2,
      marginTop: spacing.md,
      lineHeight: 15,
    },
  });
}
