import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Card from './Card';
import Pill from './Pill';
import { isValidTime, useOfficeHours } from '../data/officeHours';
import { useAuth } from '../state/AuthProvider';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';

/**
 * 선생님 개인톡 상담 시간 설정 카드
 *
 * - 선생님 계정(설정 → 이 카드, `/teacher` 홈)에서 시작·종료 시각을 정한다. (기본 08:30~16:30)
 * - 근무시간 외에 학생·학부모가 개인톡을 보내면 자동 안내가 뜬다.
 * - 서버 모드에서는 `teacher_office_hours`(0007)에 저장되어 모든 학생·학부모에게 적용되고,
 *   로그인 전·오프라인에서는 기기 저장값을 쓴다.
 */
export default function OfficeHoursCard({ compact = false }: { compact?: boolean }) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const isTeacherRole = Boolean(auth.role && auth.role !== 'student' && auth.role !== 'parent');
  const { hours, openNow, outOfOfficeNotice, setHours, mode, saving, saveError } = useOfficeHours({
    serverSync: isTeacherRole,
  });
  const [start, setStart] = useState(hours.start);
  const [end, setEnd] = useState(hours.end);
  const [message, setMessage] = useState<string | null>(null);

  // 다른 화면에서 바뀐 값이 있으면 입력칸도 따라간다.
  useEffect(() => {
    setStart(hours.start);
    setEnd(hours.end);
  }, [hours.start, hours.end]);

  const save = () => {
    const nextStart = start.trim();
    const nextEnd = end.trim();
    if (!isValidTime(nextStart) || !isValidTime(nextEnd)) {
      setMessage('시각은 HH:MM 형식으로 입력해 주세요. (예: 08:30)');
      return;
    }
    setHours({ start: nextStart, end: nextEnd, enabled: hours.enabled });
    setMessage(`상담 시간을 ${nextStart}~${nextEnd}로 저장했어요.`);
  };

  return (
    <Card style={compact ? undefined : styles.card}>
      <View style={styles.header}>
        <View style={styles.iconBadge}>
          <Ionicons name="time-outline" size={18} color={c.blue} />
        </View>
        <View style={styles.headerText}>
          <Text style={styles.title}>개인톡 상담 시간</Text>
          <Text style={styles.subtitle}>
            근무시간 외에 학생·학부모가 개인톡을 보내면 자동 안내를 보여 줘요.
          </Text>
        </View>
        <Pill label={openNow ? '상담 가능' : '근무시간 외'} tone={openNow ? 'green' : 'orange'} />
      </View>

      <View style={styles.timeRow}>
        <View style={styles.timeField}>
          <Text style={styles.fieldLabel}>시작</Text>
          <TextInput
            value={start}
            onChangeText={(value) => {
              setStart(value);
              setMessage(null);
            }}
            placeholder="08:30"
            placeholderTextColor={c.secondaryText}
            accessibilityLabel="상담 시작 시각"
            maxLength={5}
            autoCapitalize="none"
            style={styles.input}
          />
        </View>
        <Text style={styles.tilde}>~</Text>
        <View style={styles.timeField}>
          <Text style={styles.fieldLabel}>종료</Text>
          <TextInput
            value={end}
            onChangeText={(value) => {
              setEnd(value);
              setMessage(null);
            }}
            placeholder="16:30"
            placeholderTextColor={c.secondaryText}
            accessibilityLabel="상담 종료 시각"
            maxLength={5}
            autoCapitalize="none"
            style={styles.input}
          />
        </View>
        <Pressable
          onPress={save}
          accessibilityRole="button"
          accessibilityLabel="상담 시간 저장"
          style={({ pressed }) => [styles.saveButton, pressed && styles.pressed]}
        >
          <Text style={styles.saveText}>저장</Text>
        </Pressable>
      </View>

      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>근무시간 외 자동 안내</Text>
        <Switch
          value={hours.enabled}
          onValueChange={(value) => {
            setHours({ ...hours, enabled: value });
            setMessage(null);
          }}
          trackColor={{ false: c.fill, true: c.green }}
          thumbColor={c.white}
          ios_backgroundColor={c.fill}
          accessibilityLabel="근무시간 외 자동 안내"
        />
      </View>

      {message ? <Text style={styles.message}>{message}</Text> : null}
      {saving ? <Text style={styles.note}>서버에 저장하는 중…</Text> : null}
      {saveError ? <Text style={styles.error}>{saveError}</Text> : null}
      {outOfOfficeNotice ? (
        <View style={styles.preview}>
          <Ionicons name="moon-outline" size={14} color={c.orangeOnSoft} />
          <Text style={styles.previewText}>{outOfOfficeNotice}</Text>
        </View>
      ) : (
        <Text style={styles.previewIn}>
          지금은 상담 가능 시간이에요. ({hours.start}~{hours.end})
        </Text>
      )}
      <Text style={styles.note}>
        {mode === 'server'
          ? '선생님 계정에 저장됐어요 · 모든 학생·학부모의 개인톡 화면에 적용됩니다.'
          : '지금은 이 기기에 저장돼요. 로그인하면 선생님 계정 값으로 모든 학생에게 적용됩니다.'}
      </Text>
    </Card>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    card: {
      marginTop: spacing.sm,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.s12,
    },
    iconBadge: {
      width: 34,
      height: 34,
      borderRadius: radius.sm,
      backgroundColor: c.blueSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    headerText: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    title: {
      ...typography.headline,
      color: c.text,
    },
    subtitle: {
      ...typography.footnote,
      color: c.secondaryText,
      lineHeight: 19,
    },
    timeRow: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: spacing.sm,
      marginTop: spacing.s12,
    },
    timeField: {
      flex: 1,
      minWidth: 0,
      gap: spacing.xs,
    },
    fieldLabel: {
      ...typography.caption,
      fontWeight: '600',
      color: c.secondaryText,
    },
    input: {
      minHeight: touch.min,
      borderRadius: radius.md,
      backgroundColor: c.inputFill,
      paddingHorizontal: spacing.s12,
      paddingVertical: 10,
      ...typography.body,
      color: c.text,
      fontVariant: ['tabular-nums'],
    },
    tilde: {
      ...typography.body,
      color: c.secondaryText,
      paddingBottom: 12,
    },
    saveButton: {
      minHeight: touch.min,
      borderRadius: radius.md,
      backgroundColor: c.blue,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
    },
    saveText: {
      ...typography.subhead,
      fontWeight: '600',
      color: c.white,
    },
    switchRow: {
      minHeight: touch.min,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.sm,
    },
    switchLabel: {
      ...typography.body,
      color: c.text,
    },
    message: {
      ...typography.footnote,
      color: c.greenOnSoft,
      marginTop: spacing.xs,
    },
    error: {
      ...typography.footnote,
      color: c.orangeOnSoft,
      marginTop: spacing.xs,
      lineHeight: 18,
    },
    preview: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      backgroundColor: c.orangeSoft,
      borderRadius: radius.md,
      padding: spacing.s12,
      marginTop: spacing.sm,
    },
    previewText: {
      ...typography.footnote,
      color: c.orangeOnSoft,
      flex: 1,
      lineHeight: 19,
    },
    previewIn: {
      ...typography.footnote,
      color: c.greenOnSoft,
      marginTop: spacing.sm,
    },
    note: {
      ...typography.caption,
      color: c.secondaryText,
      marginTop: spacing.sm,
      lineHeight: 17,
    },
    pressed: {
      opacity: 0.7,
    },
  });
}
