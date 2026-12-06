import React, { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Card from '../components/Card';
import CheckRow from '../components/CheckRow';
import ListRow from '../components/ListRow';
import Pill from '../components/Pill';
import ProgressBar from '../components/ProgressBar';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import {
  assignments,
  checklistItems,
  examScopes,
  qaItems,
  schoolProfile,
} from '../data/sample';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import type { QaItem } from '../types';

function ddayTone(dday: number): 'red' | 'orange' | 'blue' {
  if (dday <= 1) return 'red';
  if (dday <= 3) return 'orange';
  return 'blue';
}

export default function ClassScreen() {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const [blockedIds, setBlockedIds] = useState<Record<string, boolean>>({});

  const doneCount = useMemo(
    () => checklistItems.filter((item) => checkedItems[item.id]).length,
    [checkedItems],
  );

  const visibleQa = qaItems.filter((item) => !blockedIds[item.id]);

  const toggleItem = (id: string) => {
    setCheckedItems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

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

  return (
    <Screen title="우리 반" subtitle={`${schoolProfile.classLabel} · ${schoolProfile.homeroomTeacher}`}>
      {/* 수행평가 · 과제 */}
      <SectionHeader title="수행평가 · 과제" caption="마감이 가까운 순서" />
      <View style={styles.assignmentList}>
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
        {examScopes.map((scope, index) => (
          <ListRow
            key={scope.id}
            title={scope.subject}
            subtitle={scope.note ? `${scope.range} · ${scope.note}` : scope.range}
            isLast={index === examScopes.length - 1}
          />
        ))}
      </Card>

      {/* 제출 종이 체크리스트 */}
      <SectionHeader
        title="제출 종이 체크리스트"
        caption={`${doneCount} / ${checklistItems.length} 완료`}
      />
      <Card>
        <View style={styles.progressBlock}>
          <ProgressBar value={checklistItems.length ? doneCount / checklistItems.length : 0} />
          <Text style={styles.progressLabel}>
            {doneCount === checklistItems.length
              ? '모두 제출 완료! 🎉'
              : `${checklistItems.length - doneCount}개 남았어요`}
          </Text>
        </View>
        {checklistItems.map((item, index) => (
          <CheckRow
            key={item.id}
            title={item.title}
            subtitle={`${item.subject} · ${item.due}${item.note ? ` · ${item.note}` : ''}`}
            checked={Boolean(checkedItems[item.id])}
            onToggle={() => toggleItem(item.id)}
            isLast={index === checklistItems.length - 1}
          />
        ))}
      </Card>

      {/* 공지 Q&A */}
      <SectionHeader
        title="공지 Q&A"
        caption="질문·답변 · 신고·차단 가능"
        actionLabel="질문하기"
        onPressAction={() =>
          Alert.alert('질문하기', '질문 작성 화면은 Phase 2에서 연결됩니다.')
        }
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
                <Ionicons name="person" size={14} color={c.secondaryText} />
              </View>
              <Text style={styles.qaAuthor}>{item.authorLabel}</Text>
              <Text style={styles.qaDate}>{item.createdAt}</Text>
            </View>
            <Text style={styles.qaQuestion}>{item.question}</Text>

            {item.answer ? (
              <View style={styles.answerBox}>
                <View style={styles.answerHeader}>
                  <Ionicons name="shield-checkmark" size={14} color={c.blue} />
                  <Text style={styles.answerAuthor}>{item.answer.author}</Text>
                  <Text style={styles.qaDate}>{item.answer.createdAt}</Text>
                </View>
                <Text style={styles.answerText}>{item.answer.text}</Text>
              </View>
            ) : (
              <Pill label="답변 대기" tone="gray" style={styles.waitingPill} />
            )}

            <View style={styles.qaActions}>
              <Pressable
                onPress={() => handleReport(item)}
                accessibilityRole="button"
                accessibilityLabel="이 글 신고하기"
                hitSlop={touch.hitSlop}
                style={({ pressed }) => [styles.qaAction, pressed && styles.pressed]}
              >
                <Ionicons name="flag-outline" size={14} color={c.secondaryText} />
                <Text style={styles.qaActionText}>신고</Text>
              </Pressable>
              <Pressable
                onPress={() => handleBlock(item)}
                accessibilityRole="button"
                accessibilityLabel="이 작성자 차단하기"
                hitSlop={touch.hitSlop}
                style={({ pressed }) => [styles.qaAction, pressed && styles.pressed]}
              >
                <Ionicons name="ban-outline" size={14} color={c.secondaryText} />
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
      gap: 10,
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
      gap: 6,
    },
    subjectDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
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
      marginTop: 4,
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
    qaCard: {
      marginBottom: 10,
    },
    qaHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 8,
    },
    avatar: {
      width: 24,
      height: 24,
      borderRadius: 12,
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
      gap: 5,
      marginBottom: 4,
    },
    answerAuthor: {
      ...typography.caption,
      fontWeight: '600',
      color: c.blueOnSoft,
    },
    answerText: {
      ...typography.footnote,
      color: c.text,
      lineHeight: 20,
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
      gap: 3,
      minHeight: touch.min,
      minWidth: touch.min,
      paddingHorizontal: spacing.sm,
    },
    qaActionText: {
      ...typography.caption,
      fontWeight: '600',
      color: c.secondaryText,
    },
    pressed: {
      backgroundColor: c.cardPressed,
      borderRadius: radius.sm,
    },
  });
}
