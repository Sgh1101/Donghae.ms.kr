import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Pill from './Pill';
import type { TeacherQaStore } from '../data/useTeacherQa';
import type { QaItem } from '../types';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';

const MAX_ANSWER_LENGTH = 2000;

/**
 * 교사·관리자 공지 Q&A 답변 패널 (`/teacher`, `/admin`)
 *
 * 왼쪽: 질문 목록(반·작성자·시각) — 오른쪽: 답변 입력.
 * 화면 폭이 좁으면 한 단으로 쌓인다(`wide`는 PC 2단 안에서만 쓴다).
 * 서버 판정은 `0013`의 `notice_questions_update_teacher` + 트리거가 한다.
 */
export default function TeacherQaPanel({
  qa,
  wide = false,
}: {
  qa: TeacherQaStore;
  wide?: boolean;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [rowError, setRowError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmClearId, setConfirmClearId] = useState<string | null>(null);

  const startEdit = (item: QaItem) => {
    setEditingId(item.id);
    setDraft(item.answer?.text ?? '');
    setRowError('');
    setNotice('');
  };

  const cancelEdit = () => {
    setEditingId(null);
    setDraft('');
    setRowError('');
  };

  const save = async (item: QaItem) => {
    if (!draft.trim()) {
      setRowError('답변 내용을 입력해 주세요.');
      return;
    }
    setBusy(true);
    setRowError('');
    try {
      await qa.answer(item.id, draft);
      setNotice(item.answer ? '답변을 고쳤어요.' : '답변을 남겼어요. 학생 화면에 바로 보여요.');
      setEditingId(null);
      setDraft('');
    } catch (error) {
      setRowError(error instanceof Error ? error.message : '답변을 저장하지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  const clear = async (item: QaItem) => {
    setBusy(true);
    setRowError('');
    try {
      await qa.clearAnswer(item.id);
      setNotice('답변을 지웠어요. 질문은 그대로 남아 있어요.');
    } catch (error) {
      setRowError(error instanceof Error ? error.message : '답변을 지우지 못했어요.');
    } finally {
      setBusy(false);
      setConfirmClearId(null);
    }
  };

  return (
    <View style={s.wrap}>
      <View style={s.summaryRow}>
        <View style={s.summaryText}>
          <Text style={s.summaryStrong}>답변 대기 {qa.pendingCount}</Text>
          <Text style={s.summarySub}> · 답변 완료 {qa.answeredCount}</Text>
        </View>
        {qa.live ? (
          <Pressable
            onPress={() => {
              qa.reload();
              setNotice('');
            }}
            accessibilityRole="button"
            accessibilityLabel="질문 목록 새로 고치기"
            hitSlop={touch.hitSlop}
            style={({ pressed }) => [s.iconButton, pressed && s.pressed]}
          >
            <Ionicons name="refresh" size={16} color={c.blue} />
          </Pressable>
        ) : (
          <Pill label="미리보기" tone="gray" />
        )}
      </View>

      <Text style={s.caption}>
        담임·교과 선생님은 담당 반 질문, 교장·교감은 학교 전체 질문에 답할 수 있어요. 답변은
        학생 화면의 질문 아래에 바로 보여요.
      </Text>

      {notice ? (
        <Text style={s.notice} accessibilityRole="alert">
          {notice}
        </Text>
      ) : null}
      {qa.missingTable ? (
        <Text style={s.warn}>
          질문 표가 아직 서버에 없어요. `0013_notice_questions.sql`을 적용한 뒤에 답변할 수 있어요.
        </Text>
      ) : null}
      {qa.error ? (
        <Text style={s.warn} accessibilityRole="alert">
          {qa.error}
        </Text>
      ) : null}
      {qa.loading ? <Text style={s.muted}>질문을 불러오는 중…</Text> : null}

      {!qa.loading && !qa.error && !qa.missingTable && qa.items.length === 0 ? (
        <Text style={s.muted}>
          {qa.live
            ? '아직 우리 반 질문이 없어요. 학생이 질문을 남기면 여기에서 답할 수 있어요.'
            : '미리보기 질문이에요. 로그인하면 담당 반의 실제 질문이 보여요.'}
        </Text>
      ) : null}

      <View style={[s.list, wide && s.listWide]}>
        {qa.items.map((item) => {
          const editing = editingId === item.id;
          const confirming = confirmClearId === item.id;
          return (
            <View key={item.id} style={s.row}>
              <View style={s.metaRow}>
                {item.classLabel ? <Pill label={item.classLabel} tone="gray" /> : null}
                <Text style={s.author}>{item.authorLabel}</Text>
                <Text style={s.stamp}>{item.createdAt}</Text>
              </View>
              <Text style={s.question}>{item.question}</Text>

              {item.answer && !editing ? (
                <View style={s.answerBox}>
                  <View style={s.metaRow}>
                    <Ionicons name="chatbubble-ellipses" size={13} color={c.blueOnSoft} />
                    <Text style={s.answerAuthor}>{item.answer.author}</Text>
                    <Text style={s.stamp}>{item.answer.createdAt}</Text>
                  </View>
                  <Text style={s.answerText}>{item.answer.text}</Text>
                  <View style={s.actionRow}>
                    <SmallButton label="답변 고치기" onPress={() => startEdit(item)} tone="blue" />
                    <SmallButton
                      label={confirming ? '정말 지울까요?' : '답변 지우기'}
                      onPress={() => {
                        if (confirming) void clear(item);
                        else setConfirmClearId(item.id);
                      }}
                      tone="red"
                    />
                    {confirming ? (
                      <SmallButton label="취소" onPress={() => setConfirmClearId(null)} tone="gray" />
                    ) : null}
                  </View>
                </View>
              ) : null}

              {editing ? (
                <View style={s.editor}>
                  <TextInput
                    value={draft}
                    onChangeText={(value) => {
                      setDraft(value);
                      setRowError('');
                    }}
                    placeholder="학생에게 보일 답변을 입력해 주세요"
                    placeholderTextColor={c.tertiaryText}
                    multiline
                    maxLength={MAX_ANSWER_LENGTH}
                    accessibilityLabel="답변 내용"
                    style={s.input}
                  />
                  <View style={s.counterRow}>
                    <Text style={s.stamp}>
                      {draft.length}/{MAX_ANSWER_LENGTH}
                    </Text>
                  </View>
                  {rowError ? (
                    <Text style={s.warn} accessibilityRole="alert">
                      {rowError}
                    </Text>
                  ) : null}
                  <View style={s.actionRow}>
                    <Pressable
                      onPress={() => void save(item)}
                      disabled={busy}
                      accessibilityRole="button"
                      accessibilityLabel="답변 저장"
                      accessibilityState={{ disabled: busy }}
                      style={({ pressed }) => [
                        s.primaryButton,
                        pressed && s.pressed,
                        busy && s.disabled,
                      ]}
                    >
                      <Ionicons name="checkmark" size={16} color={c.white} />
                      <Text style={s.primaryText}>{busy ? '저장 중…' : '답변 저장'}</Text>
                    </Pressable>
                    <Pressable
                      onPress={cancelEdit}
                      accessibilityRole="button"
                      accessibilityLabel="답변 취소"
                      style={({ pressed }) => [s.secondaryButton, pressed && s.pressed]}
                    >
                      <Text style={s.secondaryText}>취소</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {!item.answer && !editing ? (
                <Pressable
                  onPress={() => startEdit(item)}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.authorLabel} 질문에 답변 달기`}
                  style={({ pressed }) => [s.replyButton, pressed && s.pressed]}
                >
                  <Ionicons name="arrow-undo-outline" size={15} color={c.blue} />
                  <Text style={s.replyText}>답변 달기</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </View>

      {!qa.live ? (
        <Text style={s.footnote}>
          미리보기예요. 로그인한 교사·관리자 화면에서는 담당 반 질문에 실제로 답변이 저장돼요.
        </Text>
      ) : null}
    </View>
  );
}

function SmallButton({
  label,
  onPress,
  tone,
}: {
  label: string;
  onPress: () => void;
  tone: 'blue' | 'red' | 'gray';
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const color = tone === 'red' ? c.red : tone === 'gray' ? c.secondaryText : c.blue;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={touch.hitSlop}
      style={({ pressed }) => [s.smallButton, pressed && s.pressed]}
    >
      <Text style={[s.smallButtonText, { color }]}>{label}</Text>
    </Pressable>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    wrap: { gap: spacing.s12 },
    summaryRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    summaryText: { flexDirection: 'row', alignItems: 'baseline', flexShrink: 1 },
    summaryStrong: { ...typography.subhead, fontWeight: '700', color: c.text },
    summarySub: { ...typography.footnote, color: c.secondaryText },
    iconButton: {
      minWidth: touch.min,
      minHeight: touch.min,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: c.blueSoft,
    },
    caption: { ...typography.footnote, color: c.secondaryText, lineHeight: 19 },
    notice: { ...typography.footnote, color: c.greenOnSoft, lineHeight: 19 },
    warn: { ...typography.footnote, color: c.redOnSoft, lineHeight: 19 },
    muted: { ...typography.footnote, color: c.secondaryText, lineHeight: 19 },
    list: { gap: spacing.sm },
    listWide: { gap: spacing.md },
    row: {
      gap: spacing.xs,
      paddingVertical: spacing.s12,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.separator,
    },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
    author: { ...typography.footnote, fontWeight: '600', color: c.text },
    stamp: { ...typography.caption2, color: c.secondaryText },
    question: { ...typography.body, color: c.text, lineHeight: 22 },
    answerBox: {
      gap: spacing.xs,
      marginTop: spacing.xs,
      padding: spacing.s12,
      borderRadius: radius.md,
      backgroundColor: c.blueSoft,
    },
    answerAuthor: { ...typography.footnote, fontWeight: '600', color: c.blueOnSoft },
    answerText: { ...typography.footnote, color: c.text, lineHeight: 20 },
    actionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
    smallButton: { minHeight: 32, justifyContent: 'center' },
    smallButtonText: { ...typography.footnote, fontWeight: '600' },
    editor: { gap: spacing.xs, marginTop: spacing.xs },
    input: {
      minHeight: 88,
      borderRadius: radius.md,
      backgroundColor: c.surface,
      paddingHorizontal: spacing.s12,
      paddingVertical: spacing.sm,
      ...typography.body,
      color: c.text,
      textAlignVertical: 'top',
    },
    counterRow: { flexDirection: 'row', justifyContent: 'flex-end' },
    primaryButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      minHeight: touch.min,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      backgroundColor: c.blueSolid,
    },
    primaryText: { ...typography.subhead, fontWeight: '600', color: c.white },
    secondaryButton: {
      minHeight: touch.min,
      paddingHorizontal: spacing.md,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.md,
      backgroundColor: c.surface,
    },
    secondaryText: { ...typography.subhead, fontWeight: '600', color: c.text },
    replyButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      alignSelf: 'flex-start',
      minHeight: 36,
      marginTop: 2,
    },
    replyText: { ...typography.footnote, fontWeight: '600', color: c.blue },
    footnote: { ...typography.caption, color: c.secondaryText, lineHeight: 16 },
    pressed: { opacity: 0.6 },
    disabled: { opacity: 0.5 },
  });
}
