import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Card from '../components/Card';
import GradientBackdrop from '../components/GradientBackdrop';
import LiveApprovalPanels from '../components/LiveApprovalPanels';
import NewsletterStatusCard from '../components/NewsletterStatusCard';
import OfficeHoursCard from '../components/OfficeHoursCard';
import Pill from '../components/Pill';
import TeacherAssignmentPanel from '../components/TeacherAssignmentPanel';
import TeacherAuthGate from '../components/TeacherAuthGate';
import TeacherQaPanel from '../components/TeacherQaPanel';
import {
  FormPreview,
  LockedCard,
  PermissionList,
  PreviewBanner,
  RoleBadge,
  RoleSwitcher,
  SegmentedTabs,
  StatCard,
} from '../components/TeacherKit';
import {
  TEACHER_FORMS,
  TEACHER_ROLE_META,
  TEACHER_ROLE_ORDER,
  capabilitiesFor,
  canUseForm,
  teacherProfile,
  teacherSchool,
  teacherTaskSummary,
  teacherWeekChanges,
  type TeacherFormId,
  type TeacherRole,
} from '../data/teacher';
import type { RootStackParamList } from '../navigation/types';
import { useAuth } from '../state/AuthProvider';
import { useApprovals } from '../data/useApprovals';
import { useLiveClassLabels, useClassChoiceSets, useTeacherWrites } from '../data/useTeacherWrites';
import { useTeacherQa } from '../data/useTeacherQa';
import { radius, spacing, typography, useColors, type Palette } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Section = 'home' | 'write' | 'approve' | 'qa';

const SECTIONS = [
  { key: 'home' as Section, label: '홈', icon: 'grid-outline' as const },
  { key: 'write' as Section, label: '작성', icon: 'create-outline' as const },
  { key: 'approve' as Section, label: '승인', icon: 'person-add-outline' as const },
  { key: 'qa' as Section, label: '질문 답변', icon: 'chatbubbles-outline' as const },
];

/**
 * 선생님 모바일 화면 — `/teacher` (390~430pt)
 *
 * 교장·교감·담임·교과 네 직급을 미리보기로 전환하며 권한 차이를 확인한다.
 * Supabase 연결 전이므로 모든 저장·승인은 미리보기이며 입력값을 보관하지 않는다.
 */
export default function TeacherMobileScreen() {
  return (
    <TeacherAuthGate>
      <TeacherMobileContent />
    </TeacherAuthGate>
  );
}

function TeacherMobileContent() {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const insets = useSafeAreaInsets();
  const auth = useAuth();
  const writes = useTeacherWrites();

  const [role, setRole] = useState<TeacherRole>(() =>
    auth.role && auth.role !== 'student' && auth.role !== 'parent' ? auth.role : 'homeroom_teacher',
  );
  const [section, setSection] = useState<Section>('home');
  const [openFormId, setOpenFormId] = useState<TeacherFormId | null>(null);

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
  const openForm = TEACHER_FORMS.find((form) => form.id === openFormId) ?? null;

  return (
    <View style={s.root}>
      <GradientBackdrop />
      <ScrollView
        contentContainerStyle={[
          s.content,
          { paddingTop: insets.top + spacing.sm, paddingBottom: insets.bottom + spacing.s32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={s.stage}>
          <View style={s.header}>
            <View style={s.headerText}>
              <Text style={s.eyebrow}>동해온 교사용 · 모바일</Text>
              <Text style={s.title} accessibilityRole="header">
                선생님 화면
              </Text>
              <Text style={s.subtitle}>
                {teacherSchool.name} · {teacherSchool.semesterLabel}
              </Text>
            </View>
            <View style={s.avatar}>
              <Ionicons name="person" size={20} color={c.blueOnSoft} />
            </View>
          </View>

          <Card style={s.card}>
            <View style={s.profileRow}>
              <View style={s.profileText}>
                <Text style={s.profileName}>{auth.serverMode ? auth.displayName ?? meta.displayName : meta.displayName}</Text>
                <Text style={s.profileSub}>
                  {auth.serverMode
                    ? classLine
                    : caps.viewAllClasses
                      ? `${teacherProfile.subject} 교과 · ${meta.scope}`
                      : teacherProfile.classes.join(' · ')}
                </Text>
              </View>
              <RoleBadge role={role} compact />
            </View>
            <Text style={s.roleSummary}>{meta.summary}</Text>
            {auth.serverMode ? null : (
              <RoleSwitcher value={role} onChange={setRole} roles={TEACHER_ROLE_ORDER} />
            )}
          </Card>

          <PreviewBanner />

          {openForm ? (
            <Card style={s.card}>
              <FormPreview
                def={openForm}
                role={role}
                scopeLabel={scopeLabel}
                onClose={() => setOpenFormId(null)}
                choiceSets={choiceSets}
                onSubmit={writes.enabled ? (values) => writes.submit(openForm.id, values) : undefined}
              />
            </Card>
          ) : (
            <>
              <SegmentedTabs items={SECTIONS} value={section} onChange={setSection} />

              {section === 'home' ? (
                <HomeSection caps={caps} summary={summary} classes={classes} homeroomLabel={homeroomLabel} role={role} />
              ) : null}

              {section === 'write' ? (
                <WriteSection
                  role={role}
                  onOpen={(id) => {
                    setOpenFormId(id);
                  }}
                />
              ) : null}

              {section === 'approve' ? (
                <>
                  <LiveApprovalPanels caps={caps} role={role} />
                  {/* 승인 다음 단계 — 담당 반·역할 배정 (교장·교감만 저장) */}
                  <TeacherAssignmentPanel role={role} />
                </>
              ) : null}

              {section === 'qa' ? (
                <Card style={s.card}>
                  <TeacherQaPanel qa={qa} />
                </Card>
              ) : null}
            </>
          )}

          <Text style={s.footer}>
            동해온 교사용은 PC 웹(`/admin`)과 모바일(`/teacher`)이 같은 데이터를 씁니다.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

/* ------------------------------------------------------------------ */

function HomeSection({
  caps,
  summary,
  classes,
  homeroomLabel,
  role,
}: {
  caps: ReturnType<typeof capabilitiesFor>;
  summary: ReturnType<typeof teacherTaskSummary>;
  classes: string[];
  homeroomLabel: string | null;
  role: TeacherRole;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();

  return (
    <>
      <Card style={s.card}>
        <Text style={s.cardTitle}>오늘 할 일</Text>
        <View style={s.statRow}>
          <StatCard
            label={caps.approveTeachers ? '교사 승인' : '학생 승인'}
            value={caps.approveTeachers ? summary.pendingTeachers : summary.pendingStudents}
            caption={caps.approveTeachers ? '교장·교감' : '담임 반'}
          />
          <StatCard label="시간표 변경" value={summary.weekChanges} caption="이번 주" />
          <StatCard label="Q&A 질문" value={summary.openQuestions} caption="답변 대기" />
        </View>
      </Card>

      {caps.approveStudents || caps.viewAllClasses ? <NewsletterStatusCard /> : null}

      <Card style={s.card}>
        <Text style={s.cardTitle}>TV 보드</Text>
        <Text style={s.cardCaption}>
          교무실 PC나 현관 TV에 띄우는 오늘 시간표 화면이에요. 위임받은 시간표 관리자는 보드로 바로 확인해요.
        </Text>
        <BoardLinkRow screen="BoardTeachers" label="교무실 보드 · 교사별 오늘 시간표" caption="/board/teachers" icon="tv-outline" />
        <BoardLinkRow screen="BoardClasses" label="현관 보드 · 학년·반별 오늘 시간표" caption="/board/classes" icon="easel-outline" />
      </Card>

      <Card style={s.card}>
        <Text style={s.cardTitle}>{caps.viewAllClasses ? '전체 반' : '담당 반'}</Text>
        <View style={s.classRow}>
          {classes.length === 0 ? (
            <Text style={s.cardCaption}>담당 반이 아직 없어요.</Text>
          ) : (
            classes.slice(0, 8).map((item) => (
              <Pill key={item} label={item} tone={item === homeroomLabel ? 'green' : 'gray'} />
            ))
          )}
        </View>
        <Text style={s.cardCaption}>
          {caps.viewAllClasses
            ? '교장·교감은 모든 반의 공지·시간표를 열람하고 승인할 수 있어요.'
            : '담임은 담당 반 전체, 교과는 배정된 반의 수업 자료를 관리해요.'}
        </Text>
      </Card>

      <Card style={s.card}>
        <Text style={s.cardTitle}>직급별 권한</Text>
        <Text style={s.cardCaption}>{TEACHER_ROLE_META[role].label} 권한 기준 · 서버(RLS)가 같은 규칙으로 막아요.</Text>
        <PermissionList caps={caps} />
      </Card>

      <Card style={s.card}>
        <Text style={s.cardTitle}>이번 주 시간표 변경</Text>
        {auth.serverMode ? (
          <Text style={s.cardCaption}>
            시간표 변경은 ‘시간표 변경’ 폼에서 등록하고, 교무실·현관 TV 보드에서 한눈에 확인해요.
          </Text>
        ) : (
          teacherWeekChanges.map((change) => (
            <View key={change.id} style={s.changeRow}>
              <View style={s.changeText}>
                <Text style={s.changeWhen}>{change.when}</Text>
                <Text style={s.changeReason}>{change.reason}</Text>
              </View>
              <Pill label={change.kind} tone={change.kind === '결강' ? 'red' : change.kind === '보강' ? 'blue' : 'orange'} />
            </View>
          ))
        )}
      </Card>

      {auth.serverMode ? null : (
        <View style={s.card}>
          <OfficeHoursCard compact />
        </View>
      )}
    </>
  );
}

function WriteSection({ role, onOpen }: { role: TeacherRole; onOpen: (id: TeacherFormId) => void }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <Card style={s.card}>
      <Text style={s.cardTitle}>등록 폼 미리보기</Text>
      <Text style={s.cardCaption}>
        공지·가정통신문·수행평가·시험범위·시간표 변경을 모바일에서도 같은 폼으로 등록해요.
      </Text>
      <View style={s.formList}>
        {TEACHER_FORMS.map((form, index) => {
          const allowed = canUseForm(form, role);
          if (!allowed) {
            return <LockedCard key={form.id} title={form.title} note={form.lockedNote ?? '이 직급은 작성 권한이 없어요.'} />;
          }
          return (
            <Pressable
              key={form.id}
              onPress={() => onOpen(form.id)}
              accessibilityRole="button"
              accessibilityLabel={`${form.title} 등록 폼 미리보기`}
              style={({ pressed }) => [
                s.formRow,
                index === TEACHER_FORMS.length - 1 && s.formRowLast,
                pressed && { backgroundColor: c.cardPressed },
              ]}
            >
              <View style={s.formRowIcon}>
                <Ionicons name={form.icon as IconName} size={18} color={c.blueOnSoft} />
              </View>
              <View style={s.formRowText}>
                <Text style={s.formRowTitle}>{form.title}</Text>
                <Text style={s.formRowSub}>{form.description}</Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={c.tertiaryText} />
            </Pressable>
          );
        })}
      </View>
    </Card>
  );
}

/* ------------------------------------------------------------------ */

function BoardLinkRow({
  screen,
  label,
  caption,
  icon,
}: {
  screen: 'BoardTeachers' | 'BoardClasses';
  label: string;
  caption: string;
  icon: IconName;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  return (
    <Pressable
      onPress={() => navigation.navigate(screen)}
      accessibilityRole="link"
      accessibilityLabel={`${label} 열기 (${caption})`}
      style={({ pressed }) => [s.formRow, s.formRowLast, pressed && { backgroundColor: c.cardPressed }]}
    >
      <View style={s.formRowIcon}>
        <Ionicons name={icon} size={18} color={c.blueOnSoft} />
      </View>
      <View style={s.formRowText}>
        <Text style={s.formRowTitle}>{label}</Text>
        <Text style={s.formRowSub}>{caption}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={c.tertiaryText} />
    </Pressable>
  );
}

/* ------------------------------------------------------------------ */

function createStyles(c: Palette) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: c.backdrop[0] },
    content: { paddingHorizontal: spacing.gutter, alignItems: 'center' },
    stage: { width: '100%', maxWidth: 430, gap: spacing.s12 },
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.s12, marginTop: spacing.xs },
    headerText: { flex: 1 },
    eyebrow: { ...typography.captionBold, color: c.blueOnSoft },
    title: { ...typography.largeTitle, color: c.text, marginTop: 2 },
    subtitle: { ...typography.subhead, color: c.secondaryText, marginTop: 2 },
    avatar: {
      width: 40,
      height: 40,
      borderRadius: radius.pill,
      backgroundColor: c.blueSoft,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: spacing.xs,
    },
    card: { padding: spacing.md, gap: spacing.s12 },
    profileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    profileText: { flex: 1, gap: 2 },
    profileName: { ...typography.headline, color: c.text },
    profileSub: { ...typography.caption, color: c.secondaryText },
    roleSummary: { ...typography.footnote, color: c.secondaryText, lineHeight: 18 },
    cardTitle: { ...typography.headline, color: c.text },
    cardCaption: { ...typography.footnote, color: c.secondaryText, lineHeight: 18 },
    statRow: { flexDirection: 'row', gap: spacing.sm },
    classRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    changeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
    changeText: { flex: 1, gap: 1 },
    changeWhen: { ...typography.subhead, fontWeight: '600', color: c.text },
    changeReason: { ...typography.caption, color: c.secondaryText },
    formList: { gap: spacing.xs },
    formRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s12,
      minHeight: 56,
      paddingVertical: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    formRowLast: { borderBottomWidth: 0 },
    formRowIcon: {
      width: 34,
      height: 34,
      borderRadius: radius.sm,
      backgroundColor: c.blueSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    formRowText: { flex: 1, gap: 2 },
    formRowTitle: { ...typography.subhead, fontWeight: '600', color: c.text },
    formRowSub: { ...typography.caption, color: c.secondaryText },
    footer: { ...typography.caption, color: c.secondaryText, textAlign: 'center', marginTop: spacing.sm, lineHeight: 16 },
  });
}
