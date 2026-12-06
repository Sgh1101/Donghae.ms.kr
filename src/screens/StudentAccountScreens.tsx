import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Card from '../components/Card';
import Screen from '../components/Screen';
import type { AdminStackParamList } from '../navigation/AdminStackTypes';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';

type HubProps = NativeStackScreenProps<AdminStackParamList, 'StudentAccount'>;
type LoginProps = NativeStackScreenProps<AdminStackParamList, 'StudentLogin'>;
type SignupProps = NativeStackScreenProps<AdminStackParamList, 'StudentSignup'>;
type ApprovalProps = NativeStackScreenProps<AdminStackParamList, 'StudentApproval'>;
type SettingsProps = NativeStackScreenProps<AdminStackParamList, 'StudentSettings'>;

export function StudentAccountScreen({ navigation }: HubProps) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);

  return (
    <Screen title="학생 계정" subtitle="가입과 로그인 · 화면 미리보기">
      <PreviewNotice styles={styles} />
      <Card style={styles.cardGap}>
        <View style={styles.headingRow}>
          <View style={styles.iconBadge}>
            <Ionicons name="person-circle-outline" size={22} color={c.blue} />
          </View>
          <View style={styles.copyBlock}>
            <Text style={styles.cardTitle}>동해온 학생 계정</Text>
            <Text style={styles.bodyText}>학번으로 가입하고 담당 교사 또는 관리자의 승인을 받아요.</Text>
          </View>
        </View>
        <ActionButton label="로그인" onPress={() => navigation.navigate('StudentLogin')} styles={styles} />
        <ActionButton
          label="학생 계정 만들기"
          onPress={() => navigation.navigate('StudentSignup')}
          styles={styles}
          secondary
        />
      </Card>

      <Card style={styles.cardGap}>
        <Text style={styles.cardTitle}>계정 메뉴 미리보기</Text>
        <Text style={styles.bodyText}>승인 대기 상태와 내 정보·비밀번호 설정 화면을 확인할 수 있어요.</Text>
        <ActionButton
          label="승인 대기 화면 보기"
          onPress={() => navigation.navigate('StudentApproval')}
          styles={styles}
          secondary
        />
        <ActionButton
          label="내 정보·비밀번호 설정 보기"
          onPress={() => navigation.navigate('StudentSettings')}
          styles={styles}
          secondary
        />
      </Card>
      <Text style={styles.footnote}>현재 계정 기능은 화면 미리보기이며, 가입·로그인·설정 정보는 저장되지 않아요.</Text>
    </Screen>
  );
}

export function StudentLoginScreen({ navigation }: LoginProps) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [studentId, setStudentId] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');

  const previewLogin = () => {
    if (!studentId.trim() || !password) {
      setMessage('학번과 비밀번호를 모두 입력해 주세요.');
      return;
    }
    setStudentId('');
    setPassword('');
    setMessage('서버 연결 전 미리보기라 로그인 요청은 전송되지 않았어요.');
  };

  return (
    <Screen title="학생 로그인" subtitle="승인된 학생 계정으로 로그인해요">
      <PreviewNotice styles={styles} />
      <Card style={styles.formCard}>
        <Field
          label="학번"
          value={studentId}
          onChangeText={(value) => { setStudentId(value); setMessage(''); }}
          placeholder="학년·반·번호"
          accessibilityLabel="학번 입력"
          keyboardType="number-pad"
          maxLength={6}
          styles={styles}
        />
        <Field
          label="비밀번호"
          value={password}
          onChangeText={(value) => { setPassword(value); setMessage(''); }}
          placeholder="비밀번호"
          accessibilityLabel="비밀번호 입력"
          secureTextEntry
          styles={styles}
        />
        {message ? <Text accessibilityRole="alert" style={styles.feedback}>{message}</Text> : null}
        <ActionButton label="로그인 미리보기" onPress={previewLogin} styles={styles} />
      </Card>
      <Card style={styles.cardGap}>
        <Text style={styles.bodyText}>아직 계정이 없나요? 학생 계정을 만들고 승인 절차를 확인할 수 있어요.</Text>
        <ActionButton
          label="학생 계정 만들기"
          onPress={() => navigation.navigate('StudentSignup')}
          styles={styles}
          secondary
        />
        <ActionButton
          label="승인 대기 상태 보기"
          onPress={() => navigation.navigate('StudentApproval')}
          styles={styles}
          secondary
        />
      </Card>
    </Screen>
  );
}

export function StudentSignupScreen({ navigation }: SignupProps) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [grade, setGrade] = useState('');
  const [classNumber, setClassNumber] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [requestPreviewReady, setRequestPreviewReady] = useState(false);

  const previewSignup = () => {
    if (!grade.trim() || !classNumber.trim() || !studentNumber.trim() || !name.trim() || !password || !confirmPassword) {
      setMessage('학년·반·번호, 이름, 비밀번호를 모두 입력해 주세요.');
      return;
    }
    if (!/^[1-3]$/.test(grade.trim()) || !/^\d{1,2}$/.test(classNumber.trim()) || !/^\d{1,2}$/.test(studentNumber.trim())) {
      setMessage('학년은 1~3, 반과 번호는 숫자로 입력해 주세요.');
      return;
    }
    if (password.length < 8) {
      setMessage('비밀번호는 8자 이상 입력해 주세요.');
      return;
    }
    if (password !== confirmPassword) {
      setMessage('비밀번호가 서로 같지 않아요.');
      return;
    }

    // 서버가 연결되기 전이므로 개인정보·비밀번호를 보관하지 않고 흐름 미리보기만 연다.
    setGrade('');
    setClassNumber('');
    setStudentNumber('');
    setName('');
    setPassword('');
    setConfirmPassword('');
    setMessage('미리보기 완료: 입력한 정보는 서버로 전송되거나 저장되지 않았어요.');
    setRequestPreviewReady(true);
  };

  return (
    <Screen title="학생 계정 만들기" subtitle="학번·이름으로 가입 요청을 준비해요">
      <PreviewNotice styles={styles} />
      <Card style={styles.formCard}>
        <Text style={styles.sectionLabel}>학번</Text>
        <View style={styles.numberRow}>
          <Field label="학년" value={grade} onChangeText={(value) => { setGrade(value); setMessage(''); }} placeholder="1~3" accessibilityLabel="학년 입력" keyboardType="number-pad" maxLength={1} styles={styles} compact />
          <Field label="반" value={classNumber} onChangeText={(value) => { setClassNumber(value); setMessage(''); }} placeholder="반" accessibilityLabel="반 입력" keyboardType="number-pad" maxLength={2} styles={styles} compact />
          <Field label="번호" value={studentNumber} onChangeText={(value) => { setStudentNumber(value); setMessage(''); }} placeholder="번호" accessibilityLabel="번호 입력" keyboardType="number-pad" maxLength={2} styles={styles} compact />
        </View>
        <Field label="이름" value={name} onChangeText={(value) => { setName(value); setMessage(''); }} placeholder="이름" accessibilityLabel="이름 입력" maxLength={30} styles={styles} />
        <Field label="비밀번호" value={password} onChangeText={(value) => { setPassword(value); setMessage(''); }} placeholder="8자 이상" accessibilityLabel="비밀번호 입력" secureTextEntry styles={styles} />
        <Field label="비밀번호 확인" value={confirmPassword} onChangeText={(value) => { setConfirmPassword(value); setMessage(''); }} placeholder="비밀번호 다시 입력" accessibilityLabel="비밀번호 확인 입력" secureTextEntry styles={styles} />
        {message ? <Text accessibilityRole="alert" style={styles.feedback}>{message}</Text> : null}
        <ActionButton label="가입 절차 미리보기" onPress={previewSignup} styles={styles} />
      </Card>
      {requestPreviewReady ? (
        <Card style={styles.cardGap}>
          <Text style={styles.cardTitle}>승인 대기 단계</Text>
          <Text style={styles.bodyText}>실제 가입 요청은 만들어지지 않았어요. 승인 대기 화면을 미리 볼 수 있습니다.</Text>
          <ActionButton label="승인 대기 화면 보기" onPress={() => navigation.navigate('StudentApproval')} styles={styles} secondary />
        </Card>
      ) : null}
      <Text style={styles.footnote}>정식 가입은 Supabase Auth와 승인 절차가 연결된 뒤 사용할 수 있어요.</Text>
    </Screen>
  );
}

export function StudentApprovalScreen({ navigation }: ApprovalProps) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);

  return (
    <Screen title="승인 대기" subtitle="담당 교사 또는 관리자의 승인이 필요해요">
      <Card style={styles.approvalCard}>
        <View style={styles.approvalIcon}>
          <Ionicons name="time-outline" size={30} color={c.orangeOnSoft} />
        </View>
        <Text style={styles.cardTitle}>승인 후 우리 반에 들어갈 수 있어요</Text>
        <Text style={styles.bodyText}>
          가입 정보가 확인되면 담당 교사 또는 관리자가 승인해요. 승인 전에는 우리 반 콘텐츠에 접근할 수 없습니다.
        </Text>
        <View style={styles.statusPill}>
          <Ionicons name="hourglass-outline" size={15} color={c.orangeOnSoft} />
          <Text style={styles.statusText}>승인 대기</Text>
        </View>
      </Card>
      <PreviewNotice styles={styles} />
      <Text style={styles.footnote}>화면 미리보기입니다. 실제 요청이나 승인 상태는 확인되지 않으며 서버에도 전송되지 않았어요.</Text>
      <ActionButton label="로그인 화면으로" onPress={() => navigation.navigate('StudentLogin')} styles={styles} />
      <ActionButton label="학생 계정 메뉴" onPress={() => navigation.navigate('StudentAccount')} styles={styles} secondary />
    </Screen>
  );
}

export function StudentSettingsScreen({ navigation }: SettingsProps) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');

  const previewPasswordChange = () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      setMessage('현재 비밀번호와 새 비밀번호를 모두 입력해 주세요.');
      return;
    }
    if (newPassword.length < 8) {
      setMessage('새 비밀번호는 8자 이상 입력해 주세요.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setMessage('새 비밀번호가 서로 같지 않아요.');
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setMessage('미리보기 완료: 비밀번호는 변경되거나 서버로 전송되지 않았어요.');
  };

  return (
    <Screen title="내 계정 설정" subtitle="내 정보와 비밀번호">
      <PreviewNotice styles={styles} />
      <Card style={styles.cardGap}>
        <Text style={styles.cardTitle}>내 정보</Text>
        <ProfileLine label="학번" value="승인 후 표시" styles={styles} />
        <ProfileLine label="이름" value="승인 후 표시" styles={styles} last />
        <Text style={styles.bodyText}>개인정보는 실제 계정에 연결된 뒤 불러옵니다. 지금은 샘플 학생 정보도 표시하지 않아요.</Text>
      </Card>
      <Card style={styles.formCard}>
        <Text style={styles.cardTitle}>비밀번호 변경</Text>
        <Field label="현재 비밀번호" value={currentPassword} onChangeText={(value) => { setCurrentPassword(value); setMessage(''); }} placeholder="현재 비밀번호" accessibilityLabel="현재 비밀번호 입력" secureTextEntry styles={styles} />
        <Field label="새 비밀번호" value={newPassword} onChangeText={(value) => { setNewPassword(value); setMessage(''); }} placeholder="8자 이상" accessibilityLabel="새 비밀번호 입력" secureTextEntry styles={styles} />
        <Field label="새 비밀번호 확인" value={confirmPassword} onChangeText={(value) => { setConfirmPassword(value); setMessage(''); }} placeholder="새 비밀번호 다시 입력" accessibilityLabel="새 비밀번호 확인 입력" secureTextEntry styles={styles} />
        {message ? <Text accessibilityRole="alert" style={styles.feedback}>{message}</Text> : null}
        <ActionButton label="변경 절차 미리보기" onPress={previewPasswordChange} styles={styles} />
      </Card>
      <Text style={styles.footnote}>비밀번호 변경 기능은 서버 연결 전이며, 입력값을 저장하지 않습니다.</Text>
      <ActionButton label="학생 계정 메뉴" onPress={() => navigation.navigate('StudentAccount')} styles={styles} secondary />
    </Screen>
  );
}

function PreviewNotice({ styles }: { styles: ReturnType<typeof createStyles> }) {
  return (
    <View style={styles.notice} accessibilityRole="summary">
      <Ionicons name="information-circle-outline" size={18} color={styles.noticeIcon.color as string} />
      <Text style={styles.noticeText}>화면 미리보기 · 아직 계정 서버에 연결되지 않았어요.</Text>
    </View>
  );
}

function Field({
  label,
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  keyboardType,
  maxLength,
  secureTextEntry = false,
  styles,
  compact = false,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  accessibilityLabel: string;
  keyboardType?: React.ComponentProps<typeof TextInput>['keyboardType'];
  maxLength?: number;
  secureTextEntry?: boolean;
  styles: ReturnType<typeof createStyles>;
  compact?: boolean;
}) {
  return (
    <View style={[styles.field, compact && styles.compactField]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={styles.placeholder.color as string}
        accessibilityLabel={accessibilityLabel}
        keyboardType={keyboardType}
        maxLength={maxLength}
        secureTextEntry={secureTextEntry}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
      />
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  styles,
  secondary = false,
}: {
  label: string;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
  secondary?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={touch.hitSlop}
      style={({ pressed }) => [styles.actionButton, secondary && styles.secondaryButton, pressed && styles.pressed]}
    >
      <Text style={[styles.actionText, secondary && styles.secondaryText]}>{label}</Text>
      <Ionicons name="chevron-forward" size={16} color={secondary ? styles.secondaryText.color : styles.actionText.color} />
    </Pressable>
  );
}

function ProfileLine({ label, value, styles, last = false }: { label: string; value: string; styles: ReturnType<typeof createStyles>; last?: boolean }) {
  return (
    <View style={[styles.profileLine, !last && styles.profileDivider]}>
      <Text style={styles.profileLabel}>{label}</Text>
      <Text style={styles.profileValue}>{value}</Text>
    </View>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    cardGap: { marginTop: spacing.md },
    formCard: { gap: spacing.s12, marginTop: spacing.md },
    headingRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.s12, marginBottom: spacing.sm },
    iconBadge: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: c.blueSoft, alignItems: 'center', justifyContent: 'center' },
    copyBlock: { flex: 1, gap: spacing.xs },
    cardTitle: { ...typography.headline, color: c.text },
    bodyText: { ...typography.footnote, color: c.secondaryText, lineHeight: 20 },
    footnote: { ...typography.caption, color: c.secondaryText, textAlign: 'center', marginTop: spacing.md, marginHorizontal: spacing.xs, lineHeight: 18 },
    notice: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.s12, borderRadius: radius.md, backgroundColor: c.blueSoft, marginTop: spacing.xs },
    noticeIcon: { color: c.blueOnSoft },
    noticeText: { ...typography.footnote, color: c.blueOnSoft, flex: 1 },
    field: { gap: spacing.xs, marginTop: spacing.xs },
    compactField: { flex: 1, minWidth: 0 },
    sectionLabel: { ...typography.footnote, fontWeight: '600', color: c.secondaryText },
    numberRow: { flexDirection: 'row', gap: spacing.sm },
    fieldLabel: { ...typography.footnote, fontWeight: '600', color: c.text },
    input: { minHeight: touch.min, borderRadius: radius.md, backgroundColor: c.inputFill, paddingHorizontal: spacing.s12, paddingVertical: 10, ...typography.body, color: c.text },
    placeholder: { color: c.secondaryText },
    feedback: { ...typography.footnote, color: c.orangeOnSoft, lineHeight: 19 },
    actionButton: { minHeight: touch.min, borderRadius: radius.md, backgroundColor: c.blueSolid, paddingHorizontal: spacing.md, marginTop: spacing.sm, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
    actionText: { ...typography.subhead, color: c.white, fontWeight: '600' },
    secondaryButton: { backgroundColor: c.inputFill },
    secondaryText: { ...typography.subhead, color: c.blueOnSoft, fontWeight: '600' },
    pressed: { opacity: 0.72 },
    approvalCard: { alignItems: 'center', gap: spacing.s12, paddingVertical: spacing.xl, marginTop: spacing.md },
    approvalIcon: { width: 64, height: 64, borderRadius: radius.pill, backgroundColor: c.orangeSoft, alignItems: 'center', justifyContent: 'center' },
    statusPill: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radius.pill, backgroundColor: c.orangeSoft, paddingHorizontal: spacing.md },
    statusText: { ...typography.footnote, color: c.orangeOnSoft, fontWeight: '600' },
    profileLine: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    profileDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
    profileLabel: { ...typography.subhead, color: c.text },
    profileValue: { ...typography.footnote, color: c.secondaryText },
  });
}
