import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import Card from '../components/Card';
import CheckRow from '../components/CheckRow';
import Pill from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import {
  FORMS_BOARD_URL,
  SCHOOL_FORMS,
  TRIP_REJECT_REASONS,
  TRIP_RULES,
  addDaysIso,
  ddayLabel,
  earliestStart,
  formatIsoLabel,
  isoOf,
  planTrip,
  type SchoolForm,
} from '../data/schoolForms';
import { readJson, writeJson } from '../lib/localStore';
import { useContent } from '../state/ContentProvider';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import type { RootStackParamList } from '../navigation/types';

/** 체험학습 기간 선택지 (일) */
const DURATION_CHOICES = [1, 2, 3, 5, 7];

/** 제출 체크 저장 키 — 지금은 기기 저장, 교사 확인 연동은 `submissions` 후속 */
const SUBMIT_KEY = 'donghaeon.forms.submitted.v1';

type SubmittedState = { apply: boolean; report: boolean };

/** 공식 홈페이지 주소 열기 — `https://`만 허용한다 */
function openOfficial(url: string) {
  if (!url.startsWith('https://')) {
    Alert.alert('주소 확인', '공식 홈페이지 주소가 올바르지 않아요.');
    return;
  }
  Linking.openURL(url).catch(() => {
    Alert.alert('열 수 없어요', '브라우저를 열지 못했어요. 학교 홈페이지에서 서식 자료실을 열어 주세요.');
  });
}

export default function FormsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const { events } = useContent();

  const todayIso = useMemo(() => isoOf(new Date()), []);
  /** null이면 '가장 빠른 신청 가능일'을 따라간다 (학사일정이 늦게 와도 다시 계산된다) */
  const [manualStart, setManualStart] = useState<string | null>(null);
  const [duration, setDuration] = useState(1);
  const [submitted, setSubmitted] = useState<SubmittedState>({ apply: false, report: false });

  const suggestedStart = useMemo(() => earliestStart(todayIso, events), [todayIso, events]);
  const startDate = manualStart ?? suggestedStart;
  const endDate = addDaysIso(startDate, duration - 1);
  const plan = useMemo(
    () => planTrip({ startDate, endDate, today: todayIso, events }),
    [startDate, endDate, todayIso, events],
  );

  useEffect(() => {
    let alive = true;
    readJson<SubmittedState>(SUBMIT_KEY, { apply: false, report: false }).then((value) => {
      if (alive) setSubmitted(value);
    });
    return () => {
      alive = false;
    };
  }, []);

  const toggleSubmitted = useCallback(
    (key: keyof SubmittedState) => {
      setSubmitted((previous) => {
        const next = { ...previous, [key]: !previous[key] };
        void writeJson(SUBMIT_KEY, next);
        return next;
      });
    },
    [],
  );

  const startIso = plan.startDate;
  const stepStart = (days: number) => setManualStart(addDaysIso(startIso, days));

  return (
    <Screen
      title="서식 · 출결"
      subtitle="결석신고서 · 교외체험학습 · 위임장"
      right={
        <Pressable
          onPress={() => {
            // 웹에서 `/forms`로 바로 들어온 경우 돌아갈 화면이 없어 홈 탭으로 보낸다.
            if (navigation.canGoBack()) navigation.goBack();
            else navigation.navigate('MainTabs');
          }}
          accessibilityRole="button"
          accessibilityLabel="닫고 이전 화면으로"
          hitSlop={touch.hitSlop}
        >
          <Text style={[styles.back, { color: c.blue }]}>닫기</Text>
        </Pressable>
      }
    >
      {/* 규정 한 줄 — 화면에서 가장 먼저 보여 준다 */}
      <View style={[styles.ruleBanner, { backgroundColor: c.blueSoft, borderColor: c.blueSoft }]}>
        <Ionicons name="megaphone-outline" size={18} color={c.blueOnSoft} />
        <View style={styles.ruleText}>
          <Text style={[styles.ruleTitle, { color: c.blueOnSoft }]}>
            신청서는 3일 전, 결과보고서는 10일 이내
          </Text>
          <Text style={[styles.ruleBody, { color: c.blueOnSoft }]}>
            둘 다 담임 선생님께 제출해요. 결과보고서 기한은 휴일을 포함하고, 검정 볼펜이나 워드로
            작성합니다.
          </Text>
        </View>
      </View>

      {/* 마감 계산기 */}
      <SectionHeader title="교외체험학습 마감 계산기" caption="시작일을 고르면 제출 마감을 계산해요" />
      <Card>
        <View style={styles.fieldRow}>
          <Text style={[styles.fieldLabel, { color: c.secondaryText }]}>시작일</Text>
          <View style={styles.stepper}>
            <Pressable
              onPress={() => stepStart(-1)}
              accessibilityRole="button"
              accessibilityLabel="시작일 하루 앞으로"
              style={({ pressed }) => [styles.stepBtn, pressed && { backgroundColor: c.cardPressed }]}
            >
              <Ionicons name="chevron-back" size={18} color={c.blue} />
            </Pressable>
            <Pressable
              onPress={() => setManualStart(suggestedStart)}
              accessibilityRole="button"
              accessibilityLabel={`시작일 ${formatIsoLabel(startDate)}. 눌러서 가장 빠른 신청 가능일로`}
              style={styles.dateButton}
            >
              <Text style={[styles.dateText, { color: c.text }]}>{formatIsoLabel(startDate)}</Text>
              <Text style={[styles.dateHint, { color: c.secondaryText }]}>
                {manualStart === null ? '가장 빠른 신청 가능일' : '눌러서 빠른 날로'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => stepStart(1)}
              accessibilityRole="button"
              accessibilityLabel="시작일 하루 뒤로"
              style={({ pressed }) => [styles.stepBtn, pressed && { backgroundColor: c.cardPressed }]}
            >
              <Ionicons name="chevron-forward" size={18} color={c.blue} />
            </Pressable>
          </View>
        </View>

        <View style={styles.durationRow}>
          {DURATION_CHOICES.map((choice) => {
            const selected = choice === duration;
            return (
              <Pressable
                key={choice}
                onPress={() => setDuration(choice)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`체험학습 ${choice}일`}
                style={({ pressed }) => [
                  styles.durationChip,
                  {
                    backgroundColor: selected ? c.blue : c.inputFill,
                    borderColor: selected ? c.blue : 'transparent',
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.durationText, { color: selected ? c.white : c.text }]}>
                  {choice}일
                </Text>
              </Pressable>
            );
          })}
          <Text style={[styles.durationNote, { color: c.secondaryText }]}>
            평일 {plan.schoolDays}일
          </Text>
        </View>

        <View style={[styles.divider, { backgroundColor: c.separator }]} />

        <DeadlineRow
          icon="document-text-outline"
          label={plan.applyDeadline.label}
          hint={`시작 ${TRIP_RULES.applyDaysBefore}일 전까지 담임 제출`}
          date={plan.applyDeadline.date}
          dday={plan.applyDeadline.dday}
          passed={plan.applyDeadline.passed}
          c={c}
        />
        <DeadlineRow
          icon="checkmark-done-outline"
          label={plan.reportDeadline.label}
          hint={`종료 후 ${TRIP_RULES.reportDaysAfter}일(휴일 포함) 이내`}
          date={plan.reportDeadline.date}
          dday={plan.reportDeadline.dday}
          passed={plan.reportDeadline.passed}
          c={c}
          isLast
        />

        {plan.warnings.map((warning) => {
          const tone = warning.tone === 'red' ? c.redOnSoft : c.orangeOnSoft;
          const bg = warning.tone === 'red' ? c.redSoft : c.orangeSoft;
          return (
            <View key={warning.title} style={[styles.warning, { backgroundColor: bg }]}>
              <Ionicons name="alert-circle" size={16} color={tone} />
              <View style={styles.warningText}>
                <Text style={[styles.warningTitle, { color: tone }]}>{warning.title}</Text>
                <Text style={[styles.warningBody, { color: tone }]}>{warning.detail}</Text>
              </View>
            </View>
          );
        })}

        <Text style={[styles.footnote, { color: c.secondaryText }]}>
          규정으로 계산한 참고값이에요. 실제 허가 여부는 담임 선생님이 확인합니다.
        </Text>
      </Card>

      {/* 서식 모음 */}
      <SectionHeader
        title="서식 모음"
        caption="학교 홈페이지 공식 양식"
        actionLabel="서식 자료실"
        onPressAction={() => openOfficial(FORMS_BOARD_URL)}
      />
      <Card padded={false} style={styles.listCard}>
        {SCHOOL_FORMS.map((form, index) => (
          <FormRow
            key={form.id}
            form={form}
            c={c}
            isLast={index === SCHOOL_FORMS.length - 1}
          />
        ))}
      </Card>

      {/* 내 제출 체크 */}
      <SectionHeader title="내 제출 체크" caption="이 기기에만 저장돼요" />
      <Card>
        <CheckRow
          title="신청서 제출 완료"
          subtitle={`${formatIsoLabel(plan.applyDeadline.date)}까지 · 담임 선생님`}
          checked={submitted.apply}
          onToggle={() => toggleSubmitted('apply')}
        />
        <CheckRow
          title="결과보고서 제출 완료"
          subtitle={`${formatIsoLabel(plan.reportDeadline.date)}까지 · 사진·항공권 사본 첨부`}
          checked={submitted.report}
          onToggle={() => toggleSubmitted('report')}
          isLast
        />
      </Card>

      {/* 불인정 사유 */}
      <SectionHeader title="인정되지 않는 경우" caption="학교 공지 원문 기준" />
      <Card>
        {TRIP_REJECT_REASONS.map((reason, index) => (
          <View key={reason} style={styles.reasonRow}>
            <Text style={[styles.reasonIndex, { color: c.secondaryText }]}>{index + 1}</Text>
            <Text style={[styles.reasonText, { color: c.text }]}>{reason}</Text>
          </View>
        ))}
      </Card>

      <View style={styles.noteCard}>
        <Ionicons name="information-circle-outline" size={16} color={c.secondaryText} />
        <Text style={[styles.noteText, { color: c.secondaryText }]}>
          양식이 HWP라 앱 안에서는 미리보기가 안 돼요. 내려받아 한글·워드로 작성한 뒤 담임
          선생님께 제출해 주세요.
        </Text>
      </View>
    </Screen>
  );
}

/** 마감 한 줄 — 날짜 + D-day 알약 */
function DeadlineRow({
  icon,
  label,
  hint,
  date,
  dday,
  passed,
  c,
  isLast = false,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  hint: string;
  date: string;
  dday: number;
  passed: boolean;
  c: Palette;
  isLast?: boolean;
}) {
  const tone = passed ? 'red' : dday <= 3 ? 'orange' : 'blue';
  return (
    <View
      style={[
        stylesRow.row,
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
      ]}
    >
      <View style={[stylesRow.icon, { backgroundColor: passed ? c.redSoft : c.blueSoft }]}>
        <Ionicons name={icon} size={17} color={passed ? c.redOnSoft : c.blueOnSoft} />
      </View>
      <View style={stylesRow.body}>
        <Text style={[stylesRow.label, { color: c.text }]}>{label}</Text>
        <Text style={[stylesRow.hint, { color: c.secondaryText }]}>{hint}</Text>
      </View>
      <View style={stylesRow.right}>
        <Text style={[stylesRow.date, { color: c.text }]}>{formatIsoLabel(date)}</Text>
        <Pill label={ddayLabel(dday)} tone={tone} />
      </View>
    </View>
  );
}

/** 서식 한 줄 — 눌러서 공식 원문(첨부)을 연다 */
function FormRow({ form, c, isLast }: { form: SchoolForm; c: Palette; isLast: boolean }) {
  return (
    <Pressable
      onPress={() => openOfficial(form.url)}
      accessibilityRole="link"
      accessibilityLabel={`${form.title}, ${form.purpose}. 공식 홈페이지 열기`}
      style={({ pressed }) => [
        stylesRow.formRow,
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
        pressed && { backgroundColor: c.cardPressed },
      ]}
    >
      <View style={[stylesRow.icon, { backgroundColor: c.surface }]}>
        <Ionicons name={form.icon} size={18} color={c.blue} />
      </View>
      <View style={stylesRow.body}>
        <View style={stylesRow.titleLine}>
          <Text style={[stylesRow.label, { color: c.text }]} numberOfLines={1}>
            {form.title}
          </Text>
          {form.badge ? <Pill label={form.badge} tone="purple" /> : null}
          <Pill label={form.format} tone="gray" />
        </View>
        <Text style={[stylesRow.hint, { color: c.secondaryText }]} numberOfLines={2}>
          {form.purpose}
        </Text>
        {form.note ? (
          <Text style={[stylesRow.note, { color: c.orangeOnSoft }]} numberOfLines={2}>
            {form.note}
          </Text>
        ) : null}
      </View>
      <Ionicons name="open-outline" size={16} color={c.tertiaryText} />
    </Pressable>
  );
}

const stylesRow = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s12,
    paddingVertical: spacing.s12,
  },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  label: {
    ...typography.subhead,
    fontWeight: '600',
  },
  hint: {
    ...typography.caption,
  },
  note: {
    ...typography.caption2,
    marginTop: 1,
  },
  right: {
    alignItems: 'flex-end',
    gap: 4,
  },
  date: {
    ...typography.footnote,
    fontVariant: ['tabular-nums'],
  },
  formRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.s12,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.s12,
    minHeight: touch.min,
  },
  titleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    flexWrap: 'wrap',
  },
});

function createStyles(c: Palette) {
  return StyleSheet.create({
    back: {
      ...typography.subhead,
      fontWeight: '600',
      paddingVertical: spacing.xs,
    },
    ruleBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      padding: spacing.s12,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
    },
    ruleText: {
      flex: 1,
      gap: 2,
    },
    ruleTitle: {
      ...typography.footnote,
      fontWeight: '700',
    },
    ruleBody: {
      ...typography.caption,
      lineHeight: 16,
    },
    fieldRow: {
      gap: spacing.sm,
    },
    fieldLabel: {
      ...typography.captionBold,
    },
    stepper: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    stepBtn: {
      width: touch.min,
      height: touch.min,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
    },
    dateButton: {
      flex: 1,
      alignItems: 'center',
      gap: 1,
      paddingVertical: spacing.xs,
    },
    dateText: {
      ...typography.title3,
      fontVariant: ['tabular-nums'],
    },
    dateHint: {
      ...typography.caption2,
    },
    durationRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginTop: spacing.s12,
    },
    durationChip: {
      minHeight: 34,
      minWidth: 44,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.pill,
      borderWidth: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    durationText: {
      ...typography.footnote,
      fontWeight: '600',
    },
    durationNote: {
      ...typography.caption2,
      marginLeft: 'auto',
    },
    pressed: {
      opacity: 0.7,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      marginTop: spacing.s12,
    },
    warning: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      padding: spacing.s12,
      borderRadius: radius.sm,
      marginTop: spacing.sm,
    },
    warningText: {
      flex: 1,
      gap: 2,
    },
    warningTitle: {
      ...typography.footnote,
      fontWeight: '700',
    },
    warningBody: {
      ...typography.caption,
      lineHeight: 16,
    },
    footnote: {
      ...typography.caption2,
      marginTop: spacing.s12,
      lineHeight: 15,
    },
    listCard: {
      overflow: 'hidden',
    },
    reasonRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      paddingVertical: 5,
    },
    reasonIndex: {
      ...typography.caption,
      width: 14,
      textAlign: 'right',
      fontVariant: ['tabular-nums'],
    },
    reasonText: {
      ...typography.footnote,
      flex: 1,
      lineHeight: 19,
    },
    noteCard: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginTop: spacing.md,
      paddingHorizontal: spacing.xs,
    },
    noteText: {
      ...typography.caption2,
      flex: 1,
      lineHeight: 15,
    },
  });
}
