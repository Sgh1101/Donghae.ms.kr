import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Card from './Card';
import Pill from './Pill';
import {
  ROLE_LABEL,
  classLabelOf,
  previewAssignments,
  useTeacherAssignments,
  type AssignableRole,
} from '../data/useTeacherAssignments';
import { teacherRoster, type TeacherRole } from '../data/teacher';
import { iconSize, radius, spacing, touch, typography, useColors, type Palette } from '../theme';

/**
 * 담당 반 배정 패널 — 교사 승인 뒤에 학급·역할(담임/교과)을 정한다.
 *
 * - 교장·교감: 서버 `memberships`에 실제로 추가·수정·해제한다.
 * - 담임·교과: 조회만 (RLS도 학교 관리자만 쓰기를 허용한다).
 * - 미리보기: 더미 명단과 "미리보기" 안내만 보여 준다.
 *
 * 담임은 반당 한 명이라, 이미 담임이 있으면 조용히 바꾸지 않고
 * "먼저 해제해 주세요"라고 알린다.
 */
export default function TeacherAssignmentPanel({
  role,
  wide = false,
}: {
  role: TeacherRole;
  wide?: boolean;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const store = useTeacherAssignments(role);

  const teacherOptions = store.enabled
    ? store.teachers.map((teacher) => ({ id: teacher.profileId, name: teacher.name, subject: teacher.subject }))
    : teacherRoster.map((teacher) => ({ id: teacher.id, name: teacher.name, subject: teacher.subject }));

  const classOptions = store.enabled
    ? store.classes.map((row) => ({ id: row.id, label: classLabelOf(row) }))
    : teacherRoster
        .flatMap((teacher) => teacher.classes)
        .filter((label, index, all) => all.indexOf(label) === index)
        .map((label) => ({ id: label, label }));

  const assignments = store.enabled ? store.assignments : previewAssignments();

  const [teacherId, setTeacherId] = useState<string | null>(null);
  const [classId, setClassId] = useState<string | null>(null);
  const [nextRole, setNextRole] = useState<AssignableRole>('homeroom_teacher');
  const [message, setMessage] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const selectedTeacher = teacherOptions.find((item) => item.id === teacherId) ?? null;

  const run = async (work: () => Promise<void>, success: string) => {
    setBusyId('form');
    try {
      await work();
      setMessage(success);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '처리에 실패했어요.');
    } finally {
      setBusyId(null);
    }
  };

  const onAssign = () => {
    if (!store.enabled) {
      setMessage('미리보기예요. Supabase를 연결하고 로그인하면 실제로 저장됩니다.');
      return;
    }
    if (!teacherId || !classId) {
      setMessage('선생님과 반을 먼저 선택해 주세요.');
      return;
    }
    void run(async () => {
      await store.assign(teacherId, classId, nextRole);
      setMessage(`${selectedTeacher?.name ?? '선생님'} → ${classOptions.find((item) => item.id === classId)?.label ?? '반'} ${ROLE_LABEL[nextRole]} 배정을 저장했어요.`);
    }, '');
  };

  const onChangeRole = (assignmentId: string, target: AssignableRole) => {
    const assignment = assignments.find((item) => item.membershipId === assignmentId);
    if (!assignment) return;
    if (!store.enabled) {
      setMessage('미리보기예요. Supabase를 연결하고 로그인하면 실제로 저장됩니다.');
      return;
    }
    void run(async () => {
      await store.changeRole(assignment, target);
      setMessage(`${assignment.name} 선생님 · ${assignment.classLabel} 역할을 ${ROLE_LABEL[target]}(으)로 바꿨어요.`);
    }, '');
  };

  const onRemove = (assignmentId: string) => {
    const assignment = assignments.find((item) => item.membershipId === assignmentId);
    if (!assignment) return;
    if (!store.enabled) {
      setMessage('미리보기예요. Supabase를 연결하고 로그인하면 실제로 저장됩니다.');
      return;
    }
    Alert.alert(
      '배정 해제',
      `${assignment.name} 선생님의 ${assignment.classLabel} ${ROLE_LABEL[assignment.role as AssignableRole] ?? assignment.role} 배정을 해제할까요?\n해제하면 그 반 자료를 더 이상 수정할 수 없어요.`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '해제',
          style: 'destructive',
          onPress: () =>
            void run(async () => {
              await store.remove(assignment);
              setMessage(`${assignment.name} 선생님 · ${assignment.classLabel} 배정을 해제했어요.`);
            }, ''),
        },
      ],
    );
  };

  return (
    <View style={s.wrap}>
      <Card>
        <View style={s.headerRow}>
          <Text style={s.title}>담당 반 배정</Text>
          <Pill label={store.enabled ? `${assignments.length}건` : '미리보기'} tone={store.enabled ? 'blue' : 'gray'} />
        </View>
        <Text style={s.caption}>
          승인된 선생님에게 학급과 역할(담임·교과)을 지정해요. 배정된 반만 공지·수행평가·시간표 변경을 쓸 수
          있어요(서버 RLS가 강제).
        </Text>

        {!store.canAssign ? (
          <View style={s.lockedBox}>
            <Ionicons name="lock-closed-outline" size={16} color={c.secondaryText} />
            <Text style={s.lockedText}>
              담당 반 배정은 교장·교감만 할 수 있어요. 지금은 배정 현황만 볼 수 있어요.
            </Text>
          </View>
        ) : null}

        <View style={s.form}>
          <Text style={s.fieldLabel}>1. 선생님</Text>
          <View style={s.chipWrap}>
            {teacherOptions.length === 0 ? (
              <Text style={s.emptyInline}>승인된 선생님이 없어요. 먼저 교사 계정을 승인해 주세요.</Text>
            ) : null}
            {teacherOptions.map((teacher) => {
              const active = teacher.id === teacherId;
              return (
                <Pressable
                  key={teacher.id}
                  onPress={() => setTeacherId(teacher.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${teacher.name} 선생님 선택`}
                  style={({ pressed }) => [s.chip, active && s.chipActive, pressed && s.pressed]}
                >
                  <Text style={[s.chipText, active && s.chipTextActive]}>{teacher.name}</Text>
                  {teacher.subject ? (
                    <Text style={[s.chipSub, active && s.chipTextActive]}>{teacher.subject}</Text>
                  ) : null}
                </Pressable>
              );
            })}
          </View>

          <Text style={s.fieldLabel}>2. 반</Text>
          <View style={s.chipWrap}>
            {classOptions.map((option) => {
              const active = option.id === classId;
              return (
                <Pressable
                  key={option.id}
                  onPress={() => setClassId(option.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${option.label} 선택`}
                  style={({ pressed }) => [s.chip, active && s.chipActive, pressed && s.pressed]}
                >
                  <Text style={[s.chipText, active && s.chipTextActive]}>{option.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={s.fieldLabel}>3. 역할</Text>
          <View style={[s.roleRow, wide && s.roleRowWide]}>
            {(['homeroom_teacher', 'subject_teacher'] as AssignableRole[]).map((option) => {
              const active = option === nextRole;
              return (
                <Pressable
                  key={option}
                  onPress={() => setNextRole(option)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`${ROLE_LABEL[option]} 역할로 지정`}
                  style={({ pressed }) => [s.roleChip, active && s.roleChipActive, pressed && s.pressed]}
                >
                  <Ionicons
                    name={option === 'homeroom_teacher' ? 'star-outline' : 'book-outline'}
                    size={iconSize.footnote}
                    color={active ? c.blueOnSoft : c.secondaryText}
                  />
                  <Text style={[s.roleChipText, active && s.roleChipTextActive]}>{ROLE_LABEL[option]}</Text>
                </Pressable>
              );
            })}
            <Pressable
              onPress={onAssign}
              accessibilityRole="button"
              accessibilityLabel="선택한 선생님을 반에 배정"
              style={({ pressed }) => [s.primaryButton, pressed && s.pressed, busyId === 'form' && s.disabled]}
            >
              <Ionicons name="add-circle-outline" size={iconSize.footnote} color={c.white} />
              <Text style={s.primaryButtonText}>배정 저장</Text>
            </Pressable>
          </View>
        </View>

        {message ? (
          <Text accessibilityRole="alert" style={s.message}>
            {message}
          </Text>
        ) : null}
        {store.error ? (
          <Text accessibilityRole="alert" style={s.error}>
            {store.error}
          </Text>
        ) : null}
      </Card>

      <Card>
        <View style={s.headerRow}>
          <Text style={s.title}>현재 배정</Text>
          <Pill label={`${assignments.length}건`} tone="gray" />
        </View>
        <Text style={s.caption}>
          {store.loading
            ? '배정 현황을 불러오는 중…'
            : assignments.length === 0
              ? '아직 배정된 반이 없어요.'
              : '담임은 반당 한 명이에요. 담임을 바꾸려면 기존 담임 배정을 먼저 해제해 주세요.'}
        </Text>

        {assignments.map((assignment, index) => {
          const roleKey = assignment.role === 'homeroom_teacher' ? 'homeroom_teacher' : 'subject_teacher';
          const busy = busyId === assignment.membershipId;
          return (
            <View
              key={assignment.membershipId}
              style={[s.row, index === assignments.length - 1 && s.rowLast]}
            >
              <View style={s.rowText}>
                <Text style={s.rowTitle}>
                  {assignment.classLabel} · {assignment.name}
                </Text>
                <Text style={s.rowSub}>
                  {assignment.status === 'approved' ? '승인됨' : assignment.status === 'pending' ? '승인 대기' : '거절됨'}
                  {roleKey === 'homeroom_teacher' ? ' · 담임 권한' : ' · 교과 권한'}
                </Text>
              </View>
              <Pill label={ROLE_LABEL[roleKey]} tone={roleKey === 'homeroom_teacher' ? 'orange' : 'blue'} />
              {store.canAssign ? (
                <View style={s.rowActions}>
                  <Pressable
                    onPress={() => onChangeRole(assignment.membershipId, roleKey === 'homeroom_teacher' ? 'subject_teacher' : 'homeroom_teacher')}
                    accessibilityRole="button"
                    accessibilityLabel={`${assignment.name} 선생님 역할을 ${roleKey === 'homeroom_teacher' ? '교과' : '담임'}로 변경`}
                    disabled={busy}
                    style={({ pressed }) => [s.miniButtonGhost, pressed && s.pressed, busy && s.disabled]}
                  >
                    <Text style={s.miniButtonGhostText}>
                      {roleKey === 'homeroom_teacher' ? '교과로' : '담임으로'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => onRemove(assignment.membershipId)}
                    accessibilityRole="button"
                    accessibilityLabel={`${assignment.name} 선생님 ${assignment.classLabel} 배정 해제`}
                    disabled={busy}
                    style={({ pressed }) => [s.miniButtonDanger, pressed && s.pressed, busy && s.disabled]}
                  >
                    <Text style={s.miniButtonDangerText}>해제</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          );
        })}
      </Card>

      <Card>
        <View style={s.noteRow}>
          <Ionicons name="information-circle-outline" size={iconSize.footnote} color={c.blue} />
          <Text style={s.noteText}>
            배정은 `memberships`(반 + 역할)에 저장되고, 담임 배정은 학급의 담임 열과 프로필 직급까지 함께
            맞춰요. 교과 선생님은 배정된 반의 과목 자료만 쓸 수 있어요.
          </Text>
        </View>
      </Card>
    </View>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    wrap: { gap: spacing.md },
    headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    title: { ...typography.headline, color: c.text },
    caption: { ...typography.footnote, color: c.secondaryText, marginTop: spacing.xs, lineHeight: 20 },
    lockedBox: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.xs,
      marginTop: spacing.sm,
      padding: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: c.inputFill,
    },
    lockedText: { ...typography.caption, color: c.secondaryText, flex: 1, lineHeight: 17 },
    form: { marginTop: spacing.md, gap: spacing.xs },
    fieldLabel: { ...typography.captionBold, color: c.secondaryText, marginTop: spacing.xs },
    chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    chip: {
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xxs,
      paddingHorizontal: spacing.s12,
      paddingVertical: spacing.xs,
      borderRadius: radius.pill,
      backgroundColor: c.inputFill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.hairline,
    },
    chipActive: { backgroundColor: c.blueSoft, borderColor: c.blue },
    chipText: { ...typography.footnote, fontWeight: '600', color: c.text },
    chipSub: { ...typography.caption2, color: c.secondaryText },
    chipTextActive: { color: c.blueOnSoft },
    emptyInline: { ...typography.caption, color: c.secondaryText },
    roleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs, marginTop: spacing.xs },
    roleRowWide: { flexWrap: 'nowrap' },
    roleChip: {
      minHeight: touch.min,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xxs,
      paddingHorizontal: spacing.s12,
      borderRadius: radius.pill,
      backgroundColor: c.inputFill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.hairline,
    },
    roleChipActive: { backgroundColor: c.blueSoft, borderColor: c.blue },
    roleChipText: { ...typography.footnote, fontWeight: '600', color: c.secondaryText },
    roleChipTextActive: { color: c.blueOnSoft },
    primaryButton: {
      minHeight: touch.min,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      borderRadius: radius.pill,
      backgroundColor: c.blueSolid,
    },
    primaryButtonText: { ...typography.footnote, fontWeight: '700', color: c.white },
    message: { ...typography.caption, color: c.blueOnSoft, marginTop: spacing.sm, lineHeight: 18 },
    error: { ...typography.caption, color: c.red, marginTop: spacing.xs, lineHeight: 18 },
    row: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: spacing.xs,
      paddingVertical: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    rowLast: { borderBottomWidth: 0 },
    rowText: { flex: 1, minWidth: 140, gap: 1 },
    rowTitle: { ...typography.subhead, fontWeight: '600', color: c.text },
    rowSub: { ...typography.caption2, color: c.secondaryText },
    rowActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
    miniButtonGhost: {
      minHeight: 32,
      paddingHorizontal: spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.sm,
      backgroundColor: c.inputFill,
    },
    miniButtonGhostText: { ...typography.caption, fontWeight: '600', color: c.text },
    miniButtonDanger: {
      minHeight: 32,
      paddingHorizontal: spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.sm,
      backgroundColor: c.redSoft,
    },
    miniButtonDangerText: { ...typography.caption, fontWeight: '700', color: c.redOnSoft },
    noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
    noteText: { ...typography.caption, color: c.secondaryText, flex: 1, lineHeight: 17 },
    pressed: { opacity: 0.72 },
    disabled: { opacity: 0.5 },
  });
}
