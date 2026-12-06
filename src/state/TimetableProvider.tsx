import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { createNeisAdapter } from '../data/neisAdapter';
import { sampleTimetable, sampleTimetableOverrides } from '../data/sample';
import type {
  ClassTimetable,
  TimetableChangeKind,
  TimetableOverride,
  Weekday,
} from '../types';
import { addDays, schoolWeekStart, toISODate } from '../utils/timetable';

/**
 * 시간표 상태 저장소
 *
 * 지금은 메모리 상태만 쓴다. (앱을 끄면 관리자 변경이 사라진다)
 * Phase 3에서 서버·AsyncStorage를 붙일 때는 아래 세 액션(`addOverride` / `removeOverride` /
 * `resetOverrides`)의 구현만 바꾸면 된다. 화면은 `useTimetable()`에서 읽는 값만 알면 된다.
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
  /** 변경 1건 등록. 변경 전 과목은 정규 시간표에서 자동으로 채운다. */
  addOverride: (input: TimetableOverrideInput) => TimetableOverride;
  removeOverride: (id: string) => void;
  /** 이번 주 샘플 변경으로 되돌린다 */
  resetOverrides: () => void;
}

const TimetableContext = createContext<TimetableContextValue | null>(null);

export function TimetableProvider({ children }: { children: React.ReactNode }) {
  const [timetable, setTimetable] = useState<ClassTimetable>(() => sampleTimetable);
  const [overrides, setOverrides] = useState<TimetableOverride[]>(() => sampleTimetableOverrides);
  const sequence = useRef(0);

  /**
   * NEIS 인증키가 있으면 이번 주 정규 시간표를 받아 온다.
   * 없거나 실패하면 샘플 시간표를 그대로 쓴다 (어댑터가 fallback을 돌려준다).
   * 받아 온 `TimetableSlot[]`은 관리자 변경과 `mergeTimetableSlots`에서 병합된다.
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

  const addOverride = useCallback((input: TimetableOverrideInput): TimetableOverride => {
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
    // TODO(persistence): 여기서 AsyncStorage·관리자 서버에 저장한다.
    setOverrides((previous) => [
      ...previous.filter(
        (item) => !(item.date === override.date && item.period === override.period),
      ),
      override,
    ]);
    return override;
  }, [timetable]);

  const removeOverride = useCallback((id: string) => {
    // TODO(persistence): 서버 삭제 요청으로 교체.
    setOverrides((previous) => previous.filter((override) => override.id !== id));
  }, []);

  const resetOverrides = useCallback(() => {
    setOverrides(sampleTimetableOverrides);
  }, []);

  const value = useMemo<TimetableContextValue>(
    () => ({ timetable, overrides, addOverride, removeOverride, resetOverrides }),
    [timetable, overrides, addOverride, removeOverride, resetOverrides],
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
