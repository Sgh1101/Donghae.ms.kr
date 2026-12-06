import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { createNeisAdapter } from '../data/neisAdapter';
import { gradeFromClassLabel } from '../data/bellSchedule';
import { sampleDayPeriodOverrides, sampleTimetable, sampleTimetableOverrides } from '../data/sample';
import {
  deleteTimetableOverride,
  fetchTimetableOverrides,
  insertTimetableOverride,
  subscribeToTimetableOverrides,
} from '../data/supabaseRepo';
import { describeSupabaseError } from '../lib/supabase';
import type {
  ClassTimetable,
  DayPeriodOverride,
  TimetableChangeKind,
  TimetableOverride,
  Weekday,
} from '../types';
import { addDays, schoolWeekStart, toISODate } from '../utils/timetable';
import { useAuth } from './AuthProvider';

/**
 * 시간표 상태 저장소
 *
 * - NEIS 인증키가 있으면 이번 주 정규 시간표를 받아 온다. (없으면 샘플)
 * - Supabase에 로그인해 있으면 관리자 변경(`timetable_overrides`)을 서버에서 읽고,
 *   `addOverride`/`removeOverride`가 서버에 저장된다. Realtime으로 다른 기기 변경도 즉시 반영.
 * - 로그인 전·미설정이면 기존처럼 샘플 4건 + 메모리 상태로 동작한다.
 */

export interface TimetableOverrideInput {
  date: string;
  day: Weekday;
  period: number;
  kind: TimetableChangeKind;
  /** 결강이면 넣지 않는다 */
  subject?: string;
  teacher?: string;
  room?: string;
  reason?: string;
  /** 단축수업일 때만 ('HH:MM') */
  start?: string;
  end?: string;
}

interface TimetableContextValue {
  timetable: ClassTimetable;
  overrides: TimetableOverride[];
  /** 날짜별 교시 수(학사일정·교사 입력). 지금은 샘플 — Phase 3에서 서버 `day_period_overrides` */
  dayOverrides: DayPeriodOverride[];
  /** 내 학년 — 학년별로 교시 수가 다른 날에 적용 */
  grade: number;
  /** 서버 저장이 켜져 있는지 (로그인 + 반 소속) */
  serverBacked: boolean;
  /** 서버 저장·조회 오류 안내 */
  syncError: string | null;
  /** 변경 1건 등록. 변경 전 과목은 정규 시간표에서 자동으로 채운다. */
  addOverride: (input: TimetableOverrideInput) => TimetableOverride;
  removeOverride: (id: string) => void;
  /** 이번 주 샘플 변경으로 되돌린다 (서버 모드에서는 서버 값 다시 읽기) */
  resetOverrides: () => void;
}

const TimetableContext = createContext<TimetableContextValue | null>(null);

export function TimetableProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const [timetable, setTimetable] = useState<ClassTimetable>(() => sampleTimetable);
  const [overrides, setOverrides] = useState<TimetableOverride[]>(() => sampleTimetableOverrides);
  const [dayOverrides] = useState<DayPeriodOverride[]>(() => sampleDayPeriodOverrides);
  const [syncError, setSyncError] = useState<string | null>(null);
  const sequence = useRef(0);

  const serverBacked = auth.serverMode && Boolean(auth.classId);
  const classId = auth.classId;
  const userId = auth.userId;

  /**
   * NEIS 인증키가 있으면 이번 주 정규 시간표를 받아 온다.
   * 없거나 실패하면 샘플 시간표를 그대로 쓴다 (어댑터가 fallback을 돌려준다).
   */
  useEffect(() => {
    const adapter = createNeisAdapter();
    if (!adapter.configured) return undefined;

    let cancelled = false;
    const monday = schoolWeekStart(new Date());
    adapter
      .classTimetable({
        grade: 2,
        classNm: '1',
        classLabel: sampleTimetable.classLabel,
        semesterLabel: sampleTimetable.semesterLabel,
        fromDate: toISODate(monday),
        toDate: toISODate(addDays(monday, 4)),
      })
      .then((result) => {
        if (!cancelled && result.source === 'neis' && result.data.slots.length > 0) {
          setTimetable(result.data);
        }
      })
      .catch(() => {
        // 어댑터가 이미 mock으로 대체하므로 화면은 샘플 시간표를 계속 보여 준다.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const loadOverrides = useCallback(async () => {
    if (!serverBacked) return;
    const monday = schoolWeekStart(new Date());
    const from = toISODate(addDays(monday, -7));
    const to = toISODate(addDays(monday, 13));
    try {
      const rows = await fetchTimetableOverrides(from, to, timetable);
      setOverrides(rows);
      setSyncError(null);
    } catch (error) {
      setSyncError(describeSupabaseError(error));
    }
  }, [serverBacked, timetable]);

  // 서버 모드로 바뀌면 샘플을 지우고 서버 값으로 채운다. 로그아웃하면 샘플로 돌아간다.
  useEffect(() => {
    if (serverBacked) {
      setOverrides([]);
      void loadOverrides();
    } else {
      setOverrides(sampleTimetableOverrides);
      setSyncError(null);
    }
  }, [serverBacked, auth.userId, auth.classId, loadOverrides]);

  // Realtime — 다른 기기(교무실 PC)에서 등록한 변경이 학생 앱에 바로 반영된다.
  useEffect(() => {
    if (!serverBacked) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeToTimetableOverrides(() => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void loadOverrides(), 150);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [serverBacked, loadOverrides]);

  const addOverride = useCallback(
    (input: TimetableOverrideInput): TimetableOverride => {
      sequence.current += 1;
      const base = timetable.slots.find(
        (slot) => slot.day === input.day && slot.period === input.period,
      );
      // 과목이 바뀌면(보강 등) 그 과목을 가르치는 선생님·교실을 정규 시간표에서 찾아 기본값으로 쓴다.
      const sameSubject = input.subject
        ? timetable.slots.find((slot) => slot.subject === input.subject)
        : undefined;

      const override: TimetableOverride = {
        ...input,
        teacher: input.teacher ?? sameSubject?.teacher ?? base?.teacher,
        room: input.room ?? sameSubject?.room ?? base?.room,
        id: `admin-${Date.now()}-${sequence.current}`,
        originalSubject: base?.subject ?? '수업 없음',
        source: 'admin',
        createdAt: new Date().toISOString(),
      };

      // 같은 날짜·교시에 이미 변경이 있으면 새 등록으로 교체한다. (관리자 화면에서 고쳐 등록하는 흐름)
      setOverrides((previous) => [
        ...previous.filter(
          (item) => !(item.date === override.date && item.period === override.period),
        ),
        override,
      ]);

      if (serverBacked && classId && userId) {
        void insertTimetableOverride(
          {
            classId,
            date: override.date,
            period: override.period,
            kind: override.kind,
            subject: override.subject,
            teacher: override.teacher,
            room: override.room,
            reason: override.reason,
            authorId: userId,
          },
          timetable,
        )
          .then((saved) => {
            setOverrides((previous) =>
              previous.map((item) =>
                item.date === saved.date && item.period === saved.period && item.id === override.id ? saved : item,
              ),
            );
            setSyncError(null);
          })
          .catch((error) => {
            // 서버에 저장되지 않았으면 화면에서도 되돌린다 (미리보기처럼 보이지 않게).
            setOverrides((previous) => previous.filter((item) => item.id !== override.id));
            setSyncError(describeSupabaseError(error));
          });
      } else if (serverBacked) {
        setSyncError('반 소속이 없어 시간표 변경을 서버에 저장하지 못했어요.');
      }

      return override;
    },
    [timetable, serverBacked, classId, userId],
  );

  const removeOverride = useCallback(
    (id: string) => {
      setOverrides((previous) => previous.filter((override) => override.id !== id));
      if (!serverBacked) return;
      // 서버 행(uuid)만 삭제 요청한다. 방금 만든 임시 id는 아직 서버에 없다.
      if (!/^[0-9a-f-]{36}$/i.test(id)) return;
      void deleteTimetableOverride(id).catch((error) => {
        setSyncError(describeSupabaseError(error));
        void loadOverrides();
      });
    },
    [serverBacked, loadOverrides],
  );

  const resetOverrides = useCallback(() => {
    if (serverBacked) {
      void loadOverrides();
      return;
    }
    setOverrides(sampleTimetableOverrides);
  }, [serverBacked, loadOverrides]);

  const value = useMemo<TimetableContextValue>(
    () => ({
      timetable,
      overrides,
      dayOverrides,
      grade: gradeFromClassLabel(auth.classLabel ?? timetable.classLabel),
      serverBacked,
      syncError,
      addOverride,
      removeOverride,
      resetOverrides,
    }),
    [
      timetable,
      overrides,
      dayOverrides,
      auth.classLabel,
      serverBacked,
      syncError,
      addOverride,
      removeOverride,
      resetOverrides,
    ],
  );

  return <TimetableContext.Provider value={value}>{children}</TimetableContext.Provider>;
}

export function useTimetable(): TimetableContextValue {
  const value = useContext(TimetableContext);
  if (!value) {
    throw new Error('useTimetable()은 TimetableProvider 안에서만 사용할 수 있습니다.');
  }
  return value;
}
