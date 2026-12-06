import React, { useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Card from '../components/Card';
import ListRow from '../components/ListRow';
import Pill from '../components/Pill';
import ProgressBar from '../components/ProgressBar';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { schoolProfile } from '../data/sample';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';

type NotifyKey = 'meal' | 'assignment' | 'academic' | 'qa';

const NOTIFY_ROWS: { key: NotifyKey; title: string; subtitle: string }[] = [
  { key: 'meal', title: '급식 알림', subtitle: '매일 오전 7시 30분, 오늘의 급식' },
  { key: 'assignment', title: '수행평가 마감 알림', subtitle: '마감 하루 전 오후 6시' },
  { key: 'academic', title: '학사일정 알림', subtitle: '시험·행사 3일 전' },
  { key: 'qa', title: '공지 Q&A 답변 알림', subtitle: '내 질문에 답변이 달리면' },
];

export default function AdminScreen() {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [adminCode, setAdminCode] = useState('');
  const [notify, setNotify] = useState<Record<NotifyKey, boolean>>({
    meal: true,
    assignment: true,
    academic: true,
    qa: false,
  });

  const toggleNotify = (key: NotifyKey) => {
    setNotify((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleAdminLogin = () => {
    Alert.alert(
      '관리자 모드',
      '관리자 코드 확인은 정식 버전에서 서버와 함께 연결됩니다. 지금은 화면 미리보기만 가능합니다.',
      [{ text: '확인', style: 'cancel' }],
    );
    void adminCode;
  };

  const showComingSoon = (title: string) => {
    Alert.alert(title, '이 기능은 정식 버전에서 관리자 서버와 함께 열립니다.');
  };

  return (
    <Screen title="설정" subtitle="선생님·반장 모드와 앱 설정">
      {/* 관리자 모드 */}
      <Card style={styles.adminCard}>
        <View style={styles.adminHeader}>
          <View style={styles.adminIcon}>
            <Ionicons name="key" size={18} color={c.blue} />
          </View>
          <View style={styles.adminTextBlock}>
            <Text style={styles.adminTitle}>관리자 모드</Text>
            <Text style={styles.adminSubtitle}>
              선생님·반장용 코드를 입력하면 공지를 올릴 수 있어요.
            </Text>
          </View>
        </View>
        <View style={styles.codeRow}>
          <TextInput
            value={adminCode}
            onChangeText={setAdminCode}
            placeholder="관리자 코드"
            placeholderTextColor={c.secondaryText}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.codeInput}
            accessibilityLabel="관리자 코드 입력"
          />
          <Pressable
            onPress={handleAdminLogin}
            accessibilityRole="button"
            accessibilityLabel="관리자 모드로 들어가기"
            style={({ pressed }) => [styles.codeButton, pressed && styles.pressed]}
          >
            <Text style={styles.codeButtonText}>들어가기</Text>
          </Pressable>
        </View>
      </Card>

      {/* 콘텐츠 등록 (관리자) */}
      <SectionHeader title="콘텐츠 등록" caption="관리자 모드에서 사용" />
      <Card>
        <ListRow
          title="학교 공지 올리기"
          subtitle="전체 학생에게 보이는 공지"
          showChevron
          onPress={() => showComingSoon('학교 공지 올리기')}
        />
        <ListRow
          title="반 공지 · 수행평가 올리기"
          subtitle="우리 반 학생에게만 보이는 공지"
          showChevron
          onPress={() => showComingSoon('반 공지 올리기')}
        />
        <ListRow
          title="교장 선생님 말씀 등록"
          subtitle="우리 학교 탭 상단 카드"
          showChevron
          onPress={() => showComingSoon('교장 선생님 말씀 등록')}
        />
        <ListRow
          title="제출물 사진 · 제출 현황"
          subtitle="제출 종이 체크리스트와 연동"
          showChevron
          isLast
          onPress={() => showComingSoon('제출물 관리')}
        />
      </Card>

      {/* 알림 설정 */}
      <SectionHeader title="알림 설정" caption="기기 알림은 곧 켜질 예정이에요" />
      <Card>
        {NOTIFY_ROWS.map((row, index) => (
          <View
            key={row.key}
            style={[styles.notifyRow, index < NOTIFY_ROWS.length - 1 && styles.notifyDivider]}
          >
            <View style={styles.notifyTextBlock}>
              <Text style={styles.notifyTitle}>{row.title}</Text>
              <Text style={styles.notifySubtitle}>{row.subtitle}</Text>
            </View>
            <Switch
              value={notify[row.key]}
              onValueChange={() => toggleNotify(row.key)}
              trackColor={{ false: c.fill, true: c.green }}
              thumbColor={c.white}
              ios_backgroundColor={c.fill}
              accessibilityLabel={row.title}
            />
          </View>
        ))}
      </Card>

      {/* 출시 준비 */}
      <SectionHeader title="Play 스토어 출시 준비" caption="출시까지 남은 일" />
      <Card>
        <View style={styles.releaseHeader}>
          <View>
            <Text style={styles.releaseTitle}>클로즈드 테스트</Text>
            <Text style={styles.releaseSubtitle}>12명 × 14일 연속 참여 필요</Text>
          </View>
          <Pill label="0 / 12명" tone="orange" solid />
        </View>
        <ProgressBar value={0} />
        <View style={styles.checkList}>
          <View style={styles.checkItem}>
            <Ionicons name="checkmark-circle" size={16} color={c.green} />
            <Text style={styles.checkText}>targetSdkVersion 36 설정 (expo-build-properties)</Text>
          </View>
          <View style={styles.checkItem}>
            <Ionicons name="checkmark-circle" size={16} color={c.green} />
            <Text style={styles.checkText}>공지 Q&A 신고 · 차단 버튼 UI</Text>
          </View>
          <View style={styles.checkItem}>
            <Ionicons name="ellipse-outline" size={16} color={c.tertiaryText} />
            <Text style={styles.checkTextPending}>개인정보처리방침 · 데이터 안전 작성</Text>
          </View>
          <View style={styles.checkItem}>
            <Ionicons name="ellipse-outline" size={16} color={c.tertiaryText} />
            <Text style={styles.checkTextPending}>14일 테스트 후 프로덕션 심사 신청</Text>
          </View>
        </View>
      </Card>

      {/* 앱 정보 */}
      <SectionHeader title="앱 정보" />
      <Card>
        <ListRow title="버전" trailing={<Text style={styles.valueText}>0.1.0 (1)</Text>} />
        <ListRow
          title="개인정보처리방침"
          subtitle="출시 전 공개 주소로 연결됩니다"
          showChevron
          onPress={() => showComingSoon('개인정보처리방침')}
        />
        <ListRow
          title="이용약관"
          subtitle="출시 전 공개 주소로 연결됩니다"
          showChevron
          onPress={() => showComingSoon('이용약관')}
        />
        <ListRow
          title="오픈소스 라이선스"
          showChevron
          isLast
          onPress={() => showComingSoon('오픈소스 라이선스')}
        />
      </Card>

      <Text style={styles.footer}>
        ClassBoard · {schoolProfile.name} {schoolProfile.classLabel} 프로젝트{'\n'}
        화면의 모든 데이터는 샘플입니다.
      </Text>
    </Screen>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    adminCard: {
      marginTop: spacing.sm,
    },
    adminHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s12,
      marginBottom: spacing.md,
    },
    adminIcon: {
      width: 36,
      height: 36,
      borderRadius: radius.sm,
      backgroundColor: c.blueSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    adminTextBlock: {
      flex: 1,
    },
    adminTitle: {
      ...typography.headline,
      color: c.text,
    },
    adminSubtitle: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: 2,
    },
    codeRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    /** 고정 height 대신 minHeight + 세로 여백 → 글자 200%에서도 잘리지 않는다 */
    codeInput: {
      flex: 1,
      minHeight: touch.min,
      borderRadius: radius.md,
      backgroundColor: c.surface,
      paddingVertical: 10,
      paddingHorizontal: 14,
      ...typography.body,
      color: c.text,
    },
    codeButton: {
      minHeight: touch.min,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      backgroundColor: c.blue,
      alignItems: 'center',
      justifyContent: 'center',
    },
    codeButtonText: {
      ...typography.subhead,
      fontWeight: '600',
      color: c.white,
    },
    pressed: {
      opacity: 0.7,
    },
    notifyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 11,
      gap: spacing.md,
    },
    notifyDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    notifyTextBlock: {
      flex: 1,
    },
    notifyTitle: {
      ...typography.body,
      color: c.text,
    },
    notifySubtitle: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: 2,
    },
    releaseHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.md,
    },
    releaseTitle: {
      ...typography.headline,
      color: c.text,
    },
    releaseSubtitle: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: 2,
    },
    checkList: {
      marginTop: spacing.md,
      gap: 9,
    },
    checkItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    checkText: {
      ...typography.footnote,
      color: c.text,
      flex: 1,
    },
    checkTextPending: {
      ...typography.footnote,
      color: c.secondaryText,
      flex: 1,
    },
    valueText: {
      ...typography.footnote,
      color: c.secondaryText,
    },
    footer: {
      ...typography.caption,
      color: c.secondaryText,
      textAlign: 'center',
      marginTop: spacing.xl,
      lineHeight: 18,
    },
  });
}
