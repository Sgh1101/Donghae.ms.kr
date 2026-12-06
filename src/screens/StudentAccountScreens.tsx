import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Card from '../components/Card';
import ConnectionBadge from '../components/ConnectionBadge';
import Screen from '../components/Screen';
import type { AdminStackParamList } from '../navigation/AdminStackTypes';
import { formatStudentNumber, isSupabaseConfigured, parseStudentNumber } from '../lib/supabase';
import { recordGuardianConsent } from '../data/supabaseRepo';
import { ROLE_LABEL, STATUS_LABEL, useAuth } from '../state/AuthProvider';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';

type HubProps = NativeStackScreenProps<AdminStackParamList, 'StudentAccount'>;
type LoginProps = NativeStackScreenProps<AdminStackParamList, 'StudentLogin'>;
type SignupProps = NativeStackScreenProps<AdminStackParamList, 'StudentSignup'>;
type ApprovalProps = NativeStackScreenProps<AdminStackParamList, 'StudentApproval'>;
type SettingsProps = NativeStackScreenProps<AdminStackParamList, 'StudentSettings'>;

/* ------------------------------------------------------------------ *
 * 계정 허브
 * ------------------------------------------------------------------ */

export function StudentAccountScreen({ navigation }: HubProps) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();

  const signedIn = Boolean(auth.session && auth.profile);

  return (
    <Screen title="학생 계정" subtitle={signedIn ? '내 계정과 승인 상태' : '가입과 로그인'}>
      <ConnectionBadge />

      {signedIn ? (
        <Card style={styles.cardGap}>
          <View style={styles.headingRow}>
            <View style={styles.iconBadge}>
              <Ionicons name="person-circle-outline" size={22} color={c.blue} />
            </View>
            <View style={styles.copyBlock}>
              <Text style={styles.cardTitle}>{auth.displayName ?? '내 계정'}</Text>
              <Text style={styles.bodyText}>
                {auth.role ? ROLE_LABEL[auth.role] : '학생'} ·{' '}
                {auth.status ? STATUS_LABEL[auth.status] : '상태 확인 중'}
                {auth.classLabel ? ` · ${auth.classLabel}` : ''}
              </Text>
            </View>
          </View>
          <ProfileLine
            label="계정"
            value={auth.session?.user.email ?? '-'}
            styles={styles}
          />
          <ProfileLine
            label="학번"
            value={
              auth.profile?.grade && auth.profile.class_no && auth.profile.student_seq
                ? formatStudentNumber({
                    grade: auth.profile.grade,
                    classNo: auth.profile.class_no,
                    studentSeq: auth.profile.student_seq,
                  })
                : '-'
            }
            styles={styles}
            last
          />
          <ActionButton label="승인 상태 보기" onPress={() => navigation.navigate('StudentApproval')} styles={styles} secondary />
          <ActionButton label="내 정보·비밀번호 설정" onPress={() => navigation.navigate('StudentSettings')} styles={styles} secondary />
          <ActionButton label="로그아웃" onPress={() => { void auth.signOut().catch(() => undefined); }} styles={styles} secondary />
        </Card>
      ) : (
        <Card style={styles.cardGap}>
          <View style={styles.headingRow}>
            <View style={styles.iconBadge}>
              <Ionicons name="person-circle-outline" size={22} color={c.blue} />
            </View>
            <View style={styles.copyBlock}>
              <Text style={styles.cardTitle}>동해온 학생·학부모 계정</Text>
              <Text style={styles.bodyText}>학생은 학번으로, 학부모는 자녀 학년·반으로 가입하고 담임 선생님(또는 관리자)의 승인을 받아요.</Text>
            </View>
          </View>
          <ActionButton label="로그인" onPress={() => navigation.navigate('StudentLogin')} styles={styles} />
          <ActionButton
            label="학생 계정 만들기"
            onPress={() => navigation.navigate('StudentSignup')}
            styles={styles}
            secondary
          />
          <ActionButton
            label="학부모 계정 만들기"
            onPress={() => navigation.navigate('StudentSignup', { role: 'parent' })}
            styles={styles}
            secondary
          />
        </Card>
      )}

      <Card style={styles.cardGap}>
        <Text style={styles.cardTitle}>계정 메뉴</Text>
        <Text style={styles.bodyText}>승인 상태와 내 정보·비밀번호 설정 화면을 열 수 있어요.</Text>
        <ActionButton label="승인 대기 화면" onPress={() => navigation.navigate('StudentApproval')} styles={styles} secondary />
        <ActionButton label="내 정보·비밀번호 설정" onPress={() => navigation.navigate('StudentSettings')} styles={styles} secondary />
        <ActionButton
          label="학부모 계정 만들기"
          onPress={() => navigation.navigate('StudentSignup', { role: 'parent' })}
          styles={styles}
          secondary
        />
      </Card>
      <Text style={styles.footnote}>
        {isSupabaseConfigured
          ? '가입·로그인·승인 상태는 Supabase 서버에 저장됩니다. 승인 전에는 우리 반 데이터가 보이지 않아요.'
          : '지금은 화면 미리보기예요. Supabase 환경변수를 넣으면 실제 가입·로그인이 켜집니다.'}
      </Text>
    </Screen>
  );
}

/* ------------------------------------------------------------------ *
 * 로그인
 * ------------------------------------------------------------------ */

export function StudentLoginScreen({ navigation }: LoginProps) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const [mode, setMode] = useState<'student' | 'email'>('student');
  const [studentId, setStudentId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setMessage('');
    if (!password) {
      setMessage('비밀번호를 입력해 주세요.');
      return;
    }
    if (mode === 'student' && !parseStudentNumber(studentId)) {
      setMessage('학번은 학년1+반2+번호2 (예: 20115, 2-1-15)로 입력해 주세요.');
      return;
    }
    if (mode === 'email' && !email.trim()) {
      setMessage('이메일을 입력해 주세요.');
      return;
    }
    setBusy(true);
    try {
      if (mode === 'student') await auth.signInWithStudentId(studentId, password);
      else await auth.signInWithEmail(email, password);
      setPassword('');
      setMessage('로그인했어요.');
      navigation.navigate('StudentApproval');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '로그인하지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen title="학생 로그인" subtitle="학번 또는 이메일로 로그인해요">
      <ConnectionBadge />

      <Card style={styles.formCard}>
        <View style={styles.segment}>
          <SegmentButton label="학번" active={mode === 'student'} onPress={() => { setMode('student'); setMessage(''); }} styles={styles} />
          <SegmentButton label="이메일" active={mode === 'email'} onPress={() => { setMode('email'); setMessage(''); }} styles={styles} />
        </View>

        {mode === 'student' ? (
          <Field
            label="학번"
            value={studentId}
            onChangeText={(value) => { setStudentId(value); setMessage(''); }}
            placeholder="예: 20115 또는 2-1-15"
            accessibilityLabel="학번 입력"
            keyboardType="number-pad"
            maxLength={8}
            styles={styles}
          />
        ) : (
          <Field
            label="이메일"
            value={email}
            onChangeText={(value) => { setEmail(value); setMessage(''); }}
            placeholder="가입할 때 쓴 이메일"
            accessibilityLabel="이메일 입력"
            keyboardType="email-address"
            styles={styles}
          />
        )}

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
        <ActionButton label={busy ? '로그인 중…' : '로그인'} onPress={() => void submit()} styles={styles} disabled={busy} />
      </Card>

      <Card style={styles.cardGap}>
        <Text style={styles.bodyText}>아직 계정이 없나요? 학생 계정을 만들고 담임 선생님 승인을 받아요. 학부모는 자녀 학년·반으로 가입해요.</Text>
        <ActionButton
          label="학생 계정 만들기"
          onPress={() => navigation.navigate('StudentSignup')}
          styles={styles}
          secondary
        />
        <ActionButton
          label="학부모 계정 만들기"
          onPress={() => navigation.navigate('StudentSignup', { role: 'parent' })}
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
      <Pressable
        onPress={() => navigation.navigate('Privacy')}
        accessibilityRole="link"
        accessibilityLabel="개인정보처리방침과 계정 탈퇴 안내 열기"
        style={styles.privacyLinkWrap}
      >
        <Text style={styles.privacyLink}>개인정보처리방침 · 계정 탈퇴</Text>
      </Pressable>
    </Screen>
  );
}

/* ------------------------------------------------------------------ *
 * 가입
 * ------------------------------------------------------------------ */

export function StudentSignupScreen({ navigation, route }: SignupProps) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const [role, setRole] = useState<'student' | 'parent'>(route.params?.role ?? 'student');
  const [under14, setUnder14] = useState(false);
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [grade, setGrade] = useState('');
  const [classNumber, setClassNumber] = useState('');
  const [studentNumber, setStudentNumber] = useState('');
  const [name, setName] = useState('');
  const [relationship, setRelationship] = useState('보호자');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ needsEmailConfirmation: boolean; email: string } | null>(null);

  const submit = async () => {
    setMessage('');
    if (!grade.trim() || !classNumber.trim() || !name.trim() || !password) {
      setMessage(
        role === 'parent'
          ? '자녀 학년·반, 보호자 이름, 비밀번호를 모두 입력해 주세요.'
          : '학년·반·번호, 이름, 비밀번호를 모두 입력해 주세요.',
      );
      return;
    }
    if (!/^[1-3]$/.test(grade.trim())) {
      setMessage('학년은 1~3 중 하나로 입력해 주세요.');
      return;
    }
    if (role === 'student' && under14 && !guardianConsent) {
      setMessage('만 14세 미만 학생은 보호자(법정대리인) 동의가 필요해요. 동의 확인에 체크해 주세요.');
      return;
    }
    if (role === 'parent') {
      const classNo = Number(classNumber.trim());
      if (!Number.isInteger(classNo) || classNo < 1 || classNo > 30) {
        setMessage('자녀 반은 1~30 숫자로 입력해 주세요.');
        return;
      }
      if (!email.trim()) {
        setMessage('학부모 계정은 이메일이 필요해요. (승인 안내·비밀번호 재설정)');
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
      setBusy(true);
      try {
        const signedUp = await auth.signUpParent({
          name,
          email: email.trim(),
          password,
          childGrade: Number(grade.trim()),
          childClassNo: classNo,
          relationship: relationship.trim() || '보호자',
        });
        setResult(signedUp);
        setPassword('');
        setConfirmPassword('');
        setMessage(
          signedUp.needsEmailConfirmation
            ? `${signedUp.email} 로 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.`
            : '가입 완료! 담임 선생님 승인을 기다려 주세요.',
        );
      } catch (error) {
        setMessage(error instanceof Error ? error.message : '가입하지 못했어요.');
      } finally {
        setBusy(false);
      }
      return;
    }

    const parsed = parseStudentNumber(`${grade}${classNumber.padStart(2, '0')}${studentNumber.padStart(2, '0')}`);
    if (!studentNumber.trim()) {
      setMessage('번호를 입력해 주세요.');
      return;
    }
    if (!parsed) {
      setMessage('반은 1~30, 번호는 1~99 숫자로 입력해 주세요.');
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

    setBusy(true);
    try {
      const signedUp = await auth.signUpStudent({
        name,
        studentNumber: parsed,
        password,
        email: email.trim() || undefined,
      });
      setResult(signedUp);
      setPassword('');
      setConfirmPassword('');
      if (under14 && auth.serverMode) {
        // 만 14세 미만 보호자 동의 — 서버 기록(0008)은 실패해도 가입은 계속된다.
        void recordGuardianConsent({ note: '가입 화면 보호자 동의 체크' }).catch(() => undefined);
      }
      if (signedUp.needsEmailConfirmation) {
        setMessage(
          signedUp.email.endsWith('@donghaeon.local')
            ? '가입은 접수됐지만 이메일 확인이 필요한 상태예요. 학번 이메일(@donghaeon.local)로는 확인 메일을 받을 수 없어요 — 실제 이메일을 넣어 다시 가입하거나, 학교 관리자에게 이메일 확인(Confirm email)을 꺼 달라고 해 주세요.'
            : `${signedUp.email} 로 확인 메일을 보냈어요. 메일의 링크를 누른 뒤 로그인해 주세요.`,
        );
      } else {
        setMessage('가입 완료! 담임 선생님 승인을 기다려 주세요.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '가입하지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      title={role === 'parent' ? '학부모 계정 만들기' : '학생 계정 만들기'}
      subtitle={
        role === 'parent'
          ? '자녀 학년·반으로 가입하고 담임 선생님 승인을 받아요'
          : '학번·이름으로 가입하고 승인을 받아요'
      }
    >
      <ConnectionBadge />

      <Card style={styles.formCard}>
        {/* 가입 역할 — 학생 / 학부모 */}
        <View style={styles.segment}>
          <SegmentButton
            label="학생"
            active={role === 'student'}
            onPress={() => { setRole('student'); setMessage(''); setResult(null); }}
            accessibilityLabel="학생으로 가입"
            styles={styles}
          />
          <SegmentButton
            label="학부모"
            active={role === 'parent'}
            onPress={() => { setRole('parent'); setMessage(''); setResult(null); }}
            accessibilityLabel="학부모로 가입"
            styles={styles}
          />
        </View>
        <Text style={styles.helper}>
          {role === 'parent'
            ? '학부모 계정은 자녀의 학교 공지·가정통신문(동의/제출)·급식·시험 D-day를 봐요. 학급 단톡(반 톡)은 보이지 않아요.'
            : '학생 계정은 승인 후 우리 반 공지·시간표·반 톡을 모두 볼 수 있어요.'}
        </Text>

        {/* 만 14세 미만 보호자 동의 — 학생 가입에만 적용 */}
        {role === 'student' ? (
          <View style={styles.minorBox}>
            <Pressable
              onPress={() => {
                setUnder14((prev) => !prev);
                if (under14) setGuardianConsent(false);
                setMessage('');
              }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: under14 }}
              accessibilityLabel="만 14세 미만이에요"
              style={styles.minorRow}
            >
              <Ionicons
                name={under14 ? 'checkbox' : 'square-outline'}
                size={20}
                color={under14 ? c.blue : c.secondaryText}
              />
              <Text style={styles.minorText}>만 14세 미만이에요</Text>
            </Pressable>
            {under14 ? (
              <> 
                <Pressable
                  onPress={() => {
                    setGuardianConsent((prev) => !prev);
                    setMessage('');
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: guardianConsent }}
                  accessibilityLabel="보호자 동의를 받았어요"
                  style={styles.minorRow}
                >
                  <Ionicons
                    name={guardianConsent ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={guardianConsent ? c.green : c.secondaryText}
                  />
                  <Text style={styles.minorText}>보호자(법정대리인)의 동의를 받았어요</Text>
                </Pressable>
                <Text style={styles.helper}>
                  만 14세 미만은 보호자 동의가 필요해요. 담임 선생님이 승인할 때 보호자 동의서(가정통신문)로
                  한 번 더 확인해요.
                </Text>
              </>
            ) : null}
          </View>
        ) : null}

        <Text style={styles.sectionLabel}>{role === 'parent' ? '자녀 학년·반' : '학번'}</Text>
        <View style={styles.numberRow}>
          <Field label="학년" value={grade} onChangeText={(value) => { setGrade(value.replace(/\D/g, '')); setMessage(''); }} placeholder="1~3" accessibilityLabel="학년 입력" keyboardType="number-pad" maxLength={1} styles={styles} compact />
          <Field label="반" value={classNumber} onChangeText={(value) => { setClassNumber(value.replace(/\D/g, '')); setMessage(''); }} placeholder="반" accessibilityLabel="반 입력" keyboardType="number-pad" maxLength={2} styles={styles} compact />
          {role === 'student' ? (
            <Field label="번호" value={studentNumber} onChangeText={(value) => { setStudentNumber(value.replace(/\D/g, '')); setMessage(''); }} placeholder="번호" accessibilityLabel="번호 입력" keyboardType="number-pad" maxLength={2} styles={styles} compact />
          ) : null}
        </View>
        <Field label={role === 'parent' ? '보호자 이름' : '이름'} value={name} onChangeText={(value) => { setName(value); setMessage(''); }} placeholder={role === 'parent' ? '보호자 이름' : '이름'} accessibilityLabel={role === 'parent' ? '보호자 이름 입력' : '이름 입력'} maxLength={30} styles={styles} />
        {role === 'parent' ? (
          <Field label="관계 (선택)" value={relationship} onChangeText={(value) => { setRelationship(value); setMessage(''); }} placeholder="예: 보호자 · 모 · 부" accessibilityLabel="보호자 관계 입력" maxLength={10} styles={styles} />
        ) : null}
        <Field
          label={role === 'parent' ? '이메일' : '이메일 (선택)'}
          value={email}
          onChangeText={(value) => { setEmail(value); setMessage(''); }}
          placeholder={role === 'parent' ? '보호자 이메일' : '비우면 학번 이메일로 가입'}
          accessibilityLabel="이메일 입력"
          keyboardType="email-address"
          styles={styles}
        />
        <Text style={styles.helper}>
          {role === 'parent'
            ? '학부모 계정은 이메일이 필수예요. 승인 안내와 비밀번호 재설정에 쓰여요.'
            : '서버에서 이메일 확인(Confirm email)이 켜져 있으면 실제 이메일을 넣어야 로그인할 수 있어요.'}
        </Text>
        <Field label="비밀번호" value={password} onChangeText={(value) => { setPassword(value); setMessage(''); }} placeholder="8자 이상" accessibilityLabel="비밀번호 입력" secureTextEntry styles={styles} />
        <Field label="비밀번호 확인" value={confirmPassword} onChangeText={(value) => { setConfirmPassword(value); setMessage(''); }} placeholder="비밀번호 다시 입력" accessibilityLabel="비밀번호 확인 입력" secureTextEntry styles={styles} />
        {message ? <Text accessibilityRole="alert" style={styles.feedback}>{message}</Text> : null}
        <ActionButton label={busy ? '가입 중…' : '가입하기'} onPress={() => void submit()} styles={styles} disabled={busy} />
      </Card>

      {result ? (
        <Card style={styles.cardGap}>
          <Text style={styles.cardTitle}>{result.needsEmailConfirmation ? '이메일 확인이 필요해요' : '승인 대기 단계'}</Text>
          <Text style={styles.bodyText}>
            {role === 'parent'
              ? '담임 선생님이 승인하면 자녀 반의 학교 공지·가정통신문(동의/제출)·급식·시험 D-day가 열려요.'
              : '담임 선생님 또는 관리자가 승인하면 우리 반 데이터가 열려요. 승인 전에는 반 콘텐츠를 볼 수 없습니다.'}
          </Text>
          <ActionButton label="승인 상태 보기" onPress={() => navigation.navigate('StudentApproval')} styles={styles} secondary />
          <ActionButton label="로그인 화면으로" onPress={() => navigation.navigate('StudentLogin')} styles={styles} secondary />
        </Card>
      ) : null}
      <Pressable
        onPress={() => navigation.navigate('Privacy')}
        accessibilityRole="link"
        accessibilityLabel="개인정보처리방침과 계정 탈퇴 안내 열기"
        style={styles.privacyLinkWrap}
      >
        <Text style={styles.privacyLink}>개인정보처리방침 · 계정 탈퇴 · 만 14세 미만 보호자 동의</Text>
      </Pressable>
      <Text style={styles.footnote}>
        {isSupabaseConfigured
          ? '가입 정보는 Supabase Auth와 profiles·memberships에 저장되고, 승인 전에는 pending 상태예요.'
          : '지금은 화면 미리보기예요. Supabase 환경변수를 넣으면 실제 가입이 켜집니다.'}
      </Text>
    </Screen>
  );
}

/* ------------------------------------------------------------------ *
 * 승인 상태
 * ------------------------------------------------------------------ */

export function StudentApprovalScreen({ navigation }: ApprovalProps) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();

  const status = auth.status;
  const approved = status === 'approved';
  const rejected = status === 'rejected';

  return (
    <Screen title="승인 상태" subtitle="담임 선생님 또는 관리자의 승인이 필요해요">
      <ConnectionBadge />

      <Card style={styles.approvalCard}>
        <View style={[styles.approvalIcon, approved && styles.approvalIconDone, rejected && styles.approvalIconRejected]}>
          <Ionicons
            name={approved ? 'checkmark-circle-outline' : rejected ? 'close-circle-outline' : 'time-outline'}
            size={30}
            color={approved ? c.greenOnSoft : rejected ? c.red : c.orangeOnSoft}
          />
        </View>
        <Text style={styles.cardTitle}>
          {!auth.session ? '아직 로그인하지 않았어요' : approved ? '승인됐어요' : rejected ? '가입이 거절됐어요' : '승인 후 우리 반에 들어갈 수 있어요'}
        </Text>
        <Text style={styles.bodyText}>
          {!auth.session
            ? '로그인하면 내 승인 상태와 담당 반을 실제 서버에서 확인할 수 있어요.'
            : approved
              ? `${auth.classLabel ?? '우리 반'} 데이터를 볼 수 있어요. 승인 상태는 담임 선생님이 바꿀 수 있어요.`
              : rejected
                ? '학번·이름이 맞지 않았을 수 있어요. 담임 선생님께 확인을 요청해 주세요.'
                : '가입 정보가 확인되면 담임 선생님 또는 관리자가 승인해요. 승인 전에는 우리 반 콘텐츠에 접근할 수 없습니다.'}
        </Text>
        {auth.session ? (
          <View style={styles.statusPill}>
            <Ionicons
              name={approved ? 'shield-checkmark-outline' : rejected ? 'close-circle-outline' : 'hourglass-outline'}
              size={15}
              color={approved ? c.greenOnSoft : rejected ? c.red : c.orangeOnSoft}
            />
            <Text style={[styles.statusText, approved && { color: c.greenOnSoft }, rejected && { color: c.red }]}>
              {auth.status ? STATUS_LABEL[auth.status] : '상태 확인 중'}
              {auth.displayName ? ` · ${auth.displayName}` : ''}
            </Text>
          </View>
        ) : null}
      </Card>

      <ActionButton label={auth.session ? '내 계정으로' : '로그인 화면으로'} onPress={() => navigation.navigate(auth.session ? 'StudentAccount' : 'StudentLogin')} styles={styles} />
      <ActionButton label="학생 계정 메뉴" onPress={() => navigation.navigate('StudentAccount')} styles={styles} secondary />
    </Screen>
  );
}

/* ------------------------------------------------------------------ *
 * 내 정보 · 비밀번호
 * ------------------------------------------------------------------ */

export function StudentSettingsScreen({ navigation }: SettingsProps) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const changePassword = async () => {
    setMessage('');
    if (!currentPassword || !newPassword) {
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
    setBusy(true);
    try {
      await auth.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage('비밀번호를 바꿨어요.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '비밀번호를 바꾸지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  const studentId =
    auth.profile?.grade && auth.profile.class_no && auth.profile.student_seq
      ? formatStudentNumber({
          grade: auth.profile.grade,
          classNo: auth.profile.class_no,
          studentSeq: auth.profile.student_seq,
        })
      : '-';

  return (
    <Screen title="내 계정 설정" subtitle="내 정보와 비밀번호">
      <ConnectionBadge />

      <Card style={styles.cardGap}>
        <Text style={styles.cardTitle}>내 정보</Text>
        <ProfileLine label="이름" value={auth.profile?.display_name ?? (auth.session ? '불러오는 중…' : '로그인 후 표시')} styles={styles} />
        <ProfileLine label="학번" value={studentId} styles={styles} />
        <ProfileLine label="직급" value={auth.role ? ROLE_LABEL[auth.role] : '-'} styles={styles} />
        <ProfileLine label="승인 상태" value={auth.status ? STATUS_LABEL[auth.status] : '-'} styles={styles} />
        <ProfileLine label="담당 반" value={auth.classLabel ?? '승인 후 배정'} styles={styles} last />
        <Text style={styles.bodyText}>
          {auth.session
            ? '이름·학번 정정이 필요하면 담임 선생님께 알려 주세요. 교사·교감만 권한을 바꿀 수 있어요.'
            : '로그인하면 실제 계정 정보가 표시돼요.'}
        </Text>
      </Card>

      <Card style={styles.formCard}>
        <Text style={styles.cardTitle}>비밀번호 변경</Text>
        <Field label="현재 비밀번호" value={currentPassword} onChangeText={(value) => { setCurrentPassword(value); setMessage(''); }} placeholder="현재 비밀번호" accessibilityLabel="현재 비밀번호 입력" secureTextEntry styles={styles} />
        <Field label="새 비밀번호" value={newPassword} onChangeText={(value) => { setNewPassword(value); setMessage(''); }} placeholder="8자 이상" accessibilityLabel="새 비밀번호 입력" secureTextEntry styles={styles} />
        <Field label="새 비밀번호 확인" value={confirmPassword} onChangeText={(value) => { setConfirmPassword(value); setMessage(''); }} placeholder="새 비밀번호 다시 입력" accessibilityLabel="새 비밀번호 확인 입력" secureTextEntry styles={styles} />
        {message ? <Text accessibilityRole="alert" style={styles.feedback}>{message}</Text> : null}
        <ActionButton label={busy ? '변경 중…' : '비밀번호 변경'} onPress={() => void changePassword()} styles={styles} disabled={busy || !auth.session} />
      </Card>
      <ActionButton label="학생 계정 메뉴" onPress={() => navigation.navigate('StudentAccount')} styles={styles} secondary />
    </Screen>
  );
}

/* ------------------------------------------------------------------ *
 * 공통 조각
 * ------------------------------------------------------------------ */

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

function SegmentButton({
  label,
  active,
  onPress,
  styles,
  accessibilityLabel,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={accessibilityLabel ?? `${label}로 로그인`}
      style={({ pressed }) => [styles.segmentChip, active && styles.segmentChipActive, pressed && styles.pressed]}
    >
      <Text style={[styles.segmentText, active && styles.segmentTextActive]}>{label}</Text>
    </Pressable>
  );
}

function ActionButton({
  label,
  onPress,
  styles,
  secondary = false,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  styles: ReturnType<typeof createStyles>;
  secondary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={touch.hitSlop}
      style={({ pressed }) => [
        styles.actionButton,
        secondary && styles.secondaryButton,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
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
      <Text style={styles.profileValue} numberOfLines={1}>{value}</Text>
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
    helper: { ...typography.caption, color: c.secondaryText, lineHeight: 17, marginTop: -spacing.xs },
    footnote: { ...typography.caption, color: c.secondaryText, textAlign: 'center', marginTop: spacing.md, marginHorizontal: spacing.xs, lineHeight: 18 },
    minorBox: { gap: spacing.xs, borderRadius: radius.md, backgroundColor: c.surface, padding: spacing.s12, marginTop: spacing.xs },
    minorRow: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    minorText: { ...typography.footnote, color: c.text, flex: 1, lineHeight: 19 },
    privacyLinkWrap: { minHeight: touch.min, alignItems: 'center', justifyContent: 'center', marginTop: spacing.sm },
    privacyLink: { ...typography.footnote, color: c.blue, textAlign: 'center' },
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
    disabled: { opacity: 0.5 },
    segment: { flexDirection: 'row', gap: spacing.xs, backgroundColor: c.inputFill, borderRadius: radius.pill, padding: 3 },
    segmentChip: { flex: 1, minHeight: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
    segmentChipActive: { backgroundColor: c.card },
    segmentText: { ...typography.footnote, fontWeight: '600', color: c.secondaryText },
    segmentTextActive: { color: c.text },
    approvalCard: { alignItems: 'center', gap: spacing.s12, paddingVertical: spacing.xl, marginTop: spacing.md },
    approvalIcon: { width: 64, height: 64, borderRadius: radius.pill, backgroundColor: c.orangeSoft, alignItems: 'center', justifyContent: 'center' },
    approvalIconDone: { backgroundColor: c.greenSoft },
    approvalIconRejected: { backgroundColor: c.redSoft },
    statusPill: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radius.pill, backgroundColor: c.orangeSoft, paddingHorizontal: spacing.md },
    statusText: { ...typography.footnote, color: c.orangeOnSoft, fontWeight: '600' },
    profileLine: { minHeight: touch.min, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    profileDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
    profileLabel: { ...typography.subhead, color: c.text },
    profileValue: { ...typography.footnote, color: c.secondaryText, flexShrink: 1, textAlign: 'right' },
  });
}
