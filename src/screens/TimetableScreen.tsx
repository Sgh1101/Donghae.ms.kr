import React, { useEffect, useMemo, useState, type ComponentProps } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Card from '../components/Card';
import ConnectionBadge from '../components/ConnectionBadge';
import DayPlanBanner from '../components/DayPlanBanner';
import Glass from '../components/Glass';
import Pill, { type PillTone } from '../components/Pill';
import ProgressBar from '../components/ProgressBar';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { useTimetable } from '../state/TimetableProvider';
import { glassMetrics, radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import type { DayPlan, ResolvedDay, ResolvedPeriod, TimetableChangeKind, Weekday } from '../types';
import {
  CHANGE_TONE,
  WEEKDAY_LABEL,
  dayPlanSummary,
  formatDateLabel,
  fromISODate,
  nextSchoolDay,
  parseTime,
  resolveDay,
  toISODate,
  weekDates,
  type ResolveDayOptions,
} from '../utils/timetable';

/** 과목별 색 역할 — 시간표 칸을 눈으로 빠르게 구분한다. (색만으로 구분하지 않도록 과목명을 항상 같이 쓴다) */
const SUBJECT_TONE: Record<string, PillTone> = {
  국어: 'blue',
  수학: 'orange',
  영어: 'purple',
  과학: 'green',
  사회: 'blue',
  역사: 'orange',
  도덕: 'gray',
  '기술·가정': 'green',
  체육: 'red',
  음악: 'purple',
  미술: 'orange',
  정보: 'blue',
  자율: 'gray',
  동아리: 'gray',
};

const CHANGE_KINDS: TimetableChangeKind[] = ['보강', '결강', '단축', '특별실'];

function subjectTone(subject: string): PillTone {
  return SUBJECT_TONE[subject] ?? 'gray';
}

/** Pill과 같은 색 체계의 옅은 바탕/글자 */
function softColors(c: Palette, tone: PillTone): { bg: string; fg: string } {
  switch (tone) {
    case 'blue':
      return { bg: c.blueSoft, fg: c.blueOnSoft };
    case 'green':
      return { bg: c.greenSoft, fg: c.greenOnSoft };
    case 'orange':
      return { bg: c.orangeSoft, fg: c.orangeOnSoft };
    case 'red':
      return { bg: c.redSoft, fg: c.redOnSoft };
    case 'purple':
      return { bg: c.purpleSoft, fg: c.purpleOnSoft };
    default:
      return { bg: c.surface, fg: c.secondaryText };
  }
}

function changeColor(c: Palette, kind: TimetableChangeKind): string {
  const tone = CHANGE_TONE[kind];
  switch (tone) {
    case 'blue':
      return c.blueSolid;
    case 'red':
      return c.redSolid;
    case 'orange':
      return c.orangeSolid;
    default:
      return c.purpleSolid;
  }
}

/** 30초마다 현재 시각을 갱신 — 교시 하이라이트가 화면을 열어 둔 동안 따라간다 */
function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}

function minutesOf(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/** 지금이 그 시간대(조회·점심) 안인지 */
function inWindow(
  window: { start: string; end: string } | null,
  now: Date,
): boolean {
  if (!window) return false;
  const minutes = minutesOf(now);
  const start = parseTime(window.start);
  const end = parseTime(window.end);
  return start !== null && end !== null && minutes >= start && minutes < end;
}

/** '내일' / '월요일' — 다음 수업일을 사람 말로 */
function upcomingLabel(dateIso: string, now: Date): string {
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (dateIso === toISODate(tomorrow)) return '내일';
  const day = fromISODate(dateIso).getDay();
  if (day >= 1 && day <= 5) {
    const weekday = (['mon', 'tue', 'wed', 'thu', 'fri'] as Weekday[])[day - 1];
    return `${WEEKDAY_LABEL[weekday]}요일`;
  }
  return '다음 수업일';
}

export default function TimetableScreen() {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const { timetable, overrides, dayOverrides, grade, syncError } = useTimetable();
  const now = useNow();

  const todayIso = toISODate(now);
  const resolveOptions = useMemo<ResolveDayOptions>(
    () => ({ dayOverrides, grade }),
    [dayOverrides, grade],
  );
  const week = useMemo(() => weekDates(now), [todayIso]);
  const [selectedDay, setSelectedDay] = useState<Weekday>(() => {
    const day = now.getDay();
    return day >= 1 && day <= 5 ? (['mon', 'tue', 'wed', 'thu', 'fri'] as Weekday[])[day - 1] : 'mon';
  });
  const [mode, setMode] = useState<'day' | 'week'>('day');
  const [detail, setDetail] = useState<{ date: string; period: number } | null>(null);

  const today = useMemo(
    () => resolveDay(timetable, overrides, todayIso, now, resolveOptions),
    [timetable, overrides, todayIso, now, resolveOptions],
  );

  const selectedDate = week.find((day) => day.weekday === selectedDay)?.date ?? todayIso;
  const selected = useMemo(
    () => resolveDay(timetable, overrides, selectedDate, now, resolveOptions),
    [timetable, overrides, selectedDate, now, resolveOptions],
  );

  const weekResolved = useMemo(
    () => week.map((day) => resolveDay(timetable, overrides, day.date, now, resolveOptions)),
    [week, timetable, overrides, now, resolveOptions],
  );

  const nextDay = useMemo(
    () => nextSchoolDay(timetable, overrides, now, resolveOptions),
    [timetable, overrides, now, resolveOptions],
  );

  /** 배너 — 오늘이 수업일이면 오늘, 주말·휴업일이면 다음 수업일 */
  const banner = useMemo(
    () => dayPlanSummary(timetable, overrides, now, resolveOptions),
    [timetable, overrides, now, resolveOptions],
  );

  const weekCaption = `${week[0].month}월 ${week[0].dayNumber}일 ~ ${week[week.length - 1].month}월 ${
    week[week.length - 1].dayNumber
  }일`;
  // 주말에는 weekDates가 다음 주를 돌려주므로 제목도 '다음 주'로
  const showingThisWeek = week.some((day) => day.isToday);

  const detailDay = detail ? weekResolved.find((day) => day.date === detail.date) : undefined;
  const detailPeriod = detail
    ? detailDay?.periods.find((period) => period.period === detail.period)
    : undefined;

  return (
    <Screen title="시간표" subtitle={`${timetable.classLabel} · ${timetable.semesterLabel}`}>
      <ConnectionBadge compact />
      {syncError ? <Text style={styles.syncError}>{syncError}</Text> : null}
      {timetable.slots.length === 0 ? (
        <Text style={styles.emptyNote}>
          정규 시간표는 NEIS 연결 후 채워져요. 지금은 교시 시각과 선생님이 등록한 변경만 보여요.
        </Text>
      ) : null}
      <DayPlanBanner plan={banner.plan} label={banner.label} />
      <TodayCard today={today} now={now} nextDay={nextDay} />

      <SectionHeader
        title={showingThisWeek ? '이번 주' : '다음 주'}
        caption={weekCaption}
        actionLabel={mode === 'day' ? '주간표' : '요일별'}
        onPressAction={() => setMode((previous) => (previous === 'day' ? 'week' : 'day'))}
      />

      {mode === 'day' ? (
        <>
          <Glass
            style={styles.segmentGlass}
            cornerRadius={radius.md}
            intensity={15}
            padded={false}
          >
            <View style={styles.segment}>
              {week.map((day) => {
                const active = day.weekday === selectedDay;
                return (
                  <Pressable
                    key={day.weekday}
                    onPress={() => setSelectedDay(day.weekday)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${WEEKDAY_LABEL[day.weekday]}요일 ${day.month}월 ${
                      day.dayNumber
                    }일${day.isToday ? ', 오늘' : ''}`}
                    style={[styles.segmentItem, active && styles.segmentItemActive]}
                  >
                    <Text style={[styles.segmentDay, active && styles.segmentDayActive]}>
                      {WEEKDAY_LABEL[day.weekday]}
                    </Text>
                    <Text style={[styles.segmentDate, active && styles.segmentDateActive]}>
                      {day.dayNumber}
                    </Text>
                    {day.isToday ? <View style={styles.todayDot} /> : null}
                  </Pressable>
                );
              })}
            </View>
          </Glass>

          <Card padded={false}>
            {selected.plan.homeroom ? (
              <TimeBandRow
                icon="people-outline"
                label="담임시간(조회)"
                time={`${selected.plan.homeroom.start} – ${selected.plan.homeroom.end}`}
                active={selected.date === todayIso && inWindow(selected.plan.homeroom, now)}
                styles={styles}
              />
            ) : null}
            {selected.periods.map((period, index) => (
              <React.Fragment key={period.period}>
                {selected.plan.lunch && period.period === 5 ? (
                  <TimeBandRow
                    icon="restaurant-outline"
                    label="점심시간"
                    time={`${selected.plan.lunch.start} – ${selected.plan.lunch.end}`}
                    active={selected.date === todayIso && inWindow(selected.plan.lunch, now)}
                    styles={styles}
                  />
                ) : null}
                <PeriodRow
                  period={period}
                  styles={styles}
                  isLast={index === selected.periods.length - 1}
                />
              </React.Fragment>
            ))}
            <DismissalRow plan={selected.plan} styles={styles} />
          </Card>
        </>
      ) : (
        <>
          <Card padded={false} style={styles.gridCard}>
            <View style={styles.gridHeader}>
              <View style={styles.timeColumn}>
                <Text style={styles.gridHeaderTime}>교시</Text>
              </View>
              {week.map((day) => {
                const resolved = weekResolved.find((entry) => entry.date === day.date);
                const planBadge =
                  resolved?.plan.source === 'override' ? `${resolved.plan.lastPeriod}교시` : null;
                return (
                  <View key={day.weekday} style={styles.gridHeaderCell}>
                    <Text style={[styles.gridDayLabel, day.isToday && styles.gridTodayText]}>
                      {WEEKDAY_LABEL[day.weekday]}
                    </Text>
                    <Text style={[styles.gridDateLabel, day.isToday && styles.gridTodayText]}>
                      {day.dayNumber}
                    </Text>
                    {planBadge ? <Text style={styles.gridDayPlan}>{planBadge}</Text> : null}
                  </View>
                );
              })}
            </View>

            {timetable.periods.map((periodTime) => (
              <View key={periodTime.period} style={styles.gridRow}>
                <View style={styles.timeColumn}>
                  <Text style={styles.gridPeriod}>{periodTime.period}</Text>
                  <Text style={styles.gridPeriodTime}>{periodTime.start}</Text>
                </View>
                {weekResolved.map((day) => {
                  const period = day.periods.find((entry) => entry.period === periodTime.period);
                  if (!period) {
                    // 그 요일에 없는 교시 — 7교시는 화·목요일만 있다
                    return (
                      <View key={day.weekday} style={[styles.gridCell, styles.gridCellOff]}>
                        <Text style={styles.gridCellOffText}>—</Text>
                      </View>
                    );
                  }
                  const tone = period.hasClass ? subjectTone(period.subject) : 'gray';
                  const soft = softColors(c, tone);
                  return (
                    <Pressable
                      key={day.weekday}
                      onPress={() => setDetail({ date: day.date, period: periodTime.period })}
                      accessibilityRole="button"
                      accessibilityLabel={`${day.weekday ? WEEKDAY_LABEL[day.weekday] : ''}요일 ${
                        periodTime.period
                      }교시, ${period.hasClass ? period.subject : '수업 없음'}${
                        period.change ? `, ${period.change.kind}` : ''
                      }${period.room ? `, ${period.room}` : ''}`}
                      style={({ pressed }) => [
                        styles.gridCell,
                        { backgroundColor: period.hasClass ? soft.bg : c.surface },
                        period.change ? styles.gridCellChanged : null,
                        period.change
                          ? { borderLeftColor: changeColor(c, period.change.kind) }
                          : null,
                        period.state === 'now' ? styles.gridCellNow : null,
                        pressed && styles.gridCellPressed,
                      ]}
                    >
                      <Text
                        style={[styles.gridCellSubject, { color: soft.fg }]}
                        numberOfLines={2}
                      >
                        {period.hasClass ? period.subject : '—'}
                      </Text>
                      {period.change ? (
                        <Text style={styles.gridCellChange}>{period.change.kind}</Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </Card>

          <View style={styles.legendRow}>
            {CHANGE_KINDS.map((kind) => (
              <View key={kind} style={styles.legendItem}>
                <View style={[styles.legendDot, { backgroundColor: changeColor(c, kind) }]} />
                <Text style={styles.legendText}>{kind}</Text>
              </View>
            ))}
          </View>
        </>
      )}

      <Text style={styles.footnote}>
        NEIS 정규 시간표에 관리자 변경(보강·결강·단축·특별실)을 덮어쓴 결과예요. 변경 등록은 설정
        탭에서 할 수 있습니다.{'\n'}7교시는 화·목요일에만 있고, 시험·행사로 교시가 줄어든 날은 학사일정을
        따라 하교 시각까지 표시해요.
      </Text>

      <Modal
        visible={detailPeriod !== undefined}
        transparent
        animationType="fade"
        onRequestClose={() => setDetail(null)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setDetail(null)}
            accessibilityRole="button"
            accessibilityLabel="상세 닫기"
          />
          {detailPeriod && detailDay?.weekday ? (
            <View style={styles.sheet}>
              <View style={styles.sheetHeader}>
                <View style={styles.sheetTitleBlock}>
                  <Text style={styles.sheetTitle}>
                    {WEEKDAY_LABEL[detailDay.weekday]}요일 {detailPeriod.period}교시
                  </Text>
                  <Text style={styles.sheetSubtitle}>
                    {formatDateLabel(fromISODate(detailDay.date))} · {detailPeriod.start} –{' '}
                    {detailPeriod.end}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setDetail(null)}
                  accessibilityRole="button"
                  accessibilityLabel="닫기"
                  hitSlop={touch.hitSlop}
                  style={({ pressed }) => [styles.closeButton, pressed && styles.pressed]}
                >
                  <Ionicons name="close" size={22} color={c.secondaryText} />
                </Pressable>
              </View>

              <View style={styles.sheetSubjectRow}>
                <View
                  style={[
                    styles.sheetSubjectBadge,
                    { backgroundColor: softColors(c, subjectTone(detailPeriod.subject)).bg },
                  ]}
                >
                  <Text
                    style={[
                      styles.sheetSubjectText,
                      { color: softColors(c, subjectTone(detailPeriod.subject)).fg },
                    ]}
                  >
                    {detailPeriod.hasClass ? detailPeriod.subject : '수업 없음'}
                  </Text>
                </View>
                {detailPeriod.change ? (
                  <Pill
                    label={`${detailPeriod.change.kind} · 원래 ${detailPeriod.change.originalSubject}`}
                    tone={CHANGE_TONE[detailPeriod.change.kind]}
                  />
                ) : (
                  <Pill label="정규 시간표" tone="gray" />
                )}
              </View>

              <View style={styles.sheetInfo}>
                <InfoRow label="교실" value={detailPeriod.room ?? '—'} styles={styles} />
                <InfoRow label="선생님" value={detailPeriod.teacher ?? '—'} styles={styles} />
                {detailPeriod.change?.reason ? (
                  <InfoRow label="사유" value={detailPeriod.change.reason} styles={styles} />
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      </Modal>
    </Screen>
  );
}

/** 상단 '오늘' 카드 — 지금 하는 일(조회·수업·점심·하교)과 다음 교시를 한눈에 */
function TodayCard({
  today,
  now,
  nextDay,
}: {
  today: ResolvedDay;
  now: Date;
  nextDay: ResolvedDay | null;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const nowMinutes = minutesOf(now);
  const plan = today.plan;

  const eyebrow = `오늘 · ${formatDateLabel(now)}`;
  const meta =
    plan.lastPeriod > 0
      ? `오늘 ${plan.lastPeriod}교시까지 · 하교 ${plan.dismissal}${
          today.changeCount > 0 ? ` · 변경 ${today.changeCount}건` : ''
        }`
      : '오늘은 수업이 없어요';

  const nextRow = (next: ResolvedPeriod) => (
    <View style={styles.heroNextRow}>
      <Ionicons name="arrow-forward-circle-outline" size={16} color={c.blue} />
      <Text style={styles.heroNextText}>
        다음 {next.period}교시 {next.subject} · {next.start}
      </Text>
    </View>
  );

  if (today.relation === 'closed') {
    const nextFirst = nextDay?.periods.find((period) => period.hasClass);
    const nextPlan = nextDay?.plan;
    return (
      <Card style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroEyebrow}>{eyebrow}</Text>
          <Pill label="주말" tone="gray" />
        </View>
        <Text style={styles.heroTitle}>오늘은 수업이 없어요</Text>
        <Text style={styles.heroBody}>
          {nextDay && nextPlan && nextDay.weekday
            ? `${WEEKDAY_LABEL[nextDay.weekday]}요일은 ${nextPlan.lastPeriod}교시까지 · ${
                nextPlan.dismissal
              } 하교${nextFirst ? ` (${nextFirst.subject}로 시작)` : ''}`
            : '다음 수업일 정보가 없습니다.'}
        </Text>
        {nextFirst ? nextRow(nextFirst) : null}
      </Card>
    );
  }

  // 종업식·행사로 수업이 없는 날
  if (plan.lastPeriod === 0) {
    return (
      <Card style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroEyebrow}>{eyebrow}</Text>
          <Pill label="수업 없음" tone="gray" />
        </View>
        <Text style={styles.heroTitle}>오늘은 수업이 없어요</Text>
        <Text style={styles.heroBody}>{plan.reason ?? '행사·휴업일이라 수업이 없어요.'}</Text>
        <Text style={styles.heroMeta}>{meta}</Text>
      </Card>
    );
  }

  // 1) 담임시간(조회) 08:30–08:50
  if (plan.homeroom && inWindow(plan.homeroom, now)) {
    const end = parseTime(plan.homeroom.end) ?? nowMinutes;
    const first = today.periods.find((period) => period.hasClass);
    return (
      <Card style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroEyebrow}>{eyebrow}</Text>
          <Pill label="조회 시간" tone="blue" solid />
        </View>
        <Text style={styles.heroTitle}>담임시간(조회)</Text>
        <Text style={styles.heroBody}>
          {plan.homeroom.start} – {plan.homeroom.end} · {Math.max(0, end - nowMinutes)}분 남음
          {first ? ` · ${first.start} 1교시 시작` : ''}
        </Text>
        {first ? nextRow(first) : null}
        <Text style={styles.heroMeta}>{meta}</Text>
      </Card>
    );
  }

  const current = today.periods.find((period) => period.state === 'now');
  const next = today.periods.find((period) => period.state === 'next');

  if (current?.hasClass) {
    const start = parseTime(current.start) ?? nowMinutes;
    const end = parseTime(current.end) ?? nowMinutes;
    const remaining = Math.max(0, end - nowMinutes);
    const progress = end > start ? (nowMinutes - start) / (end - start) : 0;
    return (
      <Card style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroEyebrow}>{eyebrow}</Text>
          <Pill label="수업 중" tone="blue" solid />
        </View>
        <Text style={styles.heroTitle}>지금 {current.period}교시</Text>
        <Text style={styles.heroSubject}>{current.subject}</Text>
        <Text style={styles.heroBody}>
          {current.start} – {current.end}
          {current.room ? ` · ${current.room}` : ''} · {remaining}분 남음
        </Text>
        <View style={styles.heroProgress}>
          <ProgressBar value={progress} />
        </View>
        {next ? nextRow(next) : null}
        <Text style={styles.heroMeta}>{meta}</Text>
      </Card>
    );
  }

  if (current) {
    return (
      <Card style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroEyebrow}>{eyebrow}</Text>
          <Pill label="결강" tone="red" solid />
        </View>
        <Text style={styles.heroTitle}>지금 {current.period}교시는 수업이 없어요</Text>
        <Text style={styles.heroBody}>
          {current.change ? `원래 ${current.change.originalSubject}` : '수업 없음'}
          {current.change?.reason ? ` · ${current.change.reason}` : ''}
        </Text>
        {next ? nextRow(next) : null}
        <Text style={styles.heroMeta}>{meta}</Text>
      </Card>
    );
  }

  // 2) 점심시간 12:30–13:20
  if (plan.lunch && inWindow(plan.lunch, now)) {
    const end = parseTime(plan.lunch.end) ?? nowMinutes;
    return (
      <Card style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroEyebrow}>{eyebrow}</Text>
          <Pill label="점심 시간" tone="orange" solid />
        </View>
        <Text style={styles.heroTitle}>점심 시간</Text>
        <Text style={styles.heroBody}>
          {plan.lunch.start} – {plan.lunch.end} · {Math.max(0, end - nowMinutes)}분 남음
        </Text>
        {next ? nextRow(next) : null}
        <Text style={styles.heroMeta}>{meta}</Text>
      </Card>
    );
  }

  if (next) {
    const beforeSchool = next.period === 1;
    const startMinutes = parseTime(next.start) ?? nowMinutes;
    return (
      <Card style={styles.hero}>
        <View style={styles.heroTop}>
          <Text style={styles.heroEyebrow}>{eyebrow}</Text>
          <Pill label={beforeSchool ? '수업 전' : '쉬는 시간'} tone="gray" />
        </View>
        <Text style={styles.heroTitle}>{beforeSchool ? `곧 ${next.period}교시` : '쉬는 시간'}</Text>
        <Text style={styles.heroBody}>
          {beforeSchool
            ? `${plan.homeroom?.start ?? '08:30'} 조회 후 ${next.start}에 ${
                next.subject
              } 수업이 시작해요${next.room ? ` · ${next.room}` : ''}`
            : `다음은 ${next.period}교시 ${next.subject} · ${next.start} (${Math.max(
                0,
                startMinutes - nowMinutes,
              )}분 남음)`}
        </Text>
        {!beforeSchool ? nextRow(next) : null}
        <Text style={styles.heroMeta}>{meta}</Text>
      </Card>
    );
  }

  const nextFirst = nextDay?.periods.find((period) => period.hasClass);
  return (
    <Card style={styles.hero}>
      <View style={styles.heroTop}>
        <Text style={styles.heroEyebrow}>{eyebrow}</Text>
        <Pill label="하교 완료" tone="gray" />
      </View>
      <Text style={styles.heroTitle}>오늘 수업 끝</Text>
      <Text style={styles.heroBody}>
        {plan.dismissal}에 하교했어요.{' '}
        {nextDay && nextFirst
          ? `${upcomingLabel(nextDay.date, now)}은 ${nextFirst.subject}로 시작해요 (${nextFirst.start}).`
          : '다음 수업일 정보가 없습니다.'}
      </Text>
      <Text style={styles.heroMeta}>{meta}</Text>
    </Card>
  );
}

/** 담임시간·점심시간처럼 교시 사이에 끼는 시간 띠 */
function TimeBandRow({
  icon,
  label,
  time,
  active,
  styles,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  label: string;
  time: string;
  active: boolean;
  styles: ReturnType<typeof createStyles>;
}) {
  const c = useColors();
  return (
    <View style={[styles.bandRow, active && styles.bandRowActive]}>
      <View style={styles.bandIcon}>
        <Ionicons name={icon} size={16} color={active ? c.blue : c.secondaryText} />
      </View>
      <View style={styles.bandBody}>
        <Text style={[styles.bandLabel, active && styles.bandLabelActive]}>{label}</Text>
        <Text style={styles.bandTime}>{time}</Text>
      </View>
      {active ? <Pill label="지금" tone="blue" solid /> : null}
    </View>
  );
}

/** 날짜 목록 맨 아래 — 하교 시각(또는 수업 없는 사유) */
function DismissalRow({
  plan,
  styles,
}: {
  plan: DayPlan;
  styles: ReturnType<typeof createStyles>;
}) {
  const c = useColors();
  const noClass = plan.lastPeriod === 0;
  return (
    <View style={styles.dismissRow}>
      <Ionicons
        name={noClass ? 'information-circle-outline' : 'walk-outline'}
        size={16}
        color={c.secondaryText}
      />
      <Text style={styles.dismissText}>
        {noClass ? plan.reason ?? '오늘은 수업이 없어요' : `하교 ${plan.dismissal}`}
      </Text>
      {plan.reason && !noClass ? <Text style={styles.dismissReason}>{plan.reason}</Text> : null}
    </View>
  );
}

function PeriodRow({
  period,
  styles,
  isLast,
}: {
  period: ResolvedPeriod;
  styles: ReturnType<typeof createStyles>;
  isLast: boolean;
}) {
  const c = useColors();
  const isNow = period.state === 'now';
  const isPast = period.state === 'past';

  return (
    <View
      style={[
        styles.periodRow,
        isNow && styles.periodRowNow,
        !isLast && styles.periodDivider,
      ]}
    >
      <View style={[styles.periodBadge, isNow && styles.periodBadgeNow]}>
        <Text style={[styles.periodNumber, isNow && styles.periodNumberNow]}>{period.period}</Text>
      </View>
      <View style={styles.periodBody}>
        <View style={styles.periodTitleRow}>
          <Text
            style={[
              styles.periodSubject,
              !period.hasClass && styles.periodSubjectOff,
              isPast && styles.periodPastText,
            ]}
            numberOfLines={1}
          >
            {period.hasClass ? period.subject : '수업 없음'}
          </Text>
          {period.change ? (
            <Pill label={period.change.kind} tone={CHANGE_TONE[period.change.kind]} />
          ) : null}
          {isNow ? <Pill label="지금" tone="blue" solid /> : null}
          {period.state === 'next' ? <Pill label="다음" tone="gray" /> : null}
        </View>
        <Text style={[styles.periodMeta, isPast && styles.periodPastText]}>
          {period.start} – {period.end}
          {period.room ? ` · ${period.room}` : ''}
          {period.teacher ? ` · ${period.teacher}` : ''}
        </Text>
        {period.change ? (
          <Text style={styles.periodReason}>
            원래 {period.change.originalSubject}
            {period.change.reason ? ` · ${period.change.reason}` : ''}
          </Text>
        ) : null}
      </View>
      {isNow ? <View style={[styles.nowBar, { backgroundColor: c.blue }]} /> : null}
    </View>
  );
}

function InfoRow({
  label,
  value,
  styles,
}: {
  label: string;
  value: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.sheetRow}>
      <Text style={styles.sheetLabel}>{label}</Text>
      <Text style={styles.sheetValue}>{value}</Text>
    </View>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    syncError: { ...typography.caption, color: c.red, lineHeight: 18 },
    emptyNote: { ...typography.caption, color: c.secondaryText, lineHeight: 18 },
    /* 오늘 카드 */
    hero: {
      marginTop: spacing.sm,
    },
    heroTop: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    heroEyebrow: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.secondaryText,
      flex: 1,
    },
    heroTitle: {
      ...typography.title2,
      color: c.text,
    },
    heroSubject: {
      ...typography.headline,
      color: c.text,
      marginTop: spacing.sm,
    },
    heroBody: {
      ...typography.subhead,
      color: c.secondaryText,
      marginTop: 4,
    },
    heroProgress: {
      marginTop: spacing.s12,
    },
    heroNextRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginTop: spacing.s12,
    },
    heroNextText: {
      ...typography.footnote,
      color: c.text,
      flex: 1,
    },
    heroMeta: {
      ...typography.caption,
      color: c.secondaryText,
      marginTop: spacing.sm,
    },

    /* 요일 세그먼트 — 유리 트랙 위에 선택된 날만 한 겹 더 진한 유리 */
    segmentGlass: {
      marginBottom: spacing.sm,
    },
    segment: {
      flexDirection: 'row',
      gap: 2,
      padding: 3,
    },
    segmentItem: {
      flex: 1,
      minHeight: touch.min,
      paddingVertical: 5,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    segmentItemActive: {
      backgroundColor: c.glassRaised,
      borderWidth: glassMetrics.borderWidth,
      borderColor: c.glassBorder,
      // 흰 유리 위 흰 캡슐이 사라지지 않도록 아주 얕은 그림자로 띄운다
      shadowColor: c.glassShadow,
      shadowOpacity: 0.1,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      elevation: 2,
    },
    segmentDay: {
      ...typography.caption,
      fontWeight: '600',
      color: c.secondaryText,
    },
    segmentDayActive: {
      color: c.text,
    },
    segmentDate: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.secondaryText,
      fontVariant: ['tabular-nums'],
    },
    segmentDateActive: {
      color: c.blue,
    },
    todayDot: {
      width: 4,
      height: 4,
      borderRadius: 2,
      backgroundColor: c.blue,
      marginTop: 2,
    },

    /* 담임시간·점심시간 띠 */
    bandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s12,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
      backgroundColor: c.inputFill,
    },
    bandRowActive: {
      backgroundColor: c.blueSoft,
    },
    bandIcon: {
      width: 28,
      alignItems: 'center',
    },
    bandBody: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: spacing.sm,
      flexWrap: 'wrap',
    },
    bandLabel: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.secondaryText,
    },
    bandLabelActive: {
      color: c.blueOnSoft,
    },
    bandTime: {
      ...typography.caption,
      color: c.secondaryText,
      fontVariant: ['tabular-nums'],
    },
    /* 하교 줄 */
    dismissRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.s12,
    },
    dismissText: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.text,
    },
    dismissReason: {
      ...typography.caption,
      color: c.secondaryText,
      marginLeft: 'auto',
      flexShrink: 1,
      textAlign: 'right',
    },

    /* 요일별 교시 목록 */
    periodRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.s12,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.s12,
    },
    periodRowNow: {
      backgroundColor: c.blueSoft,
    },
    periodDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    periodBadge: {
      width: 32,
      height: 32,
      borderRadius: radius.sm,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    periodBadgeNow: {
      backgroundColor: c.blueSolid,
    },
    periodNumber: {
      ...typography.subhead,
      fontWeight: '700',
      color: c.secondaryText,
      fontVariant: ['tabular-nums'],
    },
    periodNumberNow: {
      color: c.white,
    },
    periodBody: {
      flex: 1,
      gap: 3,
    },
    periodTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    periodSubject: {
      ...typography.body,
      fontWeight: '600',
      color: c.text,
    },
    periodSubjectOff: {
      color: c.secondaryText,
    },
    periodMeta: {
      ...typography.footnote,
      color: c.secondaryText,
    },
    periodPastText: {
      color: c.tertiaryText,
    },
    periodReason: {
      ...typography.caption,
      color: c.secondaryText,
    },
    nowBar: {
      width: 3,
      alignSelf: 'stretch',
      borderRadius: 2,
    },

    /* 주간 그리드 */
    gridCard: {
      paddingBottom: spacing.sm,
    },
    gridHeader: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      paddingHorizontal: spacing.sm,
      paddingTop: spacing.s12,
      paddingBottom: spacing.xs,
    },
    gridHeaderTime: {
      ...typography.caption2,
      color: c.secondaryText,
      textAlign: 'center',
    },
    gridHeaderCell: {
      flex: 1,
      alignItems: 'center',
      marginLeft: 3,
    },
    gridDayLabel: {
      ...typography.caption2,
      fontWeight: '600',
      color: c.secondaryText,
    },
    gridDateLabel: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.text,
      fontVariant: ['tabular-nums'],
    },
    gridTodayText: {
      color: c.blue,
    },
    gridDayPlan: {
      ...typography.caption2,
      fontWeight: '600',
      color: c.orangeOnSoft,
    },
    gridRow: {
      flexDirection: 'row',
      alignItems: 'stretch',
      paddingHorizontal: spacing.sm,
      marginTop: 3,
    },
    timeColumn: {
      width: 38,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gridPeriod: {
      ...typography.footnote,
      fontWeight: '700',
      color: c.text,
      fontVariant: ['tabular-nums'],
    },
    gridPeriodTime: {
      ...typography.caption2,
      color: c.secondaryText,
      fontVariant: ['tabular-nums'],
    },
    gridCell: {
      flex: 1,
      minHeight: 48,
      marginLeft: 3,
      borderRadius: radius.sm,
      paddingVertical: 4,
      paddingHorizontal: 3,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gridCellOff: {
      backgroundColor: 'transparent',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.separator,
      borderStyle: 'dashed',
    },
    gridCellOffText: {
      ...typography.caption2,
      color: c.tertiaryText,
    },
    gridCellChanged: {
      borderLeftWidth: 3,
    },
    gridCellNow: {
      borderWidth: 2,
      borderColor: c.blueSolid,
    },
    gridCellPressed: {
      opacity: 0.6,
    },
    gridCellSubject: {
      ...typography.caption2,
      fontWeight: '600',
      textAlign: 'center',
    },
    gridCellChange: {
      ...typography.caption2,
      color: c.secondaryText,
      marginTop: 1,
    },
    legendRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.s12,
      marginTop: spacing.sm,
      paddingHorizontal: spacing.xs,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    legendDot: {
      width: 8,
      height: 8,
      borderRadius: 2,
    },
    legendText: {
      ...typography.caption,
      color: c.secondaryText,
    },

    footnote: {
      ...typography.caption,
      color: c.secondaryText,
      lineHeight: 18,
      marginTop: spacing.xl,
      textAlign: 'center',
    },

    /* 상세 시트 */
    modalRoot: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: c.overlay,
    },
    sheet: {
      backgroundColor: c.glassRaised,
      borderTopWidth: 1,
      borderColor: c.glassBorder,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      padding: spacing.lg,
      paddingBottom: spacing.s32,
      gap: spacing.md,
    },
    sheetHeader: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    sheetTitleBlock: {
      flex: 1,
    },
    sheetTitle: {
      ...typography.title3,
      color: c.text,
    },
    sheetSubtitle: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: 2,
    },
    closeButton: {
      width: touch.min,
      height: touch.min,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: -spacing.sm,
      marginRight: -spacing.sm,
    },
    pressed: {
      opacity: 0.5,
    },
    sheetSubjectRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: spacing.sm,
    },
    sheetSubjectBadge: {
      borderRadius: radius.sm,
      paddingHorizontal: spacing.s12,
      paddingVertical: 6,
    },
    sheetSubjectText: {
      ...typography.headline,
    },
    sheetInfo: {
      gap: spacing.sm,
    },
    sheetRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.md,
    },
    sheetLabel: {
      ...typography.footnote,
      color: c.secondaryText,
      width: 56,
    },
    sheetValue: {
      ...typography.subhead,
      color: c.text,
      flex: 1,
    },
  });
}
