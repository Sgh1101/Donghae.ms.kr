import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Card from './Card';
import GradientBackdrop from './GradientBackdrop';
import Pill from './Pill';
import { isSupabaseConfigured } from '../lib/supabase';
import { ROLE_LABEL, useAuth } from '../state/AuthProvider';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';

/**
 * 교사용 화면(`/teacher`·`/admin`)의 인증 게이트
 *
 * - Supabase 환경변수가 없으면 지금처럼 미리보기 화면을 그대로 보여 준다.
 * - 설정돼 있으면 이메일·비밀번호 로그인(또는 교사 자가 가입)을 거치고,
 *   **교장·교감이 승인한 교사**만 대시보드를 쓴다. (학생 계정은 차단)
 */
export default function TeacherAuthGate({ children }: { children: React.ReactNode }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmNotice, setConfirmNotice] = useState('');

  if (!isSupabaseConfigured) return <>{children}</>;

  const submit = async () => {
    setMessage('');
    setBusy(true);
    try {
      if (mode === 'login') {
        await auth.signInWithEmail(email, password);
        setPassword('');
      } else {
        const result = await auth.signUpTeacher({ name, subject, email, password });
        setConfirmNotice(
          result.needsEmailConfirmation
            ? `${result.email} 로 확인 메일을 보냈어요. 메일 확인 후 로그인해 주세요.`
            : '가입했어요. 교장·교감 승인을 기다려 주세요.',
        );
        setPassword('');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '처리하지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  const shell = (content: React.ReactNode) => (
    <View style={s.root}>
      <GradientBackdrop />
      <View style={s.stage}>{content}</View>
    </View>
  );

  if (!auth.ready) {
    return shell(<Text style={s.caption}>서버 연결을 확인하는 중…</Text>);
  }

  if (!auth.session) {
    return shell(
      <>
        <View style={s.brandRow}>
          <View style={s.brandMark}>
            <Ionicons name="school" size={20} color={c.white} />
          </View>
          <View>
            <Text style={s.brandTitle}>동해온 교사용</Text>
            <Text style={s.brandSub}>선생님 계정으로 로그인해 주세요</Text>
          </View>
        </View>

        <Card style={s.card}>
          <View style={s.segment}>
            <Pressable
              onPress={() => { setMode('login'); setMessage(''); }}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === 'login' }}
              style={[s.segmentChip, mode === 'login' && s.segmentChipActive]}
            >
              <Text style={[s.segmentText, mode === 'login' && s.segmentTextActive]}>로그인</Text>
            </Pressable>
            <Pressable
              onPress={() => { setMode('signup'); setMessage(''); }}
              accessibilityRole="tab"
              accessibilityState={{ selected: mode === 'signup' }}
              style={[s.segmentChip, mode === 'signup' && s.segmentChipActive]}
            >
              <Text style={[s.segmentText, mode === 'signup' && s.segmentTextActive]}>교사 가입</Text>
            </Pressable>
          </View>

          {mode === 'signup' ? (
            <>
              <Field label="이름" value={name} onChangeText={setName} placeholder="예: 김하늘" secure={false} s={s} />
              <Field label="담당 과목" value={subject} onChangeText={setSubject} placeholder="예: 수학" secure={false} s={s} />
            </>
          ) : null}

          <Field label="이메일" value={email} onChangeText={setEmail} placeholder="school@example.com" secure={false} s={s} keyboardType="email-address" />
          <Field label="비밀번호" value={password} onChangeText={setPassword} placeholder="8자 이상" secure s={s} />

          {message ? <Text accessibilityRole="alert" style={s.message}>{message}</Text> : null}
          {confirmNotice ? <Text style={s.notice}>{confirmNotice}</Text> : null}

          <Pressable
            onPress={() => void submit()}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={mode === 'login' ? '교사 로그인' : '교사 가입'}
            style={({ pressed }) => [s.primaryButton, pressed && s.pressed, busy && s.pressed]}
          >
            <Text style={s.primaryButtonText}>{busy ? '처리 중…' : mode === 'login' ? '로그인' : '가입하고 승인 요청'}</Text>
          </Pressable>
          <Text style={s.footnote}>
            교사 계정은 교장·교감 승인 후 사용할 수 있어요. 학생 계정으로는 교사용 화면에 들어올 수 없습니다.
          </Text>
        </Card>
      </>,
    );
  }

  if (!auth.profile) {
    return shell(
      <Card style={s.card}>
        <Text style={s.cardTitle}>프로필을 찾지 못했어요</Text>
        <Text style={s.caption}>
          계정은 있지만 profiles 행이 없어요. 가입을 마저 하거나 관리자에게 문의해 주세요.
        </Text>
        <Pressable onPress={() => void auth.refresh()} accessibilityRole="button" style={s.primaryButton}>
          <Text style={s.primaryButtonText}>다시 확인</Text>
        </Pressable>
        <Pressable onPress={() => auth.signOut().catch(() => undefined)} accessibilityRole="button" style={s.linkButton}>
          <Text style={s.linkText}>로그아웃</Text>
        </Pressable>
      </Card>,
    );
  }

  if (
    auth.role !== 'principal' &&
    auth.role !== 'vice_principal' &&
    auth.role !== 'homeroom_teacher' &&
    auth.role !== 'subject_teacher'
  ) {
    return shell(
      <Card style={s.card}>
        <Pill label={auth.role ? ROLE_LABEL[auth.role] : '계정'} tone="blue" />
        <Text style={s.cardTitle}>선생님 계정이 아니에요</Text>
        <Text style={s.caption}>
          현재 {auth.displayName ?? '이'} 계정으로 로그인되어 있어요. 교사용 화면은 승인된 교사 계정으로만 열 수 있습니다.
        </Text>
        <Pressable onPress={() => auth.signOut().catch(() => undefined)} accessibilityRole="button" style={s.primaryButton}>
          <Text style={s.primaryButtonText}>로그아웃</Text>
        </Pressable>
      </Card>,
    );
  }

  if (auth.status !== 'approved') {
    return shell(
      <Card style={s.card}>
        <Pill label={auth.status === 'rejected' ? '거절됨' : '승인 대기'} tone={auth.status === 'rejected' ? 'red' : 'orange'} />
        <Text style={s.cardTitle}>
          {auth.status === 'rejected' ? '교사 계정이 거절됐어요' : '교장·교감 승인을 기다리는 중이에요'}
        </Text>
        <Text style={s.caption}>
          {auth.displayName ?? '선생님'} · {auth.role ? ROLE_LABEL[auth.role] : '교사'} · {auth.school?.name ?? '학교'}
          {auth.profile.subject ? ` · ${auth.profile.subject}` : ''}
        </Text>
        <Pressable onPress={() => void auth.refresh()} accessibilityRole="button" style={s.primaryButton}>
          <Text style={s.primaryButtonText}>승인 상태 다시 확인</Text>
        </Pressable>
        <Pressable onPress={() => auth.signOut().catch(() => undefined)} accessibilityRole="button" style={s.linkButton}>
          <Text style={s.linkText}>로그아웃</Text>
        </Pressable>
      </Card>,
    );
  }

  return <>{children}</>;
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  secure,
  s,
  keyboardType,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  secure: boolean;
  s: ReturnType<typeof createStyles>;
  keyboardType?: React.ComponentProps<typeof TextInput>['keyboardType'];
}) {
  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={s.placeholder.color as string}
        secureTextEntry={secure}
        keyboardType={keyboardType}
        autoCapitalize="none"
        autoCorrect={false}
        accessibilityLabel={label}
        style={s.input}
      />
    </View>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.backdrop[0] },
    stage: { flex: 1, width: '100%', maxWidth: 460, alignSelf: 'center', paddingHorizontal: spacing.s24, paddingTop: spacing.xxl, gap: spacing.md },
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.s12, marginBottom: spacing.sm },
    brandMark: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: c.blueSolid, alignItems: 'center', justifyContent: 'center' },
    brandTitle: { ...typography.title3, color: c.text },
    brandSub: { ...typography.caption, color: c.secondaryText },
    card: { gap: spacing.s12, padding: spacing.lg },
    cardTitle: { ...typography.headline, color: c.text },
    caption: { ...typography.footnote, color: c.secondaryText, lineHeight: 20 },
    segment: { flexDirection: 'row', gap: spacing.xs, backgroundColor: c.inputFill, borderRadius: radius.pill, padding: 3 },
    segmentChip: { flex: 1, minHeight: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
    segmentChipActive: { backgroundColor: c.card },
    segmentText: { ...typography.footnote, fontWeight: '600', color: c.secondaryText },
    segmentTextActive: { color: c.text },
    field: { gap: spacing.xs },
    fieldLabel: { ...typography.footnote, fontWeight: '600', color: c.text },
    input: { minHeight: touch.min, borderRadius: radius.md, backgroundColor: c.inputFill, paddingHorizontal: spacing.s12, paddingVertical: 10, ...typography.body, color: c.text },
    placeholder: { color: c.secondaryText },
    message: { ...typography.footnote, color: c.red, lineHeight: 19 },
    notice: { ...typography.footnote, color: c.blueOnSoft, lineHeight: 19 },
    primaryButton: { minHeight: touch.min, borderRadius: radius.md, backgroundColor: c.blueSolid, paddingHorizontal: spacing.md, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
    primaryButtonText: { ...typography.subhead, color: c.white, fontWeight: '600' },
    pressed: { opacity: 0.72 },
    footnote: { ...typography.caption, color: c.secondaryText, lineHeight: 17 },
    linkButton: { minHeight: touch.min, alignItems: 'center', justifyContent: 'center' },
    linkText: { ...typography.footnote, color: c.blueOnSoft, fontWeight: '600' },
  });
}
