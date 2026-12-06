import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import Card from './Card';
import { ApprovalGroup, TimetableManagerList } from './TeacherKit';
import { pendingStudents, pendingTeachers, type TeacherCapabilities, type TeacherRole } from '../data/teacher';
import { useApprovals, useMessageReports, useTimetableManagers } from '../data/useApprovals';
import type { OpenMessageReport, PendingParentItem } from '../data/supabaseRepo';
import { spacing, typography, useColors, type Palette } from '../theme';

/**
 * 승인 관리 패널 (학생 가입 · 학부모 연결 · 교사 계정 · 신고 · 시간표 관리자)
 *
 * 로그인한 교사면 Supabase에서 실제 대기 목록을 읽고, 버튼이 바로 서버를 바꾼다.
 * 미리보기(환경변수 없음)면 기존 더미 목록과 "미리보기" 안내를 그대로 보여 준다.
 */
export default function LiveApprovalPanels({
  caps,
  role,
  wide = false,
}: {
  caps: TeacherCapabilities;
  role: TeacherRole;
  wide?: boolean;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const approvals = useApprovals(role);
  const reports = useMessageReports(role);
  const managers = useTimetableManagers(role);
  const live = approvals.enabled;

  const studentItems = live
    ? approvals.students.map((student) => ({
        id: student.membershipId,
        title: `${student.classLabel} ${student.studentSeq ?? '-'}번 · ${student.name}`,
        subtitle: `가입 요청 ${new Date(student.requestedAt).toLocaleDateString('ko-KR')}`,
        meta: '학번·이름 확인 후 승인',
      }))
    : pendingStudents.map((student) => ({
        id: student.id,
        title: `${student.classLabel} ${student.studentNumber}번 · ${student.name}`,
        subtitle: `가입 요청 ${student.requestedAt}`,
        meta: '학번·이름 확인 후 승인',
      }));

  const teacherItems = live
    ? approvals.teachers.map((teacher) => ({
        id: teacher.profileId,
        title: `${teacher.name} 선생님`,
        subtitle: `${teacher.subject ?? '교과'} · 요청 ${new Date(teacher.requestedAt).toLocaleDateString('ko-KR')}`,
        meta: '담당 반·과목 지정은 승인 후',
      }))
    : pendingTeachers.map((teacher) => ({
        id: teacher.id,
        title: teacher.label,
        subtitle: `${teacher.subject} 교과 · 요청 ${teacher.requestedAt}`,
        meta: '담당 반·과목 지정은 승인 후',
      }));

  return (
    <View style={s.wrap}>
      <Card>
        <TimetableManagerList
          canGrant={caps.approveTeachers}
          entries={managers.enabled ? managers.entries : undefined}
          onToggle={managers.enabled && managers.canGrant ? managers.toggle : undefined}
        />
      </Card>

      <View style={[s.grid, wide && s.gridWide]}>
        <View style={s.column}>
          <Card>
            <ApprovalGroup
              title="학생 가입 승인"
              caption="담임·교장·교감이 담당 반 학생 가입을 승인해요. 승인 전에는 반 데이터가 보이지 않아요."
              locked={!caps.approveStudents}
              lockedNote="교과 선생님은 학생 승인 권한이 없어요. 담임 선생님이 승인해요."
              items={studentItems}
              onDecide={live ? approvals.decideStudent : undefined}
              emptyText={live ? (approvals.loading ? '승인 대기 목록을 불러오는 중…' : '대기 중인 학생이 없어요.') : undefined}
            />
          </Card>
        </View>
        <View style={s.column}>
          <Card>
            <ApprovalGroup
              title="교사 계정 승인"
              caption="교장·교감만 교사 계정을 승인할 수 있어요."
              locked={!caps.approveTeachers}
              lockedNote="교장·교감만 교사 계정을 승인할 수 있어요."
              items={teacherItems}
              onDecide={live && caps.approveTeachers ? approvals.decideTeacher : undefined}
              emptyText={live ? (approvals.loading ? '교사 승인 목록을 불러오는 중…' : '대기 중인 교사가 없어요.') : undefined}
            />
          </Card>
        </View>
      </View>

      <Card>
        <ParentLinkCard
          locked={!caps.approveStudents}
          live={live}
          loading={approvals.loading}
          parents={approvals.parents}
          classStudents={approvals.classStudents}
          onDecide={live ? approvals.decideParent : undefined}
        />
      </Card>

      {caps.manageChat ? (
        <Card>
          <ReportInbox
            live={reports.enabled}
            loading={reports.loading}
            reports={reports.reports}
            onResolve={reports.enabled ? reports.resolve : undefined}
          />
        </Card>
      ) : null}

      {approvals.error ? <Text style={s.error}>{approvals.error}</Text> : null}
      {reports.error ? <Text style={s.error}>{reports.error}</Text> : null}
      {managers.error ? <Text style={s.error}>{managers.error}</Text> : null}
    </View>
  );
}

function ParentLinkCard({
  locked,
  live,
  loading,
  parents,
  classStudents,
  onDecide,
}: {
  locked: boolean;
  live: boolean;
  loading: boolean;
  parents: PendingParentItem[];
  classStudents: { profileId: string; name: string; classId: string; studentSeq: number | null }[];
  onDecide?: (parentId: string, studentId: string | null, approve: boolean) => Promise<void>;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');

  const decide = async (parent: PendingParentItem, approve: boolean) => {
    if (!onDecide) {
      setMessage('미리보기 · 학부모 연결과 승인은 서버에 연결한 뒤 동작해요.');
      return;
    }
    const studentId = picked[parent.profileId] ?? null;
    if (approve && !studentId) {
      setMessage('승인하려면 그 반의 자녀를 먼저 골라 주세요. 거절은 자녀 없이 할 수 있어요.');
      return;
    }
    try {
      await onDecide(parent.profileId, approve ? studentId : null, approve);
      setMessage(approve ? '학부모를 승인하고 자녀와 연결했어요.' : '학부모 가입을 거절했어요.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '학부모 승인에 실패했어요.');
    }
  };

  return (
    <View style={s.block}>
      <Text style={s.title}>학부모 가입 · 자녀 연결</Text>
      <Text style={s.caption}>
        신청한 반의 담임이나 교장·교감이 승인해요. 승인할 때는 그 반의 승인된 학생 한 명을 자녀로 연결해요.
      </Text>
      {locked ? (
        <Text style={s.caption}>교과 선생님은 학부모를 승인할 수 없어요. 담임 선생님이 연결해요.</Text>
      ) : !live ? (
        <Text style={s.caption}>서버에 연결되면 대기 중인 학부모와 그 반 학생이 여기 나와요.</Text>
      ) : loading && parents.length === 0 ? (
        <Text style={s.caption}>학부모 승인 목록을 불러오는 중…</Text>
      ) : parents.length === 0 ? (
        <Text style={s.caption}>대기 중인 학부모가 없어요.</Text>
      ) : (
        parents.map((parent) => {
          const options = classStudents.filter((student) => student.classId === parent.requestedClassId);
          const selected = picked[parent.profileId];
          return (
            <View key={parent.profileId} style={s.parentBlock}>
              <Text style={s.rowTitle}>{parent.name}</Text>
              <Text style={s.caption}>
                {parent.classLabel} · 요청 {new Date(parent.requestedAt).toLocaleDateString('ko-KR')}
              </Text>
              {parent.requestedClassId && options.length > 0 ? (
                <View style={s.chips}>
                  {options.map((student) => {
                    const active = selected === student.profileId;
                    return (
                      <Pressable
                        key={student.profileId}
                        onPress={() => setPicked((prev) => ({ ...prev, [parent.profileId]: student.profileId }))}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`${student.name} 자녀로 선택`}
                        style={({ pressed }) => [s.chip, active && s.chipOn, pressed && s.pressed]}
                      >
                        <Text style={[s.chipText, active && s.chipTextOn]}>
                          {student.studentSeq ?? '-'}번 {student.name}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ) : (
                <Text style={s.caption}>이 반에 연결할 승인 학생이 없어요. 거절은 할 수 있어요.</Text>
              )}
              <View style={s.actions}>
                <Pressable
                  onPress={() => void decide(parent, true)}
                  accessibilityRole="button"
                  accessibilityLabel={`${parent.name} 승인`}
                  style={({ pressed }) => [s.mini, pressed && s.pressed]}
                >
                  <Text style={s.miniText}>자녀 연결 승인</Text>
                </Pressable>
                <Pressable
                  onPress={() => void decide(parent, false)}
                  accessibilityRole="button"
                  accessibilityLabel={`${parent.name} 거절`}
                  style={({ pressed }) => [s.miniGhost, pressed && s.pressed]}
                >
                  <Text style={s.miniGhostText}>거절</Text>
                </Pressable>
              </View>
            </View>
          );
        })
      )}
      {message ? <Text style={s.message}>{message}</Text> : null}
    </View>
  );
}

function ReportInbox({
  live,
  loading,
  reports,
  onResolve,
}: {
  live: boolean;
  loading: boolean;
  reports: OpenMessageReport[];
  onResolve?: (report: OpenMessageReport, hide: boolean) => Promise<void>;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const [message, setMessage] = useState('');

  const resolve = async (report: OpenMessageReport, hide: boolean) => {
    if (!onResolve) return;
    try {
      await onResolve(report, hide);
      setMessage(hide ? '글을 숨기고 신고를 처리했어요.' : '신고를 반려했어요. 글은 그대로예요.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : '신고를 처리하지 못했어요.');
    }
  };

  return (
    <View style={s.block}>
      <Text style={s.title}>신고 받은 글</Text>
      <Text style={s.caption}>
        열린 신고만 보여요. 숨기기는 그 글의 담당 선생님만 되고, 방 글은 0014 적용 후에 숨길 수 있어요. 반려는 글을 지우지 않아요.
      </Text>
      {!live ? (
        <Text style={s.caption}>서버에 연결되면 내가 처리할 수 있는 신고가 여기 나와요.</Text>
      ) : loading && reports.length === 0 ? (
        <Text style={s.caption}>신고 목록을 불러오는 중…</Text>
      ) : reports.length === 0 ? (
        <Text style={s.caption}>처리 대기 중인 신고가 없어요.</Text>
      ) : (
        reports.map((report) => (
          <View key={report.id} style={s.parentBlock}>
            <Text style={s.rowTitle}>{report.reason}</Text>
            <Text style={s.caption} numberOfLines={3}>
              {report.body ?? '본문을 불러오지 못했어요.'}
              {report.detail ? ` · ${report.detail}` : ''}
            </Text>
            <Text style={s.caption}>{new Date(report.createdAt).toLocaleString('ko-KR')}</Text>
            <View style={s.actions}>
              <Pressable
                onPress={() => void resolve(report, true)}
                accessibilityRole="button"
                accessibilityLabel="글 숨기고 신고 처리"
                style={({ pressed }) => [s.mini, pressed && s.pressed]}
              >
                <Text style={s.miniText}>숨기기</Text>
              </Pressable>
              <Pressable
                onPress={() => void resolve(report, false)}
                accessibilityRole="button"
                accessibilityLabel="신고 반려"
                style={({ pressed }) => [s.miniGhost, pressed && s.pressed]}
              >
                <Text style={s.miniGhostText}>반려</Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
      {message ? <Text style={s.message}>{message}</Text> : null}
    </View>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    wrap: { gap: spacing.md },
    grid: { gap: spacing.md },
    gridWide: { flexDirection: 'row', alignItems: 'flex-start' },
    column: { flex: 1, minWidth: 0 },
    error: { ...typography.caption, color: c.red, lineHeight: 18 },
    block: { gap: spacing.sm },
    title: { ...typography.headline, color: c.text },
    caption: { ...typography.caption, color: c.secondaryText, lineHeight: 18 },
    parentBlock: { gap: spacing.xs, paddingTop: spacing.sm },
    rowTitle: { ...typography.subhead, color: c.text, fontWeight: '600' },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    chip: {
      minHeight: 34,
      paddingHorizontal: spacing.s12,
      borderRadius: 999,
      backgroundColor: c.inputFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipOn: { backgroundColor: c.blueSoft },
    chipText: { ...typography.footnote, color: c.secondaryText },
    chipTextOn: { color: c.blueOnSoft, fontWeight: '600' },
    actions: { flexDirection: 'row', gap: spacing.xs },
    mini: {
      minHeight: 36,
      paddingHorizontal: spacing.s12,
      borderRadius: 10,
      backgroundColor: c.blueSolid,
      alignItems: 'center',
      justifyContent: 'center',
    },
    miniText: { ...typography.footnote, color: c.white, fontWeight: '600' },
    miniGhost: {
      minHeight: 36,
      paddingHorizontal: spacing.s12,
      borderRadius: 10,
      backgroundColor: c.inputFill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    miniGhostText: { ...typography.footnote, color: c.secondaryText, fontWeight: '600' },
    pressed: { opacity: 0.7 },
    message: { ...typography.footnote, color: c.orangeOnSoft, lineHeight: 19 },
  });
}
