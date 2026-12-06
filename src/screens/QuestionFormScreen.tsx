import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Card from '../components/Card';
import Screen from '../components/Screen';
import { useQaStore } from '../data/QaContext';
import { describeSupabaseError } from '../lib/supabase';
import type { RootStackParamList } from '../navigation/types';
import { useAuth } from '../state/AuthProvider';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'QuestionForm'>;
const MAX_QUESTION_LENGTH = 400;
const MIN_QUESTION_LENGTH = 5;

export default function QuestionFormScreen({ route, navigation }: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const { questionId } = route.params;
  const { items, serverBacked, missingTable, createQuestion, updateQuestion } = useQaStore();
  const existingQuestion = questionId ? items.find((item) => item.id === questionId) : undefined;
  const isEditing = Boolean(questionId);
  const canEdit = !isEditing || Boolean(existingQuestion?.isMine);
  const [question, setQuestion] = useState(existingQuestion?.question ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = () => {
    const trimmed = question.trim();
    if (trimmed.length < MIN_QUESTION_LENGTH) {
      setError(`질문을 ${MIN_QUESTION_LENGTH}자 이상 입력해 주세요.`);
      return;
    }
    if (isEditing && !(existingQuestion?.isMine && questionId)) {
      setError('본인이 작성한 질문만 수정할 수 있어요.');
      return;
    }
    setSaving(true);
    const save = isEditing && questionId ? updateQuestion(questionId, trimmed) : createQuestion(trimmed);
    void save
      .then(() => navigation.goBack())
      .catch((saveError: unknown) => {
        setError(describeSupabaseError(saveError));
        setSaving(false);
      });
  };

  const saveNote = serverBacked
    ? missingTable
      ? '질문 표가 아직 서버에 없어요. 0013을 적용한 뒤에 저장돼요.'
      : '질문은 우리 반 서버에 저장돼요. 부적절한 글은 신고할 수 있어요.'
    : auth.serverMode
      ? '승인된 반 소속이 있어야 질문을 서버에 남길 수 있어요.'
      : '미리보기에서는 질문이 이 실행 중에만 남아요. 로그인하면 서버에 저장돼요.';

  return (
    <Screen
      title={isEditing ? '질문 수정' : '질문 작성'}
      subtitle="공지 Q&A · 우리 반"
      right={
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="질문 작성 취소"
          hitSlop={touch.hitSlop}
          style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
        >
          <Text style={styles.cancelText}>취소</Text>
        </Pressable>
      }
    >
      {!canEdit ? (
        <Card>
          <Ionicons name="lock-closed-outline" size={typography.headline.fontSize} color={c.tertiaryText} />
          <Text style={styles.noticeTitle}>수정할 수 없는 질문이에요</Text>
          <Text style={styles.noticeBody}>
            질문이 삭제되었거나 본인이 작성한 글이 아닙니다. 목록으로 돌아가 다시 확인해 주세요.
          </Text>
          <PrimaryButton
            label="목록으로 돌아가기"
            onPress={() => navigation.goBack()}
            styles={styles}
            iconColor={c.white}
          />
        </Card>
      ) : (
        <>
          <Card>
            <Text style={styles.fieldLabel}>질문 내용</Text>
            <TextInput
              value={question}
              onChangeText={(value) => {
                setQuestion(value);
                if (error) setError('');
              }}
              placeholder="공지에서 궁금한 점을 적어 주세요."
              placeholderTextColor={c.secondaryText}
              multiline
              maxLength={MAX_QUESTION_LENGTH}
              textAlignVertical="top"
              accessibilityLabel="질문 내용 입력"
              accessibilityHint={`최대 ${MAX_QUESTION_LENGTH}자까지 입력할 수 있습니다.`}
              style={styles.input}
            />
            <View style={styles.inputFooter}>
              {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : <View />}
              <Text style={styles.counter}>{question.length}/{MAX_QUESTION_LENGTH}</Text>
            </View>
          </Card>

          <Card style={styles.guidanceCard}>
            <View style={styles.guidanceRow}>
              <Ionicons name="shield-checkmark-outline" size={typography.headline.fontSize} color={c.blue} />
              <Text style={styles.guidanceText}>
                다른 학생을 존중하는 표현을 사용해 주세요. 실명, 전화번호 등 개인정보는 적지 마세요.
              </Text>
            </View>
          </Card>

          <PrimaryButton
            label={saving ? '저장 중…' : isEditing ? '수정 완료' : '질문 등록'}
            onPress={handleSave}
            disabled={saving}
            styles={styles}
            iconColor={c.white}
          />
          <Text style={styles.demoNote}>{saveNote}</Text>
        </>
      )}
    </Screen>
  );
}

function PrimaryButton({
  label,
  onPress,
  disabled,
  styles,
  iconColor,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  styles: ReturnType<typeof createStyles>;
  iconColor: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      hitSlop={touch.hitSlop}
      style={({ pressed }) => [styles.primaryButton, pressed && styles.buttonPressed]}
    >
      <Text style={styles.primaryButtonText}>{label}</Text>
      <Ionicons name="arrow-forward" size={typography.body.fontSize} color={iconColor} />
    </Pressable>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    cancelButton: {
      minHeight: touch.min,
      minWidth: touch.min,
      justifyContent: 'center',
      alignItems: 'flex-end',
      paddingHorizontal: spacing.xs,
    },
    cancelText: {
      ...typography.footnote,
      color: c.blue,
      fontWeight: '600',
    },
    fieldLabel: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.text,
      marginBottom: spacing.sm,
    },
    input: {
      minHeight: touch.min * 4,
      maxHeight: touch.min * 6,
      // 좁은 화면에서 입력창이 카드 밖으로 밀려나지 않게 (ChatScreen 입력창과 같은 보정)
      minWidth: 0,
      width: '100%',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.hairline,
      borderRadius: radius.md,
      padding: spacing.md,
      ...typography.body,
      color: c.text,
      backgroundColor: c.inputFill,
    },
    inputFooter: {
      minHeight: touch.minCompact,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginTop: spacing.xs,
    },
    errorText: {
      ...typography.footnote,
      color: c.red,
    },
    counter: {
      ...typography.footnote,
      color: c.secondaryText,
      marginLeft: 'auto',
    },
    guidanceCard: {
      marginTop: spacing.md,
      marginBottom: spacing.lg,
    },
    guidanceRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    guidanceText: {
      ...typography.footnote,
      color: c.secondaryText,
      flex: 1,
      // react-native-web flex 기본 minWidth:auto 때문에 wrap되지 않고 카드를 넘어가던 문제
      minWidth: 0,
    },
    primaryButton: {
      minHeight: touch.min + spacing.sm,
      borderRadius: radius.md,
      backgroundColor: c.blueSolid,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.lg,
    },
    primaryButtonText: {
      ...typography.headline,
      color: c.white,
    },
    buttonPressed: {
      transform: [{ scale: 0.99 }],
    },
    pressed: {
      backgroundColor: c.cardPressed,
      borderRadius: radius.sm,
    },
    demoNote: {
      ...typography.footnote,
      color: c.secondaryText,
      textAlign: 'center',
      marginTop: spacing.md,
      paddingHorizontal: spacing.sm,
    },
    noticeCard: {
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.lg,
    },
    noticeTitle: {
      ...typography.headline,
      color: c.text,
      textAlign: 'center',
    },
    noticeBody: {
      ...typography.footnote,
      color: c.secondaryText,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
  });
}
