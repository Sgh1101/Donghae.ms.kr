import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';

import Card from '../components/Card';
import CheckRow from '../components/CheckRow';
import ConnectionBadge from '../components/ConnectionBadge';
import ListRow from '../components/ListRow';
import Pill from '../components/Pill';
import ProgressBar from '../components/ProgressBar';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { schoolProfile } from '../data/sample';
import { useChecklist } from '../data/useChecklist';
import { useQaStore } from '../data/QaContext';
import { useAuth } from '../state/AuthProvider';
import { useContent } from '../state/ContentProvider';
import type { ClassNavigationProp } from '../navigation/types';
import { iconSize, radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import type { QaItem } from '../types';

function ddayTone(dday: number): 'red' | 'orange' | 'blue' {
  if (dday <= 1) return 'red';
  if (dday <= 3) return 'orange';
  return 'blue';
}

export default function ClassScreen() {
  const navigation = useNavigation<ClassNavigationProp>();
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [blockedIds, setBlockedIds] = useState<Record<string, boolean>>({});
  const { items: qaItems, deleteQuestion } = useQaStore();
  const auth = useAuth();
  const { assignments, examScopes, source, loading } = useContent();
  const checklist = useChecklist();

  const doneCount = checklist.doneCount;

  const visibleQa = qaItems.filter((item) => !blockedIds[item.id]);

  const handleReport = (item: QaItem) => {
    Alert.alert(
      '신고하기',
      '데모 버전입니다. Phase 3에서 서버로 접수되며, 운영자는 신고된 글을 24시간 안에 검토합니다.',
      [{ text: '확인', style: 'cancel' }],
    );
    void item;
  };

  const handleBlock = (item: QaItem) => {
    setBlockedIds((prev) => ({ ...prev, [item.id]: true }));
  };

  const handleDeleteQuestion = (item: QaItem) => {
    Alert.alert('질문 삭제', '삭제한 질문은 되돌릴 수 없어요. 삭제할까요?', [
      { text: '취소', style: 'cancel' },
      { text: '삭제', style: 'destructive', onPress: () => deleteQuestion(item.id) },
    ]);
  };

  return (
    <Screen title="우리 반" subtitle={`${auth.classLabel ?? schoolProfile.classLabel} · ${schoolProfile.homeroomTeacher}`}>
      <ConnectionBadge />

      {/* 수행평가 · 과제 */}
      <SectionHeader title="수행평가 · 과제" caption="마감이 가까운 순서" />
      <View style={styles.assignmentList}>
        {assignments.length === 0 ? (
          <Card>
            <Text style={styles.emptyText}>
              {loading ? '수행평가를 불러오는 중…' : source === 'server' ? '아직 등록된 수행평가가 없어요.' : '수행평가가 없어요.'}
            </Text>
          </Card>
        ) : null}
        {assignments.map((assignment) => (
          <Card key={assignment.id}>
            <View style={styles.assignmentHeader}>
              <View style={styles.subjectRow}>
                <View style={styles.subjectDot} />
                <Text style={styles.subject}>{assignment.subject}</Text>
                <Pill
                  label={assignment.kind === '수행평가' ? '수행평가' : '과제'}
                  tone={assignment.kind === '수행평가' ? 'purple' : 'gray'}
                />
              </View>
              {/* D-day 알약은 옅은 바탕 + 진한 글자(색 대비 4.5:1 이상) —
                  solid(흰 글자)는 주황이 갈색으로 보여 긴박감만 색으로 전달한다 */}
              <Pill label={`D-${assignment.dday}`} tone={ddayTone(assignment.dday)} />
            </View>
            <Text style={styles.assignmentTitle}>{assignment.title}</Text>
            {assignment.description ? (
              <Text style={styles.assignmentDescription}>{assignment.description}</Text>
            ) : null}
            <Text style={styles.assignmentDue}>마감 {assignment.due}</Text>
          </Card>
        ))}
      </View>

      {/* 시험 범위 */}
      <SectionHeader title="기말고사 시험 범위" caption="12월 15일(화) 시작" />
      <Card>
        {examScopes.length === 0 ? (
          <Text style={styles.emptyText}>
            {loading ? '시험 범위를 불러오는 중…' : source === 'server' ? '아직 등록된 시험 범위가 없어요.' : '시험 범위가 없어요.'}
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

      {/* 제출 종이 체크리스트 — 서버 모드에서는 `submissions`에 저장된다 */}
      <SectionHeader
        title="제출 종이 체크리스트"
        caption={`${doneCount} / ${checklist.items.length} 완료`}
      />
      <Card>
        <View style={styles.progressBlock}>
          <ProgressBar value={checklist.items.length ? doneCount / checklist.items.length : 0} />
          <Text style={styles.progressLabel}>
            {checklist.items.length === 0
              ? checklist.loading
                ? '제출물을 불러오는 중…'
                : checklist.source === 'server'
                  ? '아직 등록된 제출물이 없어요. 선생님이 수행평가·과제를 올리면 여기에 보여요.'
                  : '제출물이 없어요.'
              : doneCount === checklist.items.length
                ? '모두 제출 완료! 🎉'
                : `${checklist.items.length - doneCount}개 남았어요`}
          </Text>
          {checklist.source === 'server' ? (
            <Text style={styles.progressLabel}>체크하면 서버에 저장돼요 · 다른 기기에서도 그대로 보여요</Text>
          ) : null}
        </View>
        {checklist.items.map((item, index) => (
          <CheckRow
            key={item.id}
            title={item.title}
            subtitle={`${item.subject} · ${item.due}${item.note ? ` · ${item.note}` : ''}`}
            checked={checklist.isChecked(item)}
            onToggle={() => void checklist.toggle(item)}
            isLast={index === checklist.items.length - 1}
          />
        ))}
        {checklist.error ? <Text style={styles.checklistError}>{checklist.error}</Text> : null}
      </Card>

      {/* 공지 Q&A */}
      <SectionHeader
        title="공지 Q&A"
        caption="질문·답변 · 신고·차단 가능"
        actionLabel="질문하기"
        onPressAction={() => navigation.navigate('QuestionForm', {})}
      />
      {visibleQa.length === 0 ? (
        <Card>
          <Text style={styles.emptyText}>차단한 작성자의 글만 남아 있어요.</Text>
        </Card>
      ) : (
        visibleQa.map((item) => (
          <Card key={item.id} style={styles.qaCard}>
            <View style={styles.qaHeader}>
              <View style={styles.avatar}>
                <Ionicons name="person" size={iconSize.footnote} color={c.secondaryText} />
              </View>
              <Text style={styles.qaAuthor}>{item.authorLabel}</Text>
              <Text style={styles.qaDate}>{item.createdAt}</Text>
            </View>
            <Text style={styles.qaQuestion}>{item.question}</Text>

            {item.answer ? (
              <View style={styles.answerBox}>
                <View style={styles.answerHeader}>
                  <Ionicons name="shield-checkmark" size={iconSize.footnote} color={c.blue} />
                  <Text style={styles.answerAuthor}>{item.answer.author}</Text>
                  <Text style={styles.qaDate}>{item.answer.createdAt}</Text>
                </View>
                <Text style={styles.answerText}>{item.answer.text}</Text>
              </View>
            ) : (
              <Pill label="답변 대기" tone="gray" style={styles.waitingPill} />
            )}

            <View style={styles.qaActions}>
              {item.isMine ? (
                <>
                  <Pressable
                    onPress={() => navigation.navigate('QuestionForm', { questionId: item.id })}
                    accessibilityRole="button"
                    accessibilityLabel="내 질문 수정하기"
                    hitSlop={touch.hitSlop}
                    style={({ pressed }) => [styles.qaAction, pressed && styles.pressed]}
                  >
                    <Ionicons name="create-outline" size={iconSize.footnote} color={c.blue} />
                    <Text style={styles.editQaActionText}>수정</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => handleDeleteQuestion(item)}
                    accessibilityRole="button"
                    accessibilityLabel="내 질문 삭제하기"
                    hitSlop={touch.hitSlop}
                    style={({ pressed }) => [styles.qaAction, pressed && styles.pressed]}
                  >
                    <Ionicons name="trash-outline" size={iconSize.footnote} color={c.red} />
                    <Text style={styles.deleteQaActionText}>삭제</Text>
                  </Pressable>
                </>
              ) : null}
              <Pressable
                onPress={() => handleReport(item)}
                accessibilityRole="button"
                accessibilityLabel="이 글 신고하기"
                hitSlop={touch.hitSlop}
                style={({ pressed }) => [styles.qaAction, pressed && styles.pressed]}
              >
                <Ionicons name="flag-outline" size={iconSize.footnote} color={c.secondaryText} />
                <Text style={styles.qaActionText}>신고</Text>
              </Pressable>
              <Pressable
                onPress={() => handleBlock(item)}
                accessibilityRole="button"
                accessibilityLabel="이 작성자 차단하기"
                hitSlop={touch.hitSlop}
                style={({ pressed }) => [styles.qaAction, pressed && styles.pressed]}
              >
                <Ionicons name="ban-outline" size={iconSize.footnote} color={c.secondaryText} />
                <Text style={styles.qaActionText}>차단</Text>
              </Pressable>
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    assignmentList: {
      gap: spacing.s12,
    },
    assignmentHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.sm,
    },
    subjectRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    subjectDot: {
      width: spacing.sm,
      height: spacing.sm,
      borderRadius: spacing.xs,
      backgroundColor: c.blue,
    },
    subject: {
      ...typography.caption,
      fontWeight: '600',
      color: c.secondaryText,
    },
    assignmentTitle: {
      ...typography.headline,
      color: c.text,
    },
    assignmentDescription: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: spacing.xs,
    },
    assignmentDue: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: spacing.sm,
    },
    progressBlock: {
      paddingBottom: spacing.md,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
      gap: spacing.sm,
    },
    progressLabel: {
      ...typography.footnote,
      color: c.secondaryText,
    },
    emptyText: {
      ...typography.subhead,
      color: c.secondaryText,
      textAlign: 'center',
    },
    checklistError: {
      ...typography.caption,
      color: c.red,
      marginTop: spacing.sm,
    },
    qaCard: {
      marginBottom: spacing.s12,
    },
    qaHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.sm,
    },
    avatar: {
      width: spacing.s24,
      height: spacing.s24,
      borderRadius: spacing.s12,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
    },
    qaAuthor: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.text,
    },
    qaDate: {
      ...typography.caption2,
      color: c.secondaryText,
      marginLeft: 'auto',
    },
    qaQuestion: {
      ...typography.body,
      color: c.text,
    },
    answerBox: {
      marginTop: spacing.md,
      backgroundColor: c.blueSoft,
      borderRadius: radius.md,
      padding: spacing.s12,
    },
    answerHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.xs,
    },
    answerAuthor: {
      ...typography.caption,
      fontWeight: '600',
      color: c.blueOnSoft,
    },
    answerText: {
      ...typography.footnote,
      color: c.text,
    },
    waitingPill: {
      marginTop: spacing.md,
    },
    qaActions: {
      flexDirection: 'row',
      justifyContent: 'flex-end',
      gap: spacing.sm,
      marginTop: spacing.sm,
    },
    qaAction: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      minHeight: touch.min,
      minWidth: touch.min,
      paddingHorizontal: spacing.sm,
    },
    qaActionText: {
      ...typography.caption,
      fontWeight: '600',
      color: c.secondaryText,
    },
    editQaActionText: {
      ...typography.caption,
      fontWeight: '600',
      color: c.blue,
    },
    deleteQaActionText: {
      ...typography.caption,
      fontWeight: '600',
      color: c.red,
    },
    pressed: {
      backgroundColor: c.cardPressed,
      borderRadius: radius.sm,
    },
  });
}
