import React, { useMemo, useState } from 'react';
import { Alert, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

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
import { REPORT_REASONS, type ReportReason } from '../data/supabaseRepo';
import { describeSupabaseError } from '../lib/supabase';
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
  const insets = useSafeAreaInsets();
  const [blockedIds, setBlockedIds] = useState<Record<string, boolean>>({});
  const [reporting, setReporting] = useState<QaItem | null>(null);
  const [qaNotice, setQaNotice] = useState('');
  const {
    items: qaItems,
    loading: qaLoading,
    error: qaError,
    serverBacked,
    missingTable,
    deleteQuestion,
    reportQuestion,
    blockQuestionAuthor,
  } = useQaStore();
  const auth = useAuth();
  const { assignments, examScopes, source, loading } = useContent();
  const checklist = useChecklist();

  const doneCount = checklist.doneCount;

  const visibleQa = qaItems.filter((item) => !blockedIds[item.id]);
  const reportGoesToServer = serverBacked && !missingTable;

  const handleReport = (reason: ReportReason) => {
    const target = reporting;
    setReporting(null);
    if (!target) return;
    if (!reportGoesToServer) {
      setQaNotice('미리보기에서는 신고가 이 기기에만 남고 운영자에게 전달되지 않습니다.');
      return;
    }
    void reportQuestion(target.id, reason)
      .then(() => setQaNotice(`'${reason}' 사유로 신고했어요. 운영자가 24시간 안에 검토합니다.`))
      .catch((error: unknown) => setQaNotice(describeSupabaseError(error)));
  };

  const handleBlock = (item: QaItem) => {
    if (!serverBacked) {
      setBlockedIds((prev) => ({ ...prev, [item.id]: true }));
      setQaNotice('이 글을 가렸어요. 미리보기에서는 이 기기에만 남습니다.');
      return;
    }
    if (!item.authorId) {
      setQaNotice('작성자를 찾지 못해 차단하지 못했어요.');
      return;
    }
    void blockQuestionAuthor(item.authorId)
      .then(() => setQaNotice('이 작성자를 차단했어요. 다음에도 그 글은 보이지 않습니다.'))
      .catch((error: unknown) => setQaNotice(describeSupabaseError(error)));
  };

  const handleDeleteQuestion = (item: QaItem) => {
    Alert.alert('질문 삭제', '삭제한 질문은 되돌릴 수 없어요. 삭제할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          void deleteQuestion(item.id).catch((error: unknown) => {
            Alert.alert('삭제하지 못했어요', describeSupabaseError(error));
          });
        },
      },
    ]);
  };

  const emptyQaText = (() => {
    if (qaLoading) return '질문을 불러오는 중…';
    if (qaError) return qaError;
    if (missingTable) return '질문 저장이 아직 서버에 적용되지 않았어요. 적용 후에 우리 반 질문이 보여요.';
    if (qaItems.length > 0) return '차단한 작성자의 글만 남아 있어요.';
    if (auth.serverMode && !auth.isApproved) return '승인되면 우리 반 질문을 볼 수 있어요.';
    if (auth.serverMode && !auth.classId) return '소속 반이 정해지면 질문을 볼 수 있어요.';
    return '아직 질문이 없어요. 질문하기를 눌러 남겨 주세요.';
  })();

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
      {qaNotice ? <Text style={styles.qaNotice}>{qaNotice}</Text> : null}
      {visibleQa.length === 0 ? (
        <Card>
          <Text style={styles.emptyText}>{emptyQaText}</Text>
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
                onPress={() => setReporting(item)}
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

      <Modal
        visible={reporting !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setReporting(null)}
      >
        <Pressable
          style={styles.overlay}
          onPress={() => setReporting(null)}
          accessibilityRole="button"
          accessibilityLabel="신고 닫기"
        >
          <Pressable
            style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}
            onPress={() => undefined}
          >
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>신고 사유 선택</Text>
            <Text style={styles.sheetCaption}>
              {reportGoesToServer
                ? '신고는 운영자에게 전달되고, 24시간 안에 검토합니다.'
                : '미리보기에서는 신고가 이 기기에만 남고 운영자에게 전달되지 않습니다.'}
            </Text>
            {REPORT_REASONS.map((reason) => (
              <Pressable
                key={reason}
                onPress={() => handleReport(reason)}
                accessibilityRole="button"
                accessibilityLabel={`${reason}로 신고`}
                style={({ pressed }) => [styles.sheetRow, pressed && styles.pressed]}
              >
                <Ionicons name="flag-outline" size={iconSize.footnote} color={c.blue} />
                <Text style={styles.sheetRowText}>{reason}</Text>
              </Pressable>
            ))}
            <Pressable
              onPress={() => setReporting(null)}
              accessibilityRole="button"
              accessibilityLabel="취소"
              style={({ pressed }) => [styles.sheetCancel, pressed && styles.pressed]}
            >
              <Text style={styles.sheetCancelText}>취소</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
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
    qaNotice: {
      ...typography.footnote,
      color: c.secondaryText,
      marginBottom: spacing.sm,
    },
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: c.overlay,
    },
    sheet: {
      backgroundColor: c.card,
      borderTopWidth: 1,
      borderColor: c.glassBorder,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 36,
      height: 5,
      borderRadius: 3,
      backgroundColor: c.hairline,
      marginBottom: spacing.sm,
    },
    sheetTitle: {
      ...typography.headline,
      color: c.text,
      marginBottom: 2,
    },
    sheetCaption: {
      ...typography.footnote,
      color: c.secondaryText,
      marginBottom: spacing.xs,
    },
    sheetRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s12,
      minHeight: touch.min,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.separator,
    },
    sheetRowText: {
      ...typography.body,
      color: c.text,
    },
    sheetCancel: {
      minHeight: touch.min,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: spacing.s12,
      backgroundColor: c.surface,
    },
    sheetCancelText: {
      ...typography.subhead,
      fontWeight: '600',
      color: c.text,
    },
  });
}
