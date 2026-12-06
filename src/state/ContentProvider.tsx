/**
 * 학교·반 콘텐츠 상태 (공지 · 교장 말씀 · 수행평가 · 시험범위 · 학사일정)
 *
 * - Supabase가 설정되고 로그인했으면 **서버 값만** 쓴다. (샘플과 섞지 않는다)
 *   비어 있으면 화면이 빈 상태를 안내한다.
 * - 설정이 없거나 로그인 전이면 기존 샘플 데이터를 그대로 보여 준다. (미리보기)
 * - 공지·수행평가는 Realtime 구독으로 새 글이 바로 반영된다.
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

import {
  academicEvents as sampleEvents,
  assignments as sampleAssignments,
  examScopes as sampleExamScopes,
  newsletters as sampleNewsletters,
  principalMessage as samplePrincipalMessage,
  schoolNotices as sampleNotices,
} from '../data/sample';
import {
  fetchAssessments,
  fetchExamScopes,
  fetchNewsletters,
  fetchNotices,
  fetchPrincipalMessage,
  fetchSchoolEvents,
  subscribeToAssessments,
  subscribeToNotices,
} from '../data/supabaseRepo';
import { describeSupabaseError } from '../lib/supabase';
import type {
  AcademicEvent,
  Assignment,
  ExamScope,
  Newsletter,
  PrincipalMessage,
  SchoolNotice,
} from '../types';
import { useAuth } from './AuthProvider';

interface ContentContextValue {
  /** 'server'면 아래 값은 서버 값(비어 있을 수 있음), 'preview'면 샘플 */
  source: 'server' | 'preview';
  loading: boolean;
  error: string | null;
  notices: SchoolNotice[];
  principalMessage: PrincipalMessage | null;
  assignments: Assignment[];
  examScopes: ExamScope[];
  events: AcademicEvent[];
  /** 가정통신문 — 서버 모드에서는 교사가 등록한 글만, 미리보기에서는 빈 목록 */
  newsletters: Newsletter[];
  /** 서버 모드에서 과목·공지를 등록한 뒤 호출 */
  refresh: () => Promise<void>;
}

const ContentContext = createContext<ContentContextValue | null>(null);

export function ContentProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const serverMode = auth.serverMode;
  const classId = auth.classId;

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notices, setNotices] = useState<SchoolNotice[]>([]);
  const [principal, setPrincipal] = useState<PrincipalMessage | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [examScopes, setExamScopes] = useState<ExamScope[]>([]);
  const [events, setEvents] = useState<AcademicEvent[]>([]);
  const [newsletters, setNewsletters] = useState<Newsletter[]>([]);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    if (!serverMode) return;
    const current = ++requestId.current;
    setLoading(true);
    try {
      const [nextNotices, nextPrincipal, nextEvents, nextNewsletters] = await Promise.all([
        fetchNotices(),
        fetchPrincipalMessage(),
        fetchSchoolEvents().catch(() => [] as AcademicEvent[]),
        fetchNewsletters().catch(() => [] as Newsletter[]),
      ]);
      const [nextAssignments, nextScopes] = classId
        ? await Promise.all([fetchAssessments(classId), fetchExamScopes(classId)])
        : [[], []];
      if (current !== requestId.current) return;
      setNotices(nextNotices);
      setPrincipal(nextPrincipal);
      setEvents(nextEvents);
      setNewsletters(nextNewsletters);
      setAssignments(nextAssignments);
      setExamScopes(nextScopes);
      setError(null);
    } catch (loadError) {
      if (current !== requestId.current) return;
      setError(describeSupabaseError(loadError));
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [serverMode, classId]);

  useEffect(() => {
    setNotices([]);
    setPrincipal(null);
    setAssignments([]);
    setExamScopes([]);
    setEvents([]);
    setNewsletters([]);
    if (serverMode) void load();
  }, [serverMode, classId, auth.userId, load]);

  // Realtime — 공지·수행평가가 바뀌면 다시 읽는다 (연속 이벤트는 150ms 묶음)
  useEffect(() => {
    if (!serverMode) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void load(), 150);
    };
    const offNotices = subscribeToNotices(schedule);
    const offAssessments = subscribeToAssessments(schedule);
    return () => {
      if (timer) clearTimeout(timer);
      offNotices();
      offAssessments();
    };
  }, [serverMode, load]);

  const value = useMemo<ContentContextValue>(() => {
    if (!serverMode) {
      return {
        source: 'preview',
        loading: false,
        error: null,
        notices: sampleNotices,
        principalMessage: samplePrincipalMessage,
        assignments: sampleAssignments,
        examScopes: sampleExamScopes,
        events: sampleEvents,
        newsletters: sampleNewsletters,
        refresh: async () => undefined,
      };
    }
    return {
      source: 'server',
      loading,
      error,
      notices,
      principalMessage: principal,
      assignments,
      examScopes,
      events: events,
      newsletters,
      refresh: load,
    };
  }, [serverMode, loading, error, notices, principal, assignments, examScopes, events, newsletters, load]);

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

export function useContent(): ContentContextValue {
  const value = useContext(ContentContext);
  if (!value) throw new Error('useContent()는 ContentProvider 안에서만 사용할 수 있습니다.');
  return value;
}
