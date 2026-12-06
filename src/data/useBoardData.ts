/**
 * TV 보드 데이터 훅 — 미리보기/실서버 분기
 *
 * - 로그인한 교사 세션 + 승인된 프로필이면 서버(반·교사·오늘 변경)를 읽는다.
 * - 아니면 기존 미리보기 보드를 그대로 보여 주고, 화면 아래에 그 사실을 적는다.
 * - `timetable_overrides` Realtime 구독으로 교사가 변경을 등록하면 다음 갱신 주기를
 *   기다리지 않고 바로 다시 읽는다 (150ms 묶음).
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { boardReference, buildBoardDay, buildLiveBoardDay, type BoardDay } from './boards';
import { loadBoardLive, type BoardLiveSnapshot } from './boardLive';
import { subscribeToTimetableOverrides } from './supabaseRepo';
import { describeSupabaseError } from '../lib/supabase';
import { useAuth } from '../state/AuthProvider';
import { toISODate } from '../utils/timetable';

export interface BoardDataValue {
  day: BoardDay;
  /** true면 서버 값, false면 미리보기 */
  live: boolean;
  loading: boolean;
  error: string | null;
  /** 화면 아래 출처 문구 */
  note: string;
}

const PREVIEW_NOTE = '미리보기 데이터 · 교사로 로그인하면 오늘 변경이 실시간으로 반영돼요';

export function useBoardData(now: Date): BoardDataValue {
  const auth = useAuth();
  const live = auth.serverMode && auth.isApproved && auth.role !== 'student';

  const reference = useMemo(() => boardReference(now), [now]);
  const dateKey = toISODate(reference.date);

  const [snapshot, setSnapshot] = useState<BoardLiveSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    if (!live) {
      setSnapshot(null);
      setError(null);
      return;
    }
    const current = ++requestId.current;
    setLoading(true);
    try {
      const next = await loadBoardLive(reference.date);
      if (current !== requestId.current) return;
      setSnapshot(next);
      setError(null);
    } catch (loadError) {
      if (current !== requestId.current) return;
      setError(describeSupabaseError(loadError));
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [live, reference.date]);

  useEffect(() => {
    void load();
  }, [load, auth.userId]);

  useEffect(() => {
    if (!live) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const off = subscribeToTimetableOverrides(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void load(), 150);
    });
    return () => {
      if (timer) clearTimeout(timer);
      off();
    };
  }, [live, load]);

  const day = useMemo<BoardDay>(() => {
    if (!snapshot) return buildBoardDay(now);
    return buildLiveBoardDay(
      {
        classes: snapshot.roster.classes,
        teachers: snapshot.roster.teachers,
        overrides: snapshot.overrides,
        plans: snapshot.plans,
        academicYear: snapshot.roster.academicYear,
        semester: snapshot.roster.semester,
      },
      now,
    );
  }, [snapshot, now]);

  return {
    day,
    live: live && Boolean(snapshot),
    loading,
    error,
    note: snapshot?.note ?? PREVIEW_NOTE,
  };
}
