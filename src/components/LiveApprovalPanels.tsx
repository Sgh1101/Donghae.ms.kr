import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Card from './Card';
import { ApprovalGroup, TimetableManagerList } from './TeacherKit';
import { pendingStudents, pendingTeachers, type TeacherCapabilities, type TeacherRole } from '../data/teacher';
import { useApprovals, useTimetableManagers } from '../data/useApprovals';
import { spacing, typography, useColors, type Palette } from '../theme';

/**
 * 승인 관리 패널 (학생 가입 · 교사 계정 · 시간표 관리자 권한)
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

      {approvals.error ? <Text style={s.error}>{approvals.error}</Text> : null}
      {managers.error ? <Text style={s.error}>{managers.error}</Text> : null}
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
  });
}
