/**
 * 동해온 인증 상태 (학생 · 교사 공용)
 *
 * - Supabase 세션을 복원하고, `profiles` + `memberships`를 읽어
 *   직급(role)·승인 상태(status)·담당 반(classId)·시간표 관리 권한을 노출한다.
 * - 환경변수가 없으면 `configured=false`로 두고 화면은 미리보기로 동작한다.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { Session } from '@supabase/supabase-js';

import {
  describeSupabaseError,
  isSupabaseConfigured,
  parseStudentNumber,
  requireSupabase,
  studentNumberToEmail,
  supabase,
  type StudentNumber,
} from '../lib/supabase';
import {
  completePendingRegistration,
  fetchClass,
  fetchMemberships,
  fetchProfile,
  fetchSchool,
  registerStudent,
  registerTeacher,
  registerParent,
  type AppRole,
  type ApprovalStatus,
  type ClassRow,
  type MembershipRow,
  type ProfileRow,
  type SchoolRow,
} from '../data/supabaseRepo';
import { savePendingRegistration, clearPendingRegistration } from '../data/pendingRegistration';

export const ROLE_LABEL: Record<AppRole, string> = {
  principal: '교장',
  vice_principal: '교감',
  homeroom_teacher: '담임 교사',
  subject_teacher: '교과 교사',
  student: '학생',
  parent: '학부모',
};

export const STATUS_LABEL: Record<ApprovalStatus, string> = {
  pending: '승인 대기',
  approved: '승인됨',
  rejected: '거절됨',
};

export interface SignUpStudentInput {
  name: string;
  studentNumber: StudentNumber;
  password: string;
  /** 비우면 학번 기반 내부 이메일을 쓴다 (Confirm email이 켜져 있으면 실제 이메일 필요) */
  email?: string;
}

export interface SignUpStudentResult {
  needsEmailConfirmation: boolean;
  email: string;
}

export interface SignUpParentInput {
  /** 보호자 이름 */
  name: string;
  email: string;
  password: string;
  /** 자녀 학년·반 — 승인 후 자녀 반 자료를 읽는 기준 */
  childGrade: number;
  childClassNo: number;
  /** 보호자 관계 (예: '보호자', '모', '부') */
  relationship: string;
}

interface AuthContextValue {
  configured: boolean;
  /** 세션 복원 + 프로필 조회가 끝났는지 */
  ready: boolean;
  session: Session | null;
  userId: string | null;
  profile: ProfileRow | null;
  memberships: MembershipRow[];
  classRow: ClassRow | null;
  classId: string | null;
  classLabel: string | null;
  school: SchoolRow | null;
  role: AppRole | null;
  status: ApprovalStatus | null;
  isApproved: boolean;
  canManageTimetable: boolean;
  displayName: string | null;
  error: string | null;
  /** 실제 서버 데이터를 읽어도 되는 상태 (설정됨 + 로그인 + 프로필 있음) */
  serverMode: boolean;
  signInWithStudentId: (studentId: string, password: string) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpStudent: (input: SignUpStudentInput) => Promise<SignUpStudentResult>;
  signUpTeacher: (input: {
    name: string;
    subject: string;
    email: string;
    password: string;
  }) => Promise<SignUpStudentResult>;
  signUpParent: (input: SignUpParentInput) => Promise<SignUpStudentResult>;
  signOut: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function messageOf(error: unknown): string {
  return describeSupabaseError(error);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(!isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<ProfileRow | null>(null);
  const [memberships, setMemberships] = useState<MembershipRow[]>([]);
  const [classRow, setClassRow] = useState<ClassRow | null>(null);
  const [school, setSchool] = useState<SchoolRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );

  const loadForSession = useCallback(async (nextSession: Session | null) => {
    if (!nextSession?.user) {
      if (!mounted.current) return;
      setProfile(null);
      setMemberships([]);
      setClassRow(null);
      setSchool(null);
      setError(null);
      setReady(true);
      return;
    }

    const userId = nextSession.user.id;
    try {
      let nextProfile = await fetchProfile(userId);
      if (!nextProfile) {
        // 이메일 확인 후 첫 로그인 — 기기에 저장해 둔 가입 정보로 프로필·소속을 만든다.
        nextProfile = await completePendingRegistration(userId, nextSession.user.email);
      }
      const nextMemberships = nextProfile ? await fetchMemberships(userId) : [];
      const approved = nextMemberships.find((item) => item.status === 'approved' && item.class_id);
      const nextClass = approved?.class_id ? await fetchClass(approved.class_id) : null;
      let nextSchool: SchoolRow | null = null;
      if (nextProfile?.school_id) {
        try {
          nextSchool = await fetchSchool(nextProfile.school_id);
        } catch {
          // 승인 전 학생은 schools RLS에서 막힌다 — 화면은 기본 학교 이름을 쓴다.
          nextSchool = null;
        }
      }

      if (!mounted.current) return;
      setProfile(nextProfile);
      setMemberships(nextMemberships);
      setClassRow(nextClass);
      setSchool(nextSchool);
      setError(null);
    } catch (loadError) {
      if (!mounted.current) return;
      setError(messageOf(loadError));
      setProfile(null);
      setMemberships([]);
      setClassRow(null);
      setSchool(null);
    } finally {
      if (mounted.current) setReady(true);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setReady(true);
      return undefined;
    }

    let alive = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      void loadForSession(data.session);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!alive) return;
      setSession(nextSession);
      // 콜백 안에서 다른 Supabase 호출을 바로 await 하면 교착이 생길 수 있어 다음 tick으로 미룬다.
      setTimeout(() => {
        if (alive) void loadForSession(nextSession);
      }, 0);
    });

    return () => {
      alive = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadForSession]);

  const signInWithStudentId = useCallback(async (studentId: string, password: string) => {
    const parsed = parseStudentNumber(studentId);
    if (!parsed) throw new Error('학번은 학년1+반2+번호2 (예: 20115, 2-1-15) 형식으로 입력해 주세요.');
    if (!password) throw new Error('비밀번호를 입력해 주세요.');
    const client = requireSupabase();
    const { error: signInError } = await client.auth.signInWithPassword({
      email: studentNumberToEmail(parsed),
      password,
    });
    if (signInError) throw new Error(messageOf(signInError));
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    if (!email.trim() || !password) throw new Error('이메일과 비밀번호를 모두 입력해 주세요.');
    const client = requireSupabase();
    const { error: signInError } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (signInError) throw new Error(messageOf(signInError));
  }, []);

  const signUpStudent = useCallback(async (input: SignUpStudentInput): Promise<SignUpStudentResult> => {
    const name = input.name.trim();
    if (!name) throw new Error('이름을 입력해 주세요.');
    if (input.password.length < 8) throw new Error('비밀번호는 8자 이상 입력해 주세요.');
    const client = requireSupabase();
    const email = input.email?.trim() || studentNumberToEmail(input.studentNumber);

    const { data, error: signUpError } = await client.auth.signUp({
      email,
      password: input.password,
      options: {
        data: {
          display_name: name,
          role: 'student',
          grade: input.studentNumber.grade,
          class_no: input.studentNumber.classNo,
          student_seq: input.studentNumber.studentSeq,
        },
      },
    });
    if (signUpError) throw new Error(messageOf(signUpError));

    if (!data.session || !data.user) {
      // Confirm email이 켜져 있으면 세션이 없다. 첫 로그인 때 등록할 수 있게 저장해 둔다.
      await savePendingRegistration({
        kind: 'student',
        name,
        email,
        studentNumber: input.studentNumber,
        createdAt: new Date().toISOString(),
      });
      return { needsEmailConfirmation: true, email };
    }

    await savePendingRegistration({
      kind: 'student',
      name,
      email,
      studentNumber: input.studentNumber,
      createdAt: new Date().toISOString(),
    });
    try {
      await registerStudent({ userId: data.user.id, name, email, studentNumber: input.studentNumber });
      await clearPendingRegistration();
    } catch (registrationError) {
      // Auth 계정은 만들어졌다 — 다시 로그인하면 저장된 정보로 등록을 재시도한다.
      throw new Error(
        `${messageOf(registrationError)} 가입 계정은 만들어졌으니, 로그인 화면에서 다시 로그인해 주세요.`,
      );
    }
    await loadForSession(data.session);
    return { needsEmailConfirmation: false, email };
  }, [loadForSession]);

  const signUpTeacher = useCallback(
    async (input: { name: string; subject: string; email: string; password: string }): Promise<SignUpStudentResult> => {
      const name = input.name.trim();
      const subject = input.subject.trim();
      const email = input.email.trim();
      if (!name) throw new Error('이름을 입력해 주세요.');
      if (!subject) throw new Error('담당 과목을 입력해 주세요.');
      if (!email) throw new Error('선생님 계정은 이메일이 필요해요. (재직 확인·비밀번호 재설정)');
      if (input.password.length < 8) throw new Error('비밀번호는 8자 이상 입력해 주세요.');
      const client = requireSupabase();

      const { data, error: signUpError } = await client.auth.signUp({
        email,
        password: input.password,
        options: { data: { display_name: name, role: 'subject_teacher', subject } },
      });
      if (signUpError) throw new Error(messageOf(signUpError));

      if (!data.session || !data.user) {
        await savePendingRegistration({
          kind: 'teacher',
          name,
          email,
          subject,
          createdAt: new Date().toISOString(),
        });
        return { needsEmailConfirmation: true, email };
      }

      await savePendingRegistration({ kind: 'teacher', name, email, subject, createdAt: new Date().toISOString() });
      try {
        await registerTeacher({ userId: data.user.id, name, subject, email });
        await clearPendingRegistration();
      } catch (registrationError) {
        throw new Error(
          `${messageOf(registrationError)} 가입 계정은 만들어졌으니, 로그인 화면에서 다시 로그인해 주세요.`,
        );
      }
      await loadForSession(data.session);
      return { needsEmailConfirmation: false, email };
    },
    [loadForSession],
  );

  const signUpParent = useCallback(
    async (input: SignUpParentInput): Promise<SignUpStudentResult> => {
      const name = input.name.trim();
      const email = input.email.trim();
      const relationship = input.relationship.trim() || '보호자';
      if (!name) throw new Error('보호자 이름을 입력해 주세요.');
      if (!email) throw new Error('학부모 계정은 이메일이 필요해요. (승인 안내·비밀번호 재설정)');
      if (input.password.length < 8) throw new Error('비밀번호는 8자 이상 입력해 주세요.');
      if (!Number.isInteger(input.childGrade) || input.childGrade < 1 || input.childGrade > 3) {
        throw new Error('자녀 학년은 1~3 중 하나로 입력해 주세요.');
      }
      if (!Number.isInteger(input.childClassNo) || input.childClassNo < 1 || input.childClassNo > 30) {
        throw new Error('자녀 반은 1~30 숫자로 입력해 주세요.');
      }
      const client = requireSupabase();

      const { data, error: signUpError } = await client.auth.signUp({
        email,
        password: input.password,
        options: {
          data: {
            display_name: name,
            role: 'parent',
            child_grade: input.childGrade,
            child_class_no: input.childClassNo,
            relationship,
          },
        },
      });
      if (signUpError) throw new Error(messageOf(signUpError));

      await savePendingRegistration({
        kind: 'parent',
        name,
        email,
        childGrade: input.childGrade,
        childClassNo: input.childClassNo,
        relationship,
        createdAt: new Date().toISOString(),
      });

      if (!data.session || !data.user) {
        return { needsEmailConfirmation: true, email };
      }

      try {
        await registerParent({
          userId: data.user.id,
          name,
          email,
          childGrade: input.childGrade,
          childClassNo: input.childClassNo,
          relationship,
        });
        await clearPendingRegistration();
      } catch (registrationError) {
        throw new Error(
          `${messageOf(registrationError)} 학부모 계정 연결(0007 마이그레이션)이 아직 서버에 적용되지 않았어요. 가입 계정은 만들어졌으니, 적용 뒤 다시 로그인하면 이어서 연결됩니다.`,
        );
      }
      await loadForSession(data.session);
      return { needsEmailConfirmation: false, email };
    },
    [loadForSession],
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) throw new Error(messageOf(signOutError));
    setProfile(null);
    setMemberships([]);
    setClassRow(null);
    setSchool(null);
  }, []);

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    if (!session?.user.email) throw new Error('로그인 정보가 없어 비밀번호를 바꿀 수 없어요.');
    if (newPassword.length < 8) throw new Error('새 비밀번호는 8자 이상 입력해 주세요.');
    const client = requireSupabase();
    // 현재 비밀번호 확인 (틀리면 여기서 실패)
    const { error: verifyError } = await client.auth.signInWithPassword({
      email: session.user.email,
      password: currentPassword,
    });
    if (verifyError) throw new Error('현재 비밀번호가 맞지 않아요.');
    const { error: updateError } = await client.auth.updateUser({ password: newPassword });
    if (updateError) throw new Error(messageOf(updateError));
  }, [session]);

  const refresh = useCallback(async () => {
    const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
    await loadForSession(data.session);
  }, [loadForSession]);

  const approvedMembership = memberships.find((item) => item.status === 'approved' && item.class_id) ?? null;
  const classId = approvedMembership?.class_id ?? null;
  const classLabel = classRow?.label ?? (classRow ? `${classRow.grade}학년 ${classRow.class_no}반` : null);

  const value = useMemo<AuthContextValue>(
    () => ({
      configured: isSupabaseConfigured,
      ready,
      session,
      userId: session?.user.id ?? null,
      profile,
      memberships,
      classRow,
      classId,
      classLabel,
      school,
      role: profile?.role ?? null,
      status: profile?.status ?? null,
      isApproved: profile?.status === 'approved',
      canManageTimetable: Boolean(profile?.can_manage_timetable),
      displayName: profile?.display_name ?? null,
      error,
      serverMode: isSupabaseConfigured && Boolean(session) && Boolean(profile),
      signInWithStudentId,
      signInWithEmail,
      signUpStudent,
      signUpTeacher,
      signUpParent,
      signOut,
      changePassword,
      refresh,
    }),
    [
      ready,
      session,
      profile,
      memberships,
      classRow,
      classId,
      classLabel,
      school,
      error,
      signInWithStudentId,
      signInWithEmail,
      signUpStudent,
      signUpTeacher,
      signUpParent,
      signOut,
      changePassword,
      refresh,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth()는 AuthProvider 안에서만 사용할 수 있습니다.');
  return value;
}
