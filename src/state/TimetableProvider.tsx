import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { PERIOD_TIMES, gradeFromClassLabel } from '../data/bellSchedule';
import { createNeisAdapter } from '../data/neisAdapter';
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
 * - 로그인 전(미리보기): 샘플 2학년 1반 시간표와 샘플 변경을 보여 준다.
 * - 로그인 후: 내 학년·반만 조회한다. NEIS가 실제 과목을 돌려주기 전에는 빈 시간표다.
 *   샘플 과목표와 샘플 교시 수(시험일 `verified`)는 붙이지 않는다.
 * - 관리자 변경(`timetable_overrides`)은 로그인한 반만 읽고 쓴다.
 */

const EMPTY_DAY_OVERRIDES: DayPeriodOverride[] = [];

function emptyTimetable(classLabel: string, schoolName: string): ClassTimetable {
  return {
    schoolName,
    classLabel,
    semesterLabel: sampleTimetable.semesterLabel,
    periods: PERIOD_TIMES,
    slots: [],
  };
}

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
  /** 내 학년 — 학년별로 교시 수가 다른 날에 적용. 로그인 전 반이 없으면 null */
  grade: number | null;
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
  const useSample = !auth.serverMode;
  const [timetable, setTimetable] = useState<ClassTimetable>(() => sampleTimetable);
  const [overrides, setOverrides] = useState<TimetableOverride[]>(() => sampleTimetableOverrides);
  const [syncError, setSyncError] = useState<string | null>(null);
  const sequence = useRef(0);

  const serverBacked = auth.serverMode && Boolean(auth.classId);
  const classId = auth.classId;
  const userId = auth.userId;
  const dayOverrides = useSample ? sampleDayPeriodOverrides : EMPTY_DAY_OVERRIDES;

  const serverShell = useCallback(
    () =>
      emptyTimetable(
        auth.classLabel ?? '내 반',
        auth.school?.name ?? sampleTimetable.schoolName,
      ),
    [auth.classLabel, auth.school?.name],
  );

  // 로그인하면 샘플 과목표를 바로 치운다. 로그아웃하면 미리보기 샘플로 돌아간다.
  useEffect(() => {
    if (useSample) {
      setTimetable(sampleTimetable);
      return;
    }
    setTimetable(serverShell());
  }, [useSample, serverShell]);

  /**
   * NEIS 인증키가 있으면 이번 주 정규 시간표를 받아 온다.
   * 로그인 상태에서는 내 학년·반만 요청하고, 모의 응답(샘플 2학년 1반)은 버린다.
   */
  useEffect(() => {
    const adapter = createNeisAdapter();
    if (!adapter.configured) return undefined;
    if (auth.serverMode && !auth.classRow) return undefined;

    const grade = auth.serverMode ? auth.classRow?.grade : 2;
    const classNo = auth.serverMode ? auth.classRow?.class_no : 1;
    if (grade == null || classNo == null) return undefined;

    const classLabel = auth.serverMode
      ? (auth.classLabel ?? `${grade}학년 ${classNo}반`)
      : sampleTimetable.classLabel;
    const schoolName = auth.school?.name ?? sampleTimetable.schoolName;

    let cancelled = false;
    const monday = schoolWeekStart(new Date());
    adapter
      .classTimetable({
        grade,
        classNm: String(classNo),
        classLabel,
        semesterLabel: sampleTimetable.semesterLabel,
        schoolName,
        fromDate: toISODate(monday),
        toDate: toISODate(addDays(monday, 4)),
      })
      .then((result) => {
        if (cancelled) return;
        if (result.source === 'neis' && result.data.slots.length > 0) {
          setTimetable(result.data);
          return;
        }
        if (auth.serverMode) setTimetable(emptyTimetable(classLabel, schoolName));
      })
      .catch(() => {
        if (!cancelled && auth.serverMode) setTimetable(emptyTimetable(classLabel, schoolName));
      });

    return () => {
      cancelled = true;
    };
  }, [auth.serverMode, auth.classRow, auth.classLabel, auth.school?.name]);

  const loadOverrides = useCallback(async () => {
    if (!serverBacked) return;
    const monday = schoolWeekStart(new Date());
    const from = toISODate(addDays(monday, -7));
    const to = toISODate(addDays(monday, 13));
    try {
      const rows = await fetchTimetableOverrides(from, to, timetable, classId);
      setOverrides(rows);
      setSyncError(null);
    } catch (error) {
      setSyncError(describeSupabaseError(error));
    }
  }, [serverBacked, timetable, classId]);

  // 서버 모드로 바뀌면 샘플 변경을 지우고 내 반 값만 채운다. 로그아웃하면 샘플로 돌아간다.
  useEffect(() => {
    if (serverBacked) {
      setOverrides([]);
      void loadOverrides();
      return;
    }
    if (!auth.serverMode) {
      setOverrides(sampleTimetableOverrides);
      setSyncError(null);
      return;
    }
    setOverrides([]);
    setSyncError(null);
  }, [serverBacked, auth.serverMode, auth.userId, auth.classId, loadOverrides]);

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
      grade: auth.serverMode ? (auth.classRow?.grade ?? null) : gradeFromClassLabel(timetable.classLabel),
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
      auth.serverMode,
      auth.classRow,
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
