import React, { useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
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
import OfficeHoursCard from '../components/OfficeHoursCard';
import Pill from '../components/Pill';
import ProgressBar from '../components/ProgressBar';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { schoolProfile } from '../data/sample';
import { useViewMode } from '../data/useViewMode';
import { isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from '../state/AuthProvider';
import { useTimetable } from '../state/TimetableProvider';
import type { AdminStackParamList } from '../navigation/AdminStackTypes';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import type {
  TimetableChangeKind,
  TimetableOverride,
  Weekday,
} from '../types';
import {
  CHANGE_TONE,
  WEEKDAY_LABEL,
  parseTime,
  weekDates,
} from '../utils/timetable';

type NotifyKey = 'meal' | 'assignment' | 'academic' | 'qa';

const CHANGE_KINDS: TimetableChangeKind[] = ['보강', '결강', '단축', '특별실'];
const PERIOD_CHOICES = [1, 2, 3, 4, 5, 6, 7];
const WEEKDAY_CHOICES: Weekday[] = ['mon', 'tue', 'wed', 'thu', 'fri'];

function currentWeekday(): Weekday {
  const day = new Date().getDay();
  return day >= 1 && day <= 5 ? WEEKDAY_CHOICES[day - 1] : 'mon';
}

const NOTIFY_ROWS: { key: NotifyKey; title: string; subtitle: string }[] = [
  { key: 'meal', title: '급식 알림', subtitle: '매일 오전 7시 30분, 오늘의 급식' },
  { key: 'assignment', title: '수행평가 마감 알림', subtitle: '마감 하루 전 오후 6시' },
  { key: 'academic', title: '학사일정 알림', subtitle: '시험·행사 3일 전' },
  { key: 'qa', title: '공지 Q&A 답변 알림', subtitle: '내 질문에 답변이 달리면' },
];

export default function AdminSettingsHomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AdminStackParamList, 'AdminHome'>>();
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const [adminCode, setAdminCode] = useState('');
  const view = useViewMode();
  const auth = useAuth();
  const [notify, setNotify] = useState<Record<NotifyKey, boolean>>({
    meal: true,
    assignment: true,
    academic: true,
    qa: false,
  });

  // ── 시간표 변경(임시시간표) 폼 ──
  const { timetable, overrides, addOverride, removeOverride } = useTimetable();
  const week = weekDates(new Date());
  const [changeDay, setChangeDay] = useState<Weekday>(currentWeekday);
  const [changePeriod, setChangePeriod] = useState(1);
  const [changeKind, setChangeKind] = useState<TimetableChangeKind>('보강');
  const [changeSubject, setChangeSubject] = useState('');
  const [changeRoom, setChangeRoom] = useState('');
  const [changeReason, setChangeReason] = useState('');
  const [changeEnd, setChangeEnd] = useState('');
  const [changeError, setChangeError] = useState<string | null>(null);
  const [changeNotice, setChangeNotice] = useState<string | null>(null);

  const baseSlot = timetable.slots.find(
    (slot) => slot.day === changeDay && slot.period === changePeriod,
  );
  const basePeriod = timetable.periods.find((period) => period.period === changePeriod);

  const handleRegisterChange = () => {
    setChangeError(null);
    setChangeNotice(null);

    if (!basePeriod) {
      setChangeError('교시를 선택해 주세요.');
      return;
    }

    const subject = changeSubject.trim();
    if (changeKind === '보강' && !subject) {
      setChangeError('보강은 변경 후 과목을 입력해야 해요.');
      return;
    }

    let end: string | undefined;
    if (changeKind === '단축') {
      const input = changeEnd.trim() || basePeriod.end;
      const endMinutes = parseTime(input);
      const startMinutes = parseTime(basePeriod.start);
      if (endMinutes === null || startMinutes === null || endMinutes <= startMinutes) {
        setChangeError('종료 시각을 HH:MM 형식으로, 시작 시각보다 늦게 입력해 주세요.');
        return;
      }
      end = input;
    }

    const selectedDate = (week.find((day) => day.weekday === changeDay) ?? week[0]).date;
    addOverride({
      date: selectedDate,
      day: changeDay,
      period: changePeriod,
      kind: changeKind,
      subject: changeKind === '결강' ? undefined : subject || baseSlot?.subject,
      room: changeKind === '결강' ? undefined : changeRoom.trim() || undefined,
      reason: changeReason.trim() || undefined,
      start: changeKind === '단축' ? basePeriod.start : undefined,
      end,
    });

    setChangeNotice(
      `${WEEKDAY_LABEL[changeDay]}요일 ${changePeriod}교시 ${changeKind}을 등록했어요. 시간표 탭에 바로 반영됩니다.`,
    );
    setChangeSubject('');
    setChangeRoom('');
    setChangeReason('');
    setChangeEnd('');
  };

  const handleRemoveChange = (override: TimetableOverride) => {
    Alert.alert(
      '변경 삭제',
      `${WEEKDAY_LABEL[override.day]}요일 ${override.period}교시 ${override.kind} 변경을 삭제할까요?`,
      [
        { text: '취소', style: 'cancel' },
        { text: '삭제', style: 'destructive', onPress: () => removeOverride(override.id) },
      ],
    );
  };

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
      <SectionHeader title="학생 계정" caption="가입 · 로그인 · 승인 · 내 정보" />
      <Card>
        <ListRow
          title="학생 계정 메뉴"
          subtitle="계정 흐름과 비밀번호 설정 화면 미리보기"
          showChevron
          isLast
          onPress={() => navigation.navigate('StudentAccount')}
        />
      </Card>

      {/* 보기 화면 — 학생 / 학부모 (학부모는 반 톡 대신 공지·가정통신문·급식·시험) */}
      <SectionHeader title="보기 화면" caption="학생 · 학부모" />
      <Card>
        <Text style={styles.viewModeTitle}>{view.isParent ? '학부모 화면' : '학생 화면'}</Text>
        <Text style={styles.viewModeSub}>
          {view.isParent
            ? '학급 단톡(반 톡)을 숨기고 학교 공지 · 가정통신문 동의/제출 · 급식 · 시험 D-day를 보여 줘요.'
            : '우리 학교 · 시간표 · 우리 반 · 반 톡을 모두 보여 줘요.'}
        </Text>
        {view.fixedByAccount ? null : (
          <View style={styles.viewModeSegment}>
            <ChoiceChip label="학생 화면" selected={!view.isParent} onPress={() => view.setMode('student')} />
            <ChoiceChip label="학부모 화면" selected={view.isParent} onPress={() => view.setMode('parent')} />
          </View>
        )}
        <Text style={styles.viewModeNote}>
          {view.lockReason === 'parent'
            ? '학부모 계정으로 로그인해서 항상 학부모 화면이에요.'
            : view.lockReason === 'student'
              ? '학생 계정으로 로그인해서 항상 학생 화면이에요.'
              : '학부모 계정으로 가입하면 승인 후 자동으로 학부모 화면으로 열려요. 지금은 미리보기 전환이에요.'}
        </Text>
      </Card>

      {/* 선생님 개인톡 — 로그인 뒤에는 아직 서버 방이 없어 미리보기에서만 보여 준다 */}
      {auth.serverMode ? null : (
        <>
          <SectionHeader title="선생님 개인톡" caption="상담 가능 시간 · 근무시간 외 자동 안내" />
          <OfficeHoursCard />
        </>
      )}

      {/* 관리자 코드는 서버가 없을 때의 미리보기. 연결된 뒤에는 교사 로그인을 쓴다. */}
      {isSupabaseConfigured ? null : (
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
      )}

      {isSupabaseConfigured ? (
        <>
          <SectionHeader title="공지 올리기" caption="선생님 화면" />
          <Card>
            <ListRow
              title="선생님 화면에서 올려요"
              subtitle="학교 공지·반 공지·수행평가는 /teacher 와 /admin 에서 등록해요."
              isLast
            />
          </Card>
        </>
      ) : (
        <>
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
        </>
      )}

      {/* 시간표 변경 (임시시간표) */}
      <SectionHeader
        title="시간표 변경"
        caption="보강·결강·단축·특별실 · 시간표 탭에 바로 반영"
      />
      <Card padded={false}>
        {overrides.length === 0 ? (
          <Text style={styles.emptyChange}>등록된 변경이 없어요.</Text>
        ) : (
          overrides.map((override, index) => (
            <View
              key={override.id}
              style={[styles.changeRow, index < overrides.length - 1 && styles.rowDivider]}
            >
              <View style={styles.changeTextBlock}>
                <View style={styles.changeTitleRow}>
                  <Pill label={override.kind} tone={CHANGE_TONE[override.kind]} />
                  <Text style={styles.changeTitle}>
                    {WEEKDAY_LABEL[override.day]}요일 {override.period}교시
                  </Text>
                  <Text style={styles.changeDate}>{override.date.slice(5).replace('-', '/')}</Text>
                </View>
                <Text style={styles.changeSubtitle}>
                  {override.originalSubject} → {override.subject ?? '수업 없음'}
                  {override.reason ? ` · ${override.reason}` : ''}
                </Text>
              </View>
              <Pressable
                onPress={() => handleRemoveChange(override)}
                accessibilityRole="button"
                accessibilityLabel={`${WEEKDAY_LABEL[override.day]}요일 ${override.period}교시 ${override.kind} 변경 삭제`}
                hitSlop={touch.hitSlop}
                style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
              >
                <Ionicons name="trash-outline" size={18} color={c.red} />
              </Pressable>
            </View>
          ))
        )}
      </Card>

      <Card style={styles.formCard}>
        <Text style={styles.fieldLabel}>요일</Text>
        <View style={styles.chipRow}>
          {WEEKDAY_CHOICES.map((day) => (
            <ChoiceChip
              key={day}
              label={`${WEEKDAY_LABEL[day]}요일`}
              selected={changeDay === day}
              onPress={() => setChangeDay(day)}
            />
          ))}
        </View>

        <Text style={styles.fieldLabel}>교시</Text>
        <View style={styles.chipRow}>
          {PERIOD_CHOICES.map((period) => (
            <ChoiceChip
              key={period}
              label={`${period}교시`}
              selected={changePeriod === period}
              onPress={() => setChangePeriod(period)}
            />
          ))}
        </View>

        <Text style={styles.fieldLabel}>변경 유형</Text>
        <View style={styles.chipRow}>
          {CHANGE_KINDS.map((kind) => (
            <ChoiceChip
              key={kind}
              label={kind}
              selected={changeKind === kind}
              onPress={() => setChangeKind(kind)}
            />
          ))}
        </View>

        <Text style={styles.currentHint}>
          현재 {WEEKDAY_LABEL[changeDay]}요일 {changePeriod}교시:{' '}
          {baseSlot ? `${baseSlot.subject} · ${baseSlot.teacher ?? '-'}` : '수업 없음'} (
          {basePeriod?.start} – {basePeriod?.end})
        </Text>

        {changeKind !== '결강' ? (
          <>
            <Text style={styles.fieldLabel}>변경 후 과목</Text>
            <TextInput
              value={changeSubject}
              onChangeText={setChangeSubject}
              placeholder={baseSlot?.subject ?? '예: 수학'}
              placeholderTextColor={c.secondaryText}
              style={styles.fieldInput}
              accessibilityLabel="변경 후 과목"
            />
            <Text style={styles.fieldLabel}>교실 (선택)</Text>
            <TextInput
              value={changeRoom}
              onChangeText={setChangeRoom}
              placeholder={baseSlot?.room ?? '예: 2-1 교실'}
              placeholderTextColor={c.secondaryText}
              style={styles.fieldInput}
              accessibilityLabel="변경 후 교실"
            />
          </>
        ) : null}

        {changeKind === '단축' ? (
          <>
            <Text style={styles.fieldLabel}>종료 시각</Text>
            <TextInput
              value={changeEnd}
              onChangeText={setChangeEnd}
              placeholder={basePeriod?.end ?? '15:50'}
              placeholderTextColor={c.secondaryText}
              autoCapitalize="none"
              style={styles.fieldInput}
              accessibilityLabel="단축 수업 종료 시각"
            />
          </>
        ) : null}

        <Text style={styles.fieldLabel}>사유 (선택)</Text>
        <TextInput
          value={changeReason}
          onChangeText={setChangeReason}
          placeholder="예: 담당 선생님 출장"
          placeholderTextColor={c.secondaryText}
          style={styles.fieldInput}
          accessibilityLabel="변경 사유"
        />

        {changeError ? <Text style={styles.errorText}>{changeError}</Text> : null}
        {changeNotice ? <Text style={styles.noticeText}>{changeNotice}</Text> : null}

        <Pressable
          onPress={handleRegisterChange}
          accessibilityRole="button"
          accessibilityLabel="시간표 변경 등록"
          style={({ pressed }) => [styles.submitButton, pressed && styles.pressed]}
        >
          <Text style={styles.submitText}>변경 등록</Text>
        </Pressable>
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
            <Ionicons name="checkmark-circle" size={16} color={c.green} />
            <Text style={styles.checkText}>개인정보처리방침 · 계정 탈퇴 · 14세 미만 보호자 동의</Text>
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
          subtitle="수집 항목·보관·파기·문의처"
          showChevron
          onPress={() => navigation.navigate('Privacy')}
        />
        <ListRow
          title="계정 탈퇴"
          subtitle="요청·확인 후 7일 안 처리"
          showChevron
          onPress={() => navigation.navigate('Privacy')}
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
        동해온 (Donghae On) · {schoolProfile.name}
        {auth.classLabel ? ` · ${auth.classLabel}` : ` ${schoolProfile.classLabel} 프로젝트`}
        {'\n'}
        {auth.serverMode
          ? '로그인한 반의 서버 데이터를 보여 줘요. 시간표 과목은 NEIS 연결 후 채워져요.'
          : '로그인 전 화면의 데이터는 샘플입니다.'}
      </Text>
    </Screen>
  );
}

/** 폼 선택 칩 — 44pt 터치, 선택 상태를 배경+테두리+굵기로 함께 보여 준다 */
function ChoiceChip({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      style={({ pressed }) => [styles.chip, selected && styles.chipSelected, pressed && styles.pressed]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{label}</Text>
    </Pressable>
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
      backgroundColor: c.inputFill,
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
    viewModeTitle: {
      ...typography.headline,
      color: c.text,
    },
    viewModeSub: {
      ...typography.footnote,
      color: c.secondaryText,
      marginTop: 4,
      lineHeight: 19,
    },
    viewModeSegment: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginTop: spacing.s12,
    },
    viewModeNote: {
      ...typography.caption,
      color: c.secondaryText,
      marginTop: spacing.sm,
      lineHeight: 17,
    },

    /* 시간표 변경 */
    emptyChange: {
      ...typography.subhead,
      color: c.secondaryText,
      textAlign: 'center',
      paddingVertical: spacing.lg,
      paddingHorizontal: spacing.md,
    },
    changeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.s12,
    },
    rowDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    changeTextBlock: {
      flex: 1,
      gap: 3,
    },
    changeTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 6,
    },
    changeTitle: {
      ...typography.subhead,
      fontWeight: '600',
      color: c.text,
    },
    changeDate: {
      ...typography.caption2,
      color: c.secondaryText,
      marginLeft: 'auto',
    },
    changeSubtitle: {
      ...typography.footnote,
      color: c.secondaryText,
    },
    deleteButton: {
      width: touch.min,
      height: touch.min,
      alignItems: 'center',
      justifyContent: 'center',
    },
    formCard: {
      marginTop: spacing.sm,
      gap: spacing.xs,
    },
    fieldLabel: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.secondaryText,
      marginTop: spacing.sm,
    },
    chipRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 6,
    },
    chip: {
      minHeight: touch.min,
      minWidth: touch.min,
      paddingHorizontal: spacing.s12,
      borderRadius: radius.sm,
      backgroundColor: c.inputFill,
      borderWidth: 1,
      borderColor: c.inputFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipSelected: {
      backgroundColor: c.blueSoft,
      borderColor: c.blue,
    },
    chipText: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.secondaryText,
    },
    chipTextSelected: {
      color: c.blueOnSoft,
    },
    currentHint: {
      ...typography.footnote,
      color: c.secondaryText,
      backgroundColor: c.inputFill,
      borderRadius: radius.sm,
      paddingHorizontal: spacing.s12,
      paddingVertical: spacing.sm,
      marginTop: spacing.sm,
      lineHeight: 18,
    },
    fieldInput: {
      minHeight: touch.min,
      borderRadius: radius.md,
      backgroundColor: c.inputFill,
      paddingVertical: 10,
      paddingHorizontal: 14,
      ...typography.body,
      color: c.text,
    },
    errorText: {
      ...typography.footnote,
      color: c.redOnSoft,
      marginTop: spacing.sm,
    },
    noticeText: {
      ...typography.footnote,
      color: c.greenOnSoft,
      marginTop: spacing.sm,
    },
    submitButton: {
      minHeight: touch.min,
      borderRadius: radius.md,
      backgroundColor: c.blue,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: spacing.md,
    },
    submitText: {
      ...typography.subhead,
      fontWeight: '600',
      color: c.white,
    },
  });
}
