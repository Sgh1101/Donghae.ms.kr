import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Card from '../components/Card';
import GradientBackdrop from '../components/GradientBackdrop';
import LiveApprovalPanels from '../components/LiveApprovalPanels';
import NewsletterStatusCard from '../components/NewsletterStatusCard';
import Pill from '../components/Pill';
import TeacherAssignmentPanel from '../components/TeacherAssignmentPanel';
import TeacherAuthGate from '../components/TeacherAuthGate';
import {
  FormPreview,
  LockedCard,
  PermissionList,
  PreviewBanner,
  RoleBadge,
  RoleSwitcher,
  StatCard,
} from '../components/TeacherKit';
import {
  TEACHER_FORMS,
  TEACHER_ROLE_META,
  TEACHER_ROLE_ORDER,
  capabilitiesFor,
  canUseForm,
  pendingStudents,
  teacherProfile,
  teacherSchool,
  teacherTaskSummary,
  teacherWeekChanges,
  type TeacherCapabilities,
  type TeacherFormId,
  type TeacherRole,
} from '../data/teacher';
import type { RootStackParamList } from '../navigation/types';
import { useAuth } from '../state/AuthProvider';
import { useApprovals } from '../data/useApprovals';
import { useClassChoiceSets, useLiveClassLabels, useTeacherWrites } from '../data/useTeacherWrites';
import { useTeacherQa } from '../data/useTeacherQa';
import TeacherQaPanel from '../components/TeacherQaPanel';
import NeisSyncPanel from '../components/NeisSyncPanel';
import { radius, spacing, typography, useColors, type Palette } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** PC 2단 레이아웃 기준 폭 (docs/deploy-vercel.md) */
export const ADMIN_WIDE_BREAKPOINT = 1280;

type MenuKey = 'home' | TeacherFormId | 'approvals' | 'assignments' | 'qa' | 'neis';

interface MenuEntry {
  key: MenuKey;
  label: string;
  icon: IconName;
  caption: string;
}

const MENU: MenuEntry[] = [
  { key: 'home', label: '대시보드', icon: 'grid-outline', caption: '오늘 할 일·권한 요약' },
  ...TEACHER_FORMS.map<MenuEntry>((form) => ({
    key: form.id,
    label: form.title,
    icon: form.icon as IconName,
    caption: form.audience,
  })),
  { key: 'approvals', label: '승인 관리', icon: 'person-add-outline', caption: '학생·교사 승인 대기' },
  { key: 'qa', label: '질문 답변', icon: 'chatbubbles-outline', caption: '우리 반 공지 Q&A 답변' },
  { key: 'neis', label: '나이스 동기화', icon: 'cloud-download-outline', caption: '학사일정·급식·시간표를 서버로 가져오기' },
  { key: 'assignments', label: '담당 반 배정', icon: 'people-outline', caption: '교사 학년·반·담임/교과 지정' },
];

/**
 * 선생님 PC 대시보드 — `/admin` (1280px 이상 2단, 좁으면 1단)
 *
 * 넓은 화면: 왼쪽(직급·반·메뉴) + 오른쪽(작성·승인 패널) 2단
 * 좁은 화면: 직급 카드 → 가로 메뉴 칩 → 패널 순서의 1단 (모바일 관리자 모드)
 * Supabase 연결 전이므로 모든 저장·승인은 미리보기다.
 */
export default function AdminDashboardScreen() {
  return (
    <TeacherAuthGate>
      <AdminDashboardContent />
    </TeacherAuthGate>
  );
}

function AdminDashboardContent() {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isWide = width >= ADMIN_WIDE_BREAKPOINT;
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const auth = useAuth();
  const writes = useTeacherWrites();

  const [role, setRole] = useState<TeacherRole>(() =>
    auth.role && auth.role !== 'student' && auth.role !== 'parent' ? auth.role : 'principal',
  );
  const [menu, setMenu] = useState<MenuKey>('home');

  // 서버 직급이 있으면 화면의 직급도 그 값으로 맞춘다 (미리보기 전환은 그대로 허용).
  useEffect(() => {
    if (auth.role && auth.role !== 'student' && auth.role !== 'parent') setRole(auth.role);
  }, [auth.role]);

  const caps = capabilitiesFor(role);
  const meta = TEACHER_ROLE_META[role];
  const approvals = useApprovals(role);
  const liveClasses = useLiveClassLabels();
  const choiceSets = useClassChoiceSets();
  const qa = useTeacherQa();
  const baseSummary = teacherTaskSummary(caps);
  const summary = auth.serverMode
    ? {
        ...baseSummary,
        pendingStudents: approvals.students.length,
        pendingTeachers: approvals.teachers.length,
        weekChanges: 0,
        openQuestions: qa.pendingCount,
      }
    : baseSummary;
  const sampleClasses = caps.viewAllClasses ? teacherProfile.allClasses : teacherProfile.classes;
  const classes = auth.serverMode ? liveClasses.labels : sampleClasses;
  const homeroomLabel = auth.serverMode ? liveClasses.homeroomLabel : teacherProfile.homeroomClass;
  const classLine = classes.length > 0 ? classes.join(' · ') : '담당 반 없음';
  const scopeLabel = caps.schoolWideWrite ? '학교 전체 · 모든 반' : `${classLine} (담당 반)`;
  const selectedForm = TEACHER_FORMS.find((form) => form.id === menu) ?? null;

  return (
    <View style={s.root}>
      <GradientBackdrop />
      <ScrollView
        contentContainerStyle={[
          s.page,
          { paddingTop: insets.top + spacing.md, paddingBottom: insets.bottom + spacing.s32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* 상단 바 */}
        <View style={s.topBar}>
          <View style={s.brand}>
            <View style={s.brandMark}>
              <Ionicons name="school" size={20} color={c.white} />
            </View>
            <View>
              <Text style={s.brandTitle}>동해온 교사용</Text>
              <Text style={s.brandSub}>관리자 대시보드 · {teacherSchool.name}</Text>
            </View>
          </View>
          <View style={s.topRight}>
            <View style={s.topMeta}>
              <Text style={s.topMetaText}>{teacherSchool.semesterLabel}</Text>
              <Text style={s.topMetaSub}>{teacherSchool.weekLabel}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="알림" style={({ pressed }) => [s.iconButton, pressed && s.pressed]}>
              <Ionicons name="notifications-outline" size={19} color={c.text} />
              <View style={s.dot} />
            </Pressable>
            <View style={s.topProfile}>
              <Text style={s.topProfileName}>{auth.serverMode ? auth.displayName ?? meta.displayName : meta.displayName}</Text>
              <Pill label={meta.label} tone={meta.tone} solid />
            </View>
          </View>
        </View>

        <View style={[s.body, isWide ? s.bodyWide : s.bodyNarrow]}>
          {/* 왼쪽 — 직급·메뉴·반 */}
          {isWide ? (
            <View style={s.sidebarWide}>
              <ProfileCard
                role={role}
                onChange={setRole}
                classes={classes}
                caps={caps}
                displayName={auth.serverMode ? auth.displayName : null}
                homeroomLabel={homeroomLabel}
                lockRole={auth.serverMode}
              />
              <Card style={s.sideCard}>
                <View style={s.sideHeaderRow}>
                  <Text style={s.sideCardTitle}>메뉴</Text>
                  <Pill label={`${MENU.length}개`} tone="gray" />
                </View>
                <MenuList role={role} menu={menu} onSelect={setMenu} />
              </Card>
              <BoardLinksCard onOpen={(screen) => navigation.navigate(screen)} />
            </View>
          ) : (
            <>
              <ProfileCard
                role={role}
                onChange={setRole}
                classes={classes}
                caps={caps}
                displayName={auth.serverMode ? auth.displayName : null}
                homeroomLabel={homeroomLabel}
                lockRole={auth.serverMode}
              />
              <Card style={s.chipCard}>
                <MenuChips role={role} menu={menu} onSelect={setMenu} />
              </Card>
              <BoardLinksCard onOpen={(screen) => navigation.navigate(screen)} compact />
            </>
          )}

          {/* 오른쪽 — 선택한 메뉴 패널 */}
          <View style={s.panel}>
            <Card style={s.panelCard}>
              <PanelHeader menu={menu} scopeLabel={scopeLabel} />

              {menu === 'home' ? <HomePanel caps={caps} summary={summary} role={role} /> : null}

              {selectedForm ? (
                canUseForm(selectedForm, role) ? (
                  <FormPreview
                    def={selectedForm}
                    role={role}
                    scopeLabel={scopeLabel}
                    showHeader={false}
                    choiceSets={choiceSets}
                    onSubmit={
                      writes.enabled
                        ? (values) => writes.submit(selectedForm.id, values)
                        : undefined
                    }
                  />
                ) : (
                  <LockedCard title={selectedForm.title} note={selectedForm.lockedNote ?? '이 직급은 작성 권한이 없어요.'} />
                )
              ) : null}

              {menu === 'approvals' ? <LiveApprovalPanels caps={caps} role={role} wide={isWide} /> : null}

              {menu === 'qa' ? <TeacherQaPanel qa={qa} wide={isWide} /> : null}

              {menu === 'neis' ? <NeisSyncPanel role={role} serverMode={auth.serverMode} /> : null}

              {menu === 'assignments' ? <TeacherAssignmentPanel role={role} wide={isWide} /> : null}
            </Card>

            <View style={s.panelFooter}>
              <Text style={s.footerText}>
                {isWide ? 'PC 대시보드 · 1280px 이상 2단 레이아웃' : '좁은 화면 · 모바일 관리자 모드 1단으로 전환'}
              </Text>
              <Text style={s.footerText}>모바일 화면은 /teacher 에서 열 수 있어요.</Text>
              <Text style={s.footerText}>보드: /board/teachers · /board/classes</Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * 왼쪽 사이드바 조각
 * ------------------------------------------------------------------ */

function ProfileCard({
  role,
  onChange,
  classes,
  caps,
  displayName,
  homeroomLabel,
  lockRole,
}: {
  role: TeacherRole;
  onChange: (role: TeacherRole) => void;
  classes: string[];
  caps: TeacherCapabilities;
  displayName: string | null;
  homeroomLabel: string | null;
  lockRole: boolean;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const meta = TEACHER_ROLE_META[role];

  return (
    <Card style={s.sideCard}>
      <View style={s.sideHeaderRow}>
        <View style={s.sideProfileText}>
          <Text style={s.sideName}>{displayName ?? meta.displayName}</Text>
          <Text style={s.sideScope}>{lockRole ? (classes.length > 0 ? classes.join(' · ') : '담당 반 없음') : meta.scope}</Text>
        </View>
        <RoleBadge role={role} compact />
      </View>
      <Text style={s.sideSummary}>{meta.summary}</Text>
      {lockRole ? null : <RoleSwitcher value={role} onChange={onChange} roles={TEACHER_ROLE_ORDER} />}

      <View style={s.divider} />
      <View style={s.sideHeaderRow}>
        <Text style={s.sideCardTitle}>{caps.viewAllClasses ? '전체 반' : '담당 반'}</Text>
        <Pill label={`${classes.length}개 반`} tone="gray" />
      </View>
      <View style={s.classList}>
        {classes.length === 0 ? (
          <Text style={s.emptyText}>담당 반이 아직 없어요.</Text>
        ) : (
          classes.map((item) => (
            <View key={item} style={s.classChip}>
              <Ionicons
                name={item === homeroomLabel ? 'star' : 'ellipse-outline'}
                size={item === homeroomLabel ? 12 : 11}
                color={item === homeroomLabel ? c.orange : c.tertiaryText}
              />
              <Text style={s.className}>{item}</Text>
            </View>
          ))
        )}
      </View>
    </Card>
  );
}

function MenuList({
  role,
  menu,
  onSelect,
}: {
  role: TeacherRole;
  menu: MenuKey;
  onSelect: (key: MenuKey) => void;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <View style={s.menuList}>
      {MENU.map((entry) => {
        const active = entry.key === menu;
        const form = TEACHER_FORMS.find((item) => item.id === entry.key);
        const locked = form ? !canUseForm(form, role) : false;
        return (
          <Pressable
            key={entry.key}
            onPress={() => onSelect(entry.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${entry.label} 열기`}
            style={({ pressed }) => [s.menuRow, active && s.menuRowActive, pressed && s.pressed]}
          >
            <Ionicons name={entry.icon} size={17} color={active ? c.blueOnSoft : c.secondaryText} />
            <View style={s.menuText}>
              <Text style={[s.menuLabel, active && s.menuLabelActive]}>{entry.label}</Text>
              <Text style={s.menuCaption}>{entry.caption}</Text>
            </View>
            {locked ? <Ionicons name="lock-closed" size={13} color={c.tertiaryText} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/** 좁은 화면용 가로 메뉴 칩 */
function MenuChips({
  role,
  menu,
  onSelect,
}: {
  role: TeacherRole;
  menu: MenuKey;
  onSelect: (key: MenuKey) => void;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chipRow}>
      {MENU.map((entry) => {
        const active = entry.key === menu;
        const form = TEACHER_FORMS.find((item) => item.id === entry.key);
        const locked = form ? !canUseForm(form, role) : false;
        return (
          <Pressable
            key={entry.key}
            onPress={() => onSelect(entry.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${entry.label} 열기`}
            style={({ pressed }) => [s.menuChip, active && s.menuChipActive, pressed && s.pressed]}
          >
            <Ionicons name={entry.icon} size={15} color={active ? c.blueOnSoft : c.secondaryText} />
            <Text style={[s.menuChipText, active && s.menuChipTextActive]}>{entry.label}</Text>
            {locked ? <Ionicons name="lock-closed" size={11} color={c.tertiaryText} /> : null}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/* ------------------------------------------------------------------ *
 * TV 보드 바로가기 — 교무실(`/board/teachers`) · 현관(`/board/classes`)
 * ------------------------------------------------------------------ */

const BOARD_LINKS: {
  screen: 'BoardTeachers' | 'BoardClasses';
  label: string;
  caption: string;
  icon: IconName;
  path: string;
}[] = [
  {
    screen: 'BoardTeachers',
    label: '교무실 TV 보드',
    caption: '교사별 오늘 시간표 · 변경 현황',
    icon: 'tv-outline',
    path: '/board/teachers',
  },
  {
    screen: 'BoardClasses',
    label: '현관 TV 보드',
    caption: '학년·반별 오늘 시간표',
    icon: 'easel-outline',
    path: '/board/classes',
  },
];

function BoardLinksCard({
  onOpen,
  compact = false,
}: {
  onOpen: (screen: 'BoardTeachers' | 'BoardClasses') => void;
  compact?: boolean;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <Card style={[s.sideCard, compact ? s.boardCardCompact : null]}>
      <View style={s.sideHeaderRow}>
        <Text style={s.sideCardTitle}>TV 보드 바로가기</Text>
        <Pill label="1440×900" tone="gray" />
      </View>
      <View style={compact ? s.boardRowCompact : s.boardList}>
        {BOARD_LINKS.map((link) => (
          <Pressable
            key={link.screen}
            onPress={() => onOpen(link.screen)}
            accessibilityRole="link"
            accessibilityLabel={`${link.label} 열기 (${link.path})`}
            style={({ pressed }) => [
              s.boardLink,
              compact ? s.boardLinkCompact : null,
              pressed && s.pressed,
            ]}
          >
            <View style={s.boardIcon}>
              <Ionicons name={link.icon} size={16} color={c.blueOnSoft} />
            </View>
            <View style={s.boardText}>
              <Text style={s.boardLabel}>{link.label}</Text>
              <Text style={s.boardCaption} numberOfLines={1}>
                {link.caption} · {link.path}
              </Text>
            </View>
            <Ionicons name="open-outline" size={14} color={c.tertiaryText} />
          </Pressable>
        ))}
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ *
 * 오른쪽 패널
 * ------------------------------------------------------------------ */

function PanelHeader({ menu, scopeLabel }: { menu: MenuKey; scopeLabel: string }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const entry = MENU.find((item) => item.key === menu);
  const form = TEACHER_FORMS.find((item) => item.id === menu);

  return (
    <View style={s.panelHeader}>
      <View style={s.panelHeaderText}>
        <Text style={s.panelTitle}>{entry?.label ?? '대시보드'}</Text>
        <Text style={s.panelCaption}>{form ? `${form.description} · ${scopeLabel}` : (entry?.caption ?? '')}</Text>
      </View>
      <PreviewBanner
        note={
          auth.serverMode
            ? '실시간 · 저장·승인은 서버(Supabase)에 바로 반영돼요.'
            : '미리보기 · 저장·승인은 Supabase 연결 후 동작해요.'
        }
      />
    </View>
  );
}

function HomePanel({
  caps,
  summary,
  role,
}: {
  caps: TeacherCapabilities;
  summary: ReturnType<typeof teacherTaskSummary>;
  role: TeacherRole;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();

  return (
    <View style={s.homeWrap}>
      <View style={s.statRow}>
        <StatCard label="학생 승인" value={summary.pendingStudents} caption={caps.approveStudents ? '담임 반' : '권한 없음'} />
        <StatCard label="교사 승인" value={summary.pendingTeachers} caption={caps.approveTeachers ? '교장·교감' : '권한 없음'} />
        <StatCard label="시간표 변경" value={summary.weekChanges} caption="이번 주" />
        <StatCard label="Q&A 질문" value={summary.openQuestions} caption="답변 대기" />
      </View>

      <View style={[s.homeGrid, s.homeGridWide]}>
        <View style={s.homeColumn}>
          <Text style={s.sectionTitle}>이번 주 시간표 변경</Text>
          {auth.serverMode ? (
            <Text style={s.emptyText}>시간표 변경은 ‘시간표 변경’ 메뉴에서 등록하고, 교무실·현관 TV 보드에서 한눈에 확인할 수 있어요.</Text>
          ) : (
            teacherWeekChanges.map((change) => (
              <View key={change.id} style={s.changeRow}>
                <View style={s.changeText}>
                  <Text style={s.changeWhen}>{change.when}</Text>
                  <Text style={s.changeReason}>{change.subject} · {change.reason}</Text>
                </View>
                <Pill label={change.kind} tone={change.kind === '결강' ? 'red' : change.kind === '보강' ? 'blue' : 'orange'} />
              </View>
            ))
          )}

          <Text style={[s.sectionTitle, s.sectionTitleGap]}>승인 대기</Text>
          {caps.approveStudents ? (
            auth.serverMode ? (
              <Text style={s.emptyText}>실서버 승인 목록은 왼쪽 ‘승인 관리’ 메뉴에서 확인하고 바로 승인할 수 있어요.</Text>
            ) : (
              pendingStudents.map((student) => (
              <View key={student.id} style={s.pendingRow}>
                <Text style={s.pendingName}>{student.classLabel} {student.studentNumber}번 · {student.name}</Text>
                <Text style={s.pendingMeta}>{student.requestedAt}</Text>
              </View>
            ))
            )
          ) : (
            <Text style={s.emptyText}>학생 승인 권한이 없어 표시할 항목이 없어요.</Text>
          )}
        </View>

        <View style={s.homeColumn}>
          <Text style={s.sectionTitle}>{TEACHER_ROLE_META[role].label} 권한</Text>
          <PermissionList caps={caps} />
          <View style={s.roleHint}>
            <Ionicons name="information-circle-outline" size={16} color={c.secondaryText} />
            <Text style={s.roleHintText}>
              직급을 바꾸면 이 대시보드와 모바일 화면의 메뉴·승인 권한이 함께 바뀝니다. 실제 권한은 서버(RLS)가 강제합니다.
            </Text>
          </View>
          {caps.approveStudents || caps.viewAllClasses ? <NewsletterStatusCard /> : null}
        </View>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ */

function createStyles(c: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.backdrop[0] },
    page: { paddingHorizontal: spacing.s24, gap: spacing.md, minHeight: '100%' },

    topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.s12 },
    brandMark: { width: 40, height: 40, borderRadius: radius.md, backgroundColor: c.blueSolid, alignItems: 'center', justifyContent: 'center' },
    brandTitle: { ...typography.title3, color: c.text },
    brandSub: { ...typography.caption, color: c.secondaryText },
    topRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.s12 },
    topMeta: { alignItems: 'flex-end' },
    topMetaText: { ...typography.footnote, fontWeight: '600', color: c.text },
    topMetaSub: { ...typography.caption, color: c.secondaryText },
    iconButton: { width: 40, height: 40, borderRadius: radius.pill, backgroundColor: c.glassRaised, alignItems: 'center', justifyContent: 'center' },
    dot: { position: 'absolute', top: 10, right: 11, width: 7, height: 7, borderRadius: 4, backgroundColor: c.red },
    topProfile: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    topProfileName: { ...typography.subhead, fontWeight: '600', color: c.text },

    body: { gap: spacing.md },
    bodyWide: { flexDirection: 'row', alignItems: 'flex-start' },
    bodyNarrow: { flexDirection: 'column' },
    sidebarWide: { width: 300, gap: spacing.s12 },
    sideCard: { padding: spacing.md, gap: spacing.s12 },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.separator, marginVertical: spacing.xxs },
    sideHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    sideProfileText: { gap: 2, flexShrink: 1 },
    sideName: { ...typography.headline, color: c.text },
    sideScope: { ...typography.caption, color: c.secondaryText },
    sideSummary: { ...typography.footnote, color: c.secondaryText, lineHeight: 18 },
    sideCardTitle: { ...typography.footnote, fontWeight: '700', color: c.text },
    menuList: { gap: 2 },
    menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 40, paddingHorizontal: spacing.sm, borderRadius: radius.sm },
    menuRowActive: { backgroundColor: c.blueSoft },
    menuText: { flex: 1, gap: 1 },
    menuLabel: { ...typography.subhead, fontWeight: '600', color: c.text },
    menuLabelActive: { color: c.blueOnSoft },
    menuCaption: { ...typography.caption2, color: c.secondaryText },
    classList: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    classChip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 28, paddingHorizontal: spacing.sm, borderRadius: radius.pill, backgroundColor: c.inputFill },
    className: { ...typography.caption, color: c.text },

    chipCard: { padding: spacing.sm },
    chipRow: { gap: spacing.xs, paddingHorizontal: 2 },
    menuChip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 36, paddingHorizontal: spacing.s12, borderRadius: radius.pill, backgroundColor: c.inputFill },
    menuChipActive: { backgroundColor: c.blueSoft },
    menuChipText: { ...typography.footnote, fontWeight: '600', color: c.secondaryText },
    menuChipTextActive: { color: c.blueOnSoft },

    panel: { flex: 1, gap: spacing.sm, minWidth: 0 },
    panelCard: { padding: spacing.s24, gap: spacing.md },
    panelHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md, flexWrap: 'wrap' },
    panelHeaderText: { flex: 1, minWidth: 220, gap: 2 },
    panelTitle: { ...typography.title2, color: c.text },
    panelCaption: { ...typography.footnote, color: c.secondaryText, lineHeight: 18 },
    panelFooter: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md, paddingHorizontal: spacing.xs, flexWrap: 'wrap' },
    footerText: { ...typography.caption, color: c.secondaryText },

    homeWrap: { gap: spacing.s24 },
    statRow: { flexDirection: 'row', gap: spacing.s12, flexWrap: 'wrap' },
    homeGrid: { gap: spacing.s24 },
    homeGridWide: { flexDirection: 'row', alignItems: 'flex-start' },
    homeColumn: { flex: 1, minWidth: 240, gap: spacing.sm },
    sectionTitle: { ...typography.headline, color: c.text },
    sectionTitleGap: { marginTop: spacing.s12 },
    changeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
    changeText: { flex: 1, gap: 1 },
    changeWhen: { ...typography.subhead, fontWeight: '600', color: c.text },
    changeReason: { ...typography.caption, color: c.secondaryText },
    pendingRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, paddingVertical: spacing.xs, minHeight: 24 },
    pendingName: { ...typography.subhead, color: c.text },
    pendingMeta: { ...typography.caption, color: c.secondaryText },
    emptyText: { ...typography.footnote, color: c.secondaryText },
    roleHint: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.s12, borderRadius: radius.md, backgroundColor: c.inputFill, marginTop: spacing.sm },
    roleHintText: { ...typography.caption, color: c.secondaryText, flex: 1, lineHeight: 16 },
    approvalGrid: { gap: spacing.s24 },
    approvalGridWide: { flexDirection: 'row', alignItems: 'flex-start' },
    approvalStack: { gap: spacing.s24 },

    boardCardCompact: { paddingVertical: spacing.sm },
    boardList: { gap: spacing.xs },
    boardRowCompact: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
    boardLink: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 44,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.xs,
      borderRadius: radius.sm,
      backgroundColor: c.blueSoft,
    },
    boardLinkCompact: { flex: 1, minWidth: 150, backgroundColor: c.inputFill },
    boardIcon: {
      width: 28,
      height: 28,
      borderRadius: radius.sm,
      backgroundColor: c.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    boardText: { flex: 1, minWidth: 0, gap: 1 },
    boardLabel: { ...typography.footnote, fontWeight: '700', color: c.text },
    boardCaption: { ...typography.caption2, color: c.secondaryText },

    pressed: { opacity: 0.7 },
  });
}
