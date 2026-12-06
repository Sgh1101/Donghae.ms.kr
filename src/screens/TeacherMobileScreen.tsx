import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Card from '../components/Card';
import GradientBackdrop from '../components/GradientBackdrop';
import Pill from '../components/Pill';
import {
  ApprovalGroup,
  FormPreview,
  LockedCard,
  PermissionList,
  PreviewBanner,
  RoleBadge,
  RoleSwitcher,
  SegmentedTabs,
  StatCard,
  TimetableManagerList,
} from '../components/TeacherKit';
import {
  TEACHER_FORMS,
  TEACHER_ROLE_META,
  TEACHER_ROLE_ORDER,
  capabilitiesFor,
  canUseForm,
  pendingStudents,
  pendingTeachers,
  teacherProfile,
  teacherSchool,
  teacherTaskSummary,
  teacherWeekChanges,
  type TeacherFormId,
  type TeacherRole,
} from '../data/teacher';
import type { RootStackParamList } from '../navigation/types';
import { radius, spacing, typography, useColors, type Palette } from '../theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Section = 'home' | 'write' | 'approve';

const SECTIONS = [
  { key: 'home' as Section, label: '홈', icon: 'grid-outline' as const },
  { key: 'write' as Section, label: '작성', icon: 'create-outline' as const },
  { key: 'approve' as Section, label: '승인', icon: 'person-add-outline' as const },
];

/**
 * 선생님 모바일 화면 — `/teacher` (390~430pt)
 *
 * 교장·교감·담임·교과 네 직급을 미리보기로 전환하며 권한 차이를 확인한다.
 * Supabase 연결 전이므로 모든 저장·승인은 미리보기이며 입력값을 보관하지 않는다.
 */
export default function TeacherMobileScreen() {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const insets = useSafeAreaInsets();

  const [role, setRole] = useState<TeacherRole>('homeroom_teacher');
  const [section, setSection] = useState<Section>('home');
  const [openFormId, setOpenFormId] = useState<TeacherFormId | null>(null);

  const caps = capabilitiesFor(role);
  const meta = TEACHER_ROLE_META[role];
  const summary = teacherTaskSummary(caps);
  const scopeLabel = caps.schoolWideWrite
    ? '학교 전체 · 모든 반'
    : `${teacherProfile.classes.join(' · ')} (담당 반)`;
  const openForm = TEACHER_FORMS.find((form) => form.id === openFormId) ?? null;
  const classes = caps.viewAllClasses ? teacherProfile.allClasses : teacherProfile.classes;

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
                <Text style={s.profileName}>{meta.displayName}</Text>
                <Text style={s.profileSub}>
                  {caps.viewAllClasses
                    ? `${teacherProfile.subject} 교과 · ${meta.scope}`
                    : `${teacherProfile.classes.join(' · ')}`}
                </Text>
              </View>
              <RoleBadge role={role} compact />
            </View>
            <Text style={s.roleSummary}>{meta.summary}</Text>
            <RoleSwitcher value={role} onChange={setRole} roles={TEACHER_ROLE_ORDER} />
          </Card>

          <PreviewBanner />

          {openForm ? (
            <Card style={s.card}>
              <FormPreview def={openForm} role={role} scopeLabel={scopeLabel} onClose={() => setOpenFormId(null)} />
            </Card>
          ) : (
            <>
              <SegmentedTabs items={SECTIONS} value={section} onChange={setSection} />

              {section === 'home' ? (
                <HomeSection caps={caps} summary={summary} classes={classes} role={role} />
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
                <ApproveSection caps={caps} />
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
  role,
}: {
  caps: ReturnType<typeof capabilitiesFor>;
  summary: ReturnType<typeof teacherTaskSummary>;
  classes: string[];
  role: TeacherRole;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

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
          {classes.slice(0, 8).map((item) => (
            <Pill key={item} label={item} tone={item === teacherProfile.homeroomClass ? 'green' : 'gray'} />
          ))}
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
        {teacherWeekChanges.map((change) => (
          <View key={change.id} style={s.changeRow}>
            <View style={s.changeText}>
              <Text style={s.changeWhen}>{change.when}</Text>
              <Text style={s.changeReason}>{change.reason}</Text>
            </View>
            <Pill label={change.kind} tone={change.kind === '결강' ? 'red' : change.kind === '보강' ? 'blue' : 'orange'} />
          </View>
        ))}
      </Card>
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

function ApproveSection({ caps }: { caps: ReturnType<typeof capabilitiesFor> }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <>
      <Card style={s.card}>
        <TimetableManagerList canGrant={caps.approveTeachers} compact />
      </Card>

      <Card style={s.card}>
        <ApprovalGroup
          title="학생 가입 승인"
          caption="담임·교장·교감이 담당 반 학생의 가입을 승인해요. 승인 전에는 반 데이터를 볼 수 없어요."
          locked={!caps.approveStudents}
          lockedNote="교과 선생님은 학생 승인 권한이 없어요. 담임 선생님이 승인해요."
          items={pendingStudents.map((student) => ({
            id: student.id,
            title: `${student.classLabel} ${student.studentNumber}번 · ${student.name}`,
            subtitle: `가입 요청 ${student.requestedAt}`,
            meta: '학번·이름 확인 후 승인',
          }))}
        />
      </Card>

      <Card style={s.card}>
        <ApprovalGroup
          title="교사 계정 승인"
          caption="교장·교감만 교사 계정을 추가하고 승인할 수 있어요."
          locked={!caps.approveTeachers}
          lockedNote="교장·교감만 교사 계정을 승인할 수 있어요."
          items={pendingTeachers.map((teacher) => ({
            id: teacher.id,
            title: teacher.label,
            subtitle: `${teacher.subject} 교과 · 요청 ${teacher.requestedAt}`,
            meta: '담당 반·과목 지정은 승인 후',
          }))}
        />
      </Card>
    </>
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
