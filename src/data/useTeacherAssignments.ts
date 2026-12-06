/**
 * 담당 반 배정 (memberships) — 교장·교감이 교사의 학년·반·담임/교과 역할을 관리
 *
 * - 승인된 교사에게 `memberships` 행(반 + 역할)을 추가·수정·해제한다.
 * - 담임은 한 반에 한 명: 이미 담임이 있으면 먼저 해제하도록 안내한다 (조용히 바꾸지 않는다).
 * - 담임 배정/해제는 `classes.homeroom_teacher_id`와 프로필 직급까지 함께 맞춘다.
 * - 미리보기(미연결·로그인 전)에는 호출하지 않고 화면이 더미 명단을 보여 준다.
 */

import { useCallback, useEffect, useState } from 'react';

import {
  assignTeacherToClass,
  classLabel as toClassLabel,
  fetchTeacherAssignments,
  fetchTeacherMembers,
  fetchVisibleClasses,
  removeTeacherAssignment,
  updateTeacherAssignmentRole,
  type ClassRow,
  type TeacherClassAssignment,
  type TeacherMember,
} from './supabaseRepo';
import { teacherRoster } from './teacher';
import { describeSupabaseError } from '../lib/supabase';
import { useAuth } from '../state/AuthProvider';

export type AssignableRole = 'homeroom_teacher' | 'subject_teacher';

export interface TeacherAssignmentsValue {
  enabled: boolean;
  /** 교장·교감만 배정/해제할 수 있다 */
  canAssign: boolean;
  loading: boolean;
  error: string | null;
  teachers: TeacherMember[];
  classes: ClassRow[];
  assignments: TeacherClassAssignment[];
  assign: (profileId: string, classId: string, role: AssignableRole) => Promise<void>;
  changeRole: (assignment: TeacherClassAssignment, role: AssignableRole) => Promise<void>;
  remove: (assignment: TeacherClassAssignment) => Promise<void>;
  refresh: () => Promise<void>;
}

export const ROLE_LABEL: Record<AssignableRole, string> = {
  homeroom_teacher: '담임',
  subject_teacher: '교과',
};

export function useTeacherAssignments(role: string | null): TeacherAssignmentsValue {
  const auth = useAuth();
  const canAssign = role === 'principal' || role === 'vice_principal';
  const enabled = auth.serverMode && auth.status === 'approved' && Boolean(role) && role !== 'student';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [teachers, setTeachers] = useState<TeacherMember[]>([]);
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [assignments, setAssignments] = useState<TeacherClassAssignment[]>([]);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const [nextTeachers, nextClasses, nextAssignments] = await Promise.all([
        fetchTeacherMembers(),
        fetchVisibleClasses(),
        fetchTeacherAssignments(),
      ]);
      setTeachers(nextTeachers);
      setClasses(nextClasses);
      setAssignments(nextAssignments);
      setError(null);
    } catch (loadError) {
      setError(describeSupabaseError(loadError));
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void refresh();
  }, [refresh, auth.userId]);

  const assign = useCallback(
    async (profileId: string, classId: string, nextRole: AssignableRole) => {
      if (!canAssign) throw new Error('담당 반 배정은 교장·교감만 할 수 있어요.');
      const existing = assignments.find(
        (item) => item.classId === classId && item.status === 'approved' && item.profileId === profileId,
      );
      if (existing) {
        throw new Error('이 선생님은 이미 이 반에 배정돼 있어요. 아래 목록에서 역할을 바꿔 주세요.');
      }
      if (nextRole === 'homeroom_teacher') assertNoHomeroomConflict(assignments, classId);
      try {
        await assignTeacherToClass({ profileId, classId, role: nextRole });
        await refresh();
        setError(null);
      } catch (assignError) {
        setError(describeSupabaseError(assignError));
        throw new Error(describeSupabaseError(assignError));
      }
    },
    [assignments, canAssign, refresh],
  );

  const changeRole = useCallback(
    async (assignment: TeacherClassAssignment, nextRole: AssignableRole) => {
      if (!canAssign) throw new Error('담당 반 배정은 교장·교감만 할 수 있어요.');
      if (!assignment.classId) throw new Error('반이 지정되지 않은 소속은 역할을 바꿀 수 없어요.');
      if (nextRole === 'homeroom_teacher' && assignment.role !== 'homeroom_teacher') {
        assertNoHomeroomConflict(assignments, assignment.classId);
      }
      try {
        await updateTeacherAssignmentRole({
          membershipId: assignment.membershipId,
          profileId: assignment.profileId,
          classId: assignment.classId,
          role: nextRole,
        });
        await refresh();
        setError(null);
      } catch (updateError) {
        setError(describeSupabaseError(updateError));
        throw new Error(describeSupabaseError(updateError));
      }
    },
    [assignments, canAssign, refresh],
  );

  const remove = useCallback(
    async (assignment: TeacherClassAssignment) => {
      if (!canAssign) throw new Error('담당 반 배정은 교장·교감만 할 수 있어요.');
      try {
        await removeTeacherAssignment({
          membershipId: assignment.membershipId,
          profileId: assignment.profileId,
          classId: assignment.classId,
          role: assignment.role,
        });
        await refresh();
        setError(null);
      } catch (removeError) {
        setError(describeSupabaseError(removeError));
        throw new Error(describeSupabaseError(removeError));
      }
    },
    [canAssign, refresh],
  );

  return { enabled, canAssign, loading, error, teachers, classes, assignments, assign, changeRole, remove, refresh };
}

function assertNoHomeroomConflict(assignments: TeacherClassAssignment[], classId: string) {
  const homeroom = assignments.find(
    (item) => item.classId === classId && item.role === 'homeroom_teacher' && item.status === 'approved',
  );
  if (homeroom) {
    throw new Error(
      `${homeroom.classLabel} 담임은 이미 ${homeroom.name} 선생님이에요. 먼저 그 배정을 해제한 뒤 담임을 지정해 주세요.`,
    );
  }
}

/** 미리보기용 — 서버가 없을 때 보여 줄 샘플 배정 목록 */
export function previewAssignments(): TeacherClassAssignment[] {
  return teacherRoster.flatMap((entry) =>
    entry.classes.map((label, index) => ({
      membershipId: `${entry.id}-${index}`,
      profileId: entry.id,
      name: entry.name,
      classId: null,
      classLabel: label,
      role: (entry.homeroomClass === label ? 'homeroom_teacher' : 'subject_teacher') as
        | 'homeroom_teacher'
        | 'subject_teacher',
      status: 'approved' as const,
      createdAt: new Date().toISOString(),
    })),
  );
}

export function classLabelOf(row: ClassRow): string {
  return toClassLabel(row);
}
