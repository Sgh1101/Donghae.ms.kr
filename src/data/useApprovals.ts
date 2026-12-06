/**
 * 교사 승인·시간표 관리자 권한 (실서버)
 *
 * - 교사용 화면은 로그인한 직급에 따라 승인 목록을 서버에서 읽는다.
 * - 미연결(미리보기)이면 호출하지 않고, 화면은 기존 더미 목록을 쓴다.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  decideParentLink,
  decideStudentMembership,
  decideTeacherProfile,
  fetchApprovedClassStudents,
  fetchOpenMessageReports,
  fetchPendingParents,
  fetchPendingStudents,
  fetchPendingTeachers,
  fetchTeacherMembers,
  resolveMessageReport,
  setTimetableManager,
  type ClassStudentOption,
  type OpenMessageReport,
  type PendingParentItem,
  type PendingStudentItem,
} from './supabaseRepo';
import { describeSupabaseError } from '../lib/supabase';
import type { TeacherRosterEntry } from './teacher';
import { useAuth } from '../state/AuthProvider';

export interface PendingTeacherItem {
  profileId: string;
  name: string;
  subject: string | null;
  requestedAt: string;
}

export interface ApprovalsValue {
  enabled: boolean;
  loading: boolean;
  error: string | null;
  students: PendingStudentItem[];
  teachers: PendingTeacherItem[];
  parents: PendingParentItem[];
  classStudents: ClassStudentOption[];
  decideStudent: (membershipId: string, approve: boolean) => Promise<void>;
  decideTeacher: (profileId: string, approve: boolean) => Promise<void>;
  decideParent: (parentId: string, studentId: string | null, approve: boolean) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useApprovals(role: string | null): ApprovalsValue {
  const auth = useAuth();
  const canApproveStudents = role === 'principal' || role === 'vice_principal' || role === 'homeroom_teacher';
  const canApproveTeachers = role === 'principal' || role === 'vice_principal';
  const enabled = auth.serverMode && auth.status === 'approved' && Boolean(role) && role !== 'student';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [students, setStudents] = useState<PendingStudentItem[]>([]);
  const [teachers, setTeachers] = useState<PendingTeacherItem[]>([]);
  const [parents, setParents] = useState<PendingParentItem[]>([]);
  const [classStudents, setClassStudents] = useState<ClassStudentOption[]>([]);
  const requestId = useRef(0);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    const current = ++requestId.current;
    setLoading(true);
    try {
      const [nextStudents, nextTeachers] = await Promise.all([
        canApproveStudents ? fetchPendingStudents() : Promise.resolve([]),
        canApproveTeachers ? fetchPendingTeachers() : Promise.resolve([]),
      ]);
      let nextParents: PendingParentItem[] = [];
      let nextClassStudents: ClassStudentOption[] = [];
      let parentError: string | null = null;
      if (canApproveStudents) {
        try {
          [nextParents, nextClassStudents] = await Promise.all([
            fetchPendingParents(),
            fetchApprovedClassStudents(),
          ]);
        } catch (loadParents) {
          parentError = describeSupabaseError(loadParents);
        }
      }
      if (current !== requestId.current) return;
      setStudents(nextStudents);
      setTeachers(nextTeachers);
      setParents(nextParents);
      setClassStudents(nextClassStudents);
      setError(parentError);
    } catch (loadError) {
      if (current !== requestId.current) return;
      setError(describeSupabaseError(loadError));
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [enabled, canApproveStudents, canApproveTeachers]);

  useEffect(() => {
    void refresh();
  }, [refresh, auth.userId]);

  const decideStudent = useCallback(
    async (membershipId: string, approve: boolean) => {
      try {
        await decideStudentMembership(membershipId, approve);
        setStudents((previous) => previous.filter((item) => item.membershipId !== membershipId));
        setError(null);
      } catch (decideError) {
        setError(describeSupabaseError(decideError));
        throw new Error(describeSupabaseError(decideError));
      }
    },
    [],
  );

  const decideTeacher = useCallback(
    async (profileId: string, approve: boolean) => {
      if (!auth.userId) throw new Error('로그인 정보가 없어요.');
      try {
        await decideTeacherProfile(profileId, approve, auth.userId);
        setTeachers((previous) => previous.filter((item) => item.profileId !== profileId));
        setError(null);
      } catch (decideError) {
        setError(describeSupabaseError(decideError));
        throw new Error(describeSupabaseError(decideError));
      }
    },
    [auth.userId],
  );

  const decideParent = useCallback(
    async (parentId: string, studentId: string | null, approve: boolean) => {
      try {
        await decideParentLink({ parentId, studentId, approve });
        setParents((previous) => previous.filter((item) => item.profileId !== parentId));
        setError(null);
      } catch (decideError) {
        const own = decideError instanceof Error ? decideError.message : '';
        const message = own.includes('0015') ? own : describeSupabaseError(decideError);
        setError(message);
        throw new Error(message);
      }
    },
    [],
  );

  return {
    enabled,
    loading,
    error,
    students,
    teachers,
    parents,
    classStudents,
    decideStudent,
    decideTeacher,
    decideParent,
    refresh,
  };
}

export interface MessageReportsValue {
  enabled: boolean;
  loading: boolean;
  error: string | null;
  reports: OpenMessageReport[];
  resolve: (report: OpenMessageReport, hide: boolean) => Promise<void>;
}

export function useMessageReports(role: string | null): MessageReportsValue {
  const auth = useAuth();
  const enabled = auth.serverMode && auth.status === 'approved' && Boolean(role) && role !== 'student' && role !== 'parent';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reports, setReports] = useState<OpenMessageReport[]>([]);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      setReports(await fetchOpenMessageReports());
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

  const resolve = useCallback(
    async (report: OpenMessageReport, hide: boolean) => {
      if (!auth.userId) throw new Error('로그인 정보가 없어요.');
      try {
        await resolveMessageReport({
          reportId: report.id,
          messageId: report.messageId,
          reviewerId: auth.userId,
          hide,
        });
        setReports((previous) => previous.filter((item) => item.id !== report.id));
        setError(null);
      } catch (resolveError) {
        const text = describeSupabaseError(resolveError);
        const message = hide && report.roomId && text.includes('권한')
          ? '이 방 글은 0014를 적용한 뒤에 숨길 수 있어요. 반려는 지금 할 수 있어요.'
          : text;
        setError(message);
        throw new Error(message);
      }
    },
    [auth.userId],
  );

  return { enabled, loading, error, reports, resolve };
}

export interface TimetableManagersValue {
  enabled: boolean;
  loading: boolean;
  error: string | null;
  entries: TeacherRosterEntry[];
  canGrant: boolean;
  toggle: (profileId: string, enabled: boolean) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useTimetableManagers(role: string | null): TimetableManagersValue {
  const auth = useAuth();
  const canGrant = role === 'principal' || role === 'vice_principal';
  const enabled = auth.serverMode && auth.status === 'approved' && Boolean(role) && role !== 'student';
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<TeacherRosterEntry[]>([]);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const members = await fetchTeacherMembers();
      setEntries(
        members.map((member) => ({
          id: member.profileId,
          name: member.name,
          subject: member.subject,
          homeroomClass: member.homeroomClass ?? undefined,
          classes: member.classes.length > 0 ? member.classes : member.homeroomClass ? [member.homeroomClass] : [],
          canManageTimetable: member.canManageTimetable,
        })),
      );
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

  const toggle = useCallback(
    async (profileId: string, nextEnabled: boolean) => {
      try {
        await setTimetableManager(profileId, nextEnabled);
        setEntries((previous) =>
          previous.map((entry) =>
            entry.id === profileId ? { ...entry, canManageTimetable: nextEnabled } : entry,
          ),
        );
        setError(null);
      } catch (toggleError) {
        setError(describeSupabaseError(toggleError));
        throw new Error(describeSupabaseError(toggleError));
      }
    },
    [],
  );

  return { enabled, loading, error, entries, canGrant, toggle, refresh };
}
