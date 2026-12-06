import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import Card from '../components/Card';
import Pill from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { useAuth } from '../state/AuthProvider';
import { requestAccountDeletion } from '../data/supabaseRepo';
import type { RootStackParamList } from '../navigation/types';
import { iconSize, radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import {
  DELETION_NOTICE,
  MINOR_CONSENT_NOTICE,
  PRIVACY_COLLECTION,
  PRIVACY_CONTACT,
  PRIVACY_EFFECTIVE_DATE,
  PRIVACY_RETENTION_NOTES,
  PRIVACY_VERSION,
  clearDeletionRequest,
  loadDeletionRequest,
  saveDeletionRequest,
  type DeletionRequest,
} from '../data/privacy';

type DeletionStep = 'intro' | 'confirm' | 'done';

/**
 * 개인정보처리방침 — `/privacy`
 *
 * Play 스토어 출시에 필요한 ① 수집 항목·보관·파기·문의처 ② 계정 탈퇴 요청/확인
 * ③ 만 14세 미만 보호자 동의 안내를 한 화면에 담는다.
 *
 * 설정 화면과 로그인·가입 화면에서 링크로 들어온다. (`privacy` 딥링크도 같은 화면)
 * 탈퇴는 '탈퇴'를 직접 입력해야 접수되는 확인 절차를 둔다. 지금은 접수 기록을 기기에
 * 남기고, 서버(0008)를 적용하면 접수 테이블로 옮긴다.
 */
export default function PrivacyScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();

  const [step, setStep] = useState<DeletionStep>('intro');
  const [confirmText, setConfirmText] = useState('');
  const [request, setRequest] = useState<DeletionRequest | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void loadDeletionRequest().then((saved) => {
      if (!alive || !saved) return;
      setRequest(saved);
      setStep('done');
    });
    return () => {
      alive = false;
    };
  }, []);

  const submitDeletion = async () => {
    if (confirmText.trim() !== '탈퇴') {
      setMessage("확인을 위해 '탈퇴'라고 정확히 입력해 주세요.");
      return;
    }
    const saved: DeletionRequest = {
      confirmText: '탈퇴',
      email: auth.session?.user.email ?? null,
      requestedAt: new Date().toISOString(),
    };
    await saveDeletionRequest(saved);
    setRequest(saved);
    setStep('done');
    setConfirmText('');
    if (auth.serverMode) {
      try {
        await requestAccountDeletion();
        setMessage('서버에 탈퇴 요청을 접수했어요.');
      } catch (error) {
        setMessage(
          `서버 접수는 0008 적용 뒤 켜져요. 지금은 이 기기에 기록했어요. (${
            error instanceof Error ? error.message : '알 수 없는 오류'
          })`,
        );
      }
    } else {
      setMessage(null);
    }
  };

  const cancelDeletion = async () => {
    await clearDeletionRequest();
    setRequest(null);
    setStep('intro');
    setMessage(null);
  };

  const requestedLabel = request
    ? new Date(request.requestedAt).toLocaleString('ko-KR', {
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <Screen
      title="개인정보처리방침"
      subtitle={`동해온 · ${PRIVACY_EFFECTIVE_DATE} 시행 (${PRIVACY_VERSION})`}
      right={
        navigation.canGoBack() ? (
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="이전 화면으로 돌아가기"
            hitSlop={touch.hitSlop}
            style={({ pressed }) => [s.headerButton, pressed && s.pressed]}
          >
            <Ionicons name="chevron-back" size={iconSize.footnote} color={c.blue} />
            <Text style={s.headerButtonText}>뒤로</Text>
          </Pressable>
        ) : undefined
      }
    >
      <Card style={s.summaryCard}>
        <View style={s.summaryRow}>
          <View style={s.summaryIcon}>
            <Ionicons name="shield-checkmark-outline" size={20} color={c.greenOnSoft} />
          </View>
          <View style={s.summaryText}>
            <Text style={s.summaryTitle}>꼭 필요한 정보만 모아요</Text>
            <Text style={s.summaryBody}>
              학교 생활 안내·반 톡에 필요한 정보만 수집하고, 회원 탈퇴를 요청하면 7일 안에
              삭제해요. 만 14세 미만 학생은 보호자 동의를 받아요.
            </Text>
          </View>
        </View>
      </Card>

      {/* 1. 수집 항목 */}
      <SectionHeader title="1. 수집하는 개인정보" caption="목적 · 항목 · 보관 기간" />
      <Card padded={false}>
        {PRIVACY_COLLECTION.map((row, index) => (
          <View key={row.purpose} style={[s.row, index < PRIVACY_COLLECTION.length - 1 && s.divider]}>
            <Text style={s.rowPurpose}>{row.purpose}</Text>
            <Text style={s.rowItems}>{row.items}</Text>
            <Text style={s.rowRetention}>보관 {row.retention}</Text>
          </View>
        ))}
      </Card>

      {/* 2. 보관·파기 */}
      <SectionHeader title="2. 보관과 파기" caption="목적이 끝나면 바로 파기" />
      <Card>
        {PRIVACY_RETENTION_NOTES.map((note) => (
          <View key={note} style={s.bulletRow}>
            <View style={s.bullet} />
            <Text style={s.bulletText}>{note}</Text>
          </View>
        ))}
      </Card>

      {/* 3. 만 14세 미만 */}
      <SectionHeader title="3. 만 14세 미만 학생 보호자 동의" caption="개인정보 보호법 제22조의2" />
      <Card>
        {MINOR_CONSENT_NOTICE.map((note) => (
          <View key={note} style={s.bulletRow}>
            <View style={[s.bullet, { backgroundColor: c.orange }]} />
            <Text style={s.bulletText}>{note}</Text>
          </View>
        ))}
      </Card>

      {/* 4. 계정 탈퇴 */}
      <SectionHeader title="4. 계정 탈퇴" caption="요청 → 확인 → 7일 안 처리" />
      <Card>
        {step === 'done' && request ? (
          <>
            <View style={s.doneRow}>
              <Ionicons name="checkmark-circle" size={22} color={c.greenOnSoft} />
              <View style={s.doneText}>
                <Text style={s.doneTitle}>탈퇴 요청이 접수됐어요</Text>
                <Text style={s.doneBody}>{requestedLabel} 접수 · 7일 안에 처리돼요.</Text>
              </View>
              <Pill label="접수됨" tone="green" />
            </View>
            {message ? <Text style={s.serverNote}>{message}</Text> : null}
            <Text style={s.delNote}>
              {request.email
                ? `${request.email} 로 처리 결과를 알려 드려요.`
                : '로그인 전 요청이라 계정 이메일을 확인할 수 없어요. 담임 선생님께도 알려 주세요.'}
            </Text>
            <Text style={s.modeNote}>
              지금은 요청 기록을 이 기기에 저장해요. 서버를 연결하면 접수 기록이 서버로 전송돼요.
            </Text>
            <Pressable
              onPress={() => void cancelDeletion()}
              accessibilityRole="button"
              accessibilityLabel="탈퇴 요청 취소"
              style={({ pressed }) => [s.secondaryButton, pressed && s.pressed]}
            >
              <Text style={s.secondaryText}>요청 취소</Text>
            </Pressable>
          </>
        ) : step === 'confirm' ? (
          <>
            <Text style={s.delTitle}>정말 탈퇴할까요?</Text>
            <Text style={s.delNote}>
              아래에 <Text style={s.bold}>탈퇴</Text>라고 입력해야 요청이 접수돼요. 접수 뒤 7일 안에
              계정과 프로필이 삭제돼요.
            </Text>
            <TextInput
              value={confirmText}
              onChangeText={(value) => {
                setConfirmText(value);
                setMessage(null);
              }}
              placeholder="탈퇴"
              placeholderTextColor={c.secondaryText}
              accessibilityLabel="탈퇴 확인 입력"
              maxLength={4}
              style={s.input}
            />
            {message ? <Text accessibilityRole="alert" style={s.errorText}>{message}</Text> : null}
            <View style={s.buttonRow}>
              <Pressable
                onPress={() => {
                  setStep('intro');
                  setConfirmText('');
                  setMessage(null);
                }}
                accessibilityRole="button"
                accessibilityLabel="탈퇴 취소"
                style={({ pressed }) => [s.secondaryButton, s.flexButton, pressed && s.pressed]}
              >
                <Text style={s.secondaryText}>그만두기</Text>
              </Pressable>
              <Pressable
                onPress={() => void submitDeletion()}
                accessibilityRole="button"
                accessibilityLabel="탈퇴 요청 접수"
                style={({ pressed }) => [s.dangerButton, s.flexButton, pressed && s.pressed]}
              >
                <Text style={s.dangerText}>탈퇴 요청 접수</Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            {DELETION_NOTICE.map((note) => (
              <View key={note} style={s.bulletRow}>
                <View style={[s.bullet, { backgroundColor: c.red }]} />
                <Text style={s.bulletText}>{note}</Text>
              </View>
            ))}
            <Pressable
              onPress={() => setStep('confirm')}
              accessibilityRole="button"
              accessibilityLabel="계정 탈퇴 요청 시작"
              style={({ pressed }) => [s.dangerButton, pressed && s.pressed]}
            >
              <Text style={s.dangerText}>계정 탈퇴 요청</Text>
            </Pressable>
          </>
        )}
      </Card>

      {/* 5. 문의처 */}
      <SectionHeader title="5. 문의처" caption="개인정보 보호책임자" />
      <Card>
        <Text style={s.contactTitle}>{PRIVACY_CONTACT.officer}</Text>
        <Text style={s.contactBody}>{PRIVACY_CONTACT.channel}</Text>
        <Text style={s.contactBody}>{PRIVACY_CONTACT.response}</Text>
      </Card>

      <Text style={s.footnote}>
        이 방침은 앱 안 설정 → 개인정보처리방침과 웹 주소 `/privacy` 에서 항상 볼 수 있어요.
        내용을 바꾸면 시행일과 버전을 함께 올려요.
      </Text>
    </Screen>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    headerButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      minHeight: touch.min,
      paddingHorizontal: spacing.xs,
    },
    headerButtonText: {
      ...typography.footnote,
      color: c.blue,
    },
    summaryCard: {
      marginTop: spacing.sm,
    },
    summaryRow: {
      flexDirection: 'row',
      gap: spacing.s12,
      alignItems: 'flex-start',
    },
    summaryIcon: {
      width: 40,
      height: 40,
      borderRadius: radius.sm,
      backgroundColor: c.greenSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    summaryText: {
      flex: 1,
      gap: 2,
    },
    summaryTitle: {
      ...typography.headline,
      color: c.text,
    },
    summaryBody: {
      ...typography.footnote,
      color: c.secondaryText,
      lineHeight: 20,
    },
    row: {
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.s12,
      gap: 3,
    },
    divider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    rowPurpose: {
      ...typography.footnote,
      fontWeight: '700',
      color: c.blueOnSoft,
    },
    rowItems: {
      ...typography.footnote,
      color: c.text,
      lineHeight: 19,
    },
    rowRetention: {
      ...typography.caption,
      color: c.secondaryText,
    },
    bulletRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      alignItems: 'flex-start',
      paddingVertical: 3,
    },
    bullet: {
      width: 5,
      height: 5,
      borderRadius: 3,
      backgroundColor: c.blue,
      marginTop: 7,
    },
    bulletText: {
      ...typography.footnote,
      color: c.text,
      flex: 1,
      lineHeight: 20,
    },
    delTitle: {
      ...typography.headline,
      color: c.text,
      marginBottom: spacing.xs,
    },
    delNote: {
      ...typography.footnote,
      color: c.secondaryText,
      lineHeight: 20,
      marginTop: spacing.xs,
    },
    bold: {
      fontWeight: '700',
      color: c.text,
    },
    input: {
      minHeight: touch.min,
      borderRadius: radius.md,
      backgroundColor: c.inputFill,
      paddingHorizontal: spacing.s12,
      paddingVertical: 10,
      ...typography.body,
      color: c.text,
      marginTop: spacing.sm,
    },
    errorText: {
      ...typography.footnote,
      color: c.redOnSoft,
      marginTop: spacing.xs,
    },
    buttonRow: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginTop: spacing.sm,
    },
    flexButton: {
      flex: 1,
    },
    dangerButton: {
      minHeight: touch.min,
      borderRadius: radius.md,
      backgroundColor: c.redSoft,
      borderWidth: 1,
      borderColor: c.red,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: spacing.sm,
      paddingHorizontal: spacing.md,
    },
    dangerText: {
      ...typography.subhead,
      fontWeight: '600',
      color: c.redOnSoft,
    },
    secondaryButton: {
      minHeight: touch.min,
      borderRadius: radius.md,
      backgroundColor: c.inputFill,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: spacing.sm,
      paddingHorizontal: spacing.md,
    },
    secondaryText: {
      ...typography.subhead,
      fontWeight: '600',
      color: c.blueOnSoft,
    },
    doneRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    doneText: {
      flex: 1,
      gap: 2,
    },
    doneTitle: {
      ...typography.headline,
      color: c.text,
    },
    doneBody: {
      ...typography.footnote,
      color: c.secondaryText,
    },
    modeNote: {
      ...typography.caption,
      color: c.secondaryText,
      marginTop: spacing.sm,
      lineHeight: 17,
    },
    serverNote: {
      ...typography.footnote,
      color: c.blueOnSoft,
      marginTop: spacing.sm,
      lineHeight: 19,
    },
    contactTitle: {
      ...typography.subhead,
      fontWeight: '600',
      color: c.text,
    },
    contactBody: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: spacing.xs,
      lineHeight: 20,
    },
    footnote: {
      ...typography.caption,
      color: c.secondaryText,
      textAlign: 'center',
      marginTop: spacing.md,
      lineHeight: 18,
    },
    pressed: {
      opacity: 0.7,
    },
  });
}
