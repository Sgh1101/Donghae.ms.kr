/**
 * 선생님 개인톡 상담 가능 시간 (근무시간)
 *
 * 회장님 지시(2026-12-06):
 *  - 선생님 계정에서 개인톡 상담 가능 시간을 정한다. (기본 08:30~16:30)
 *  - 근무시간 외에 학생·학부모가 메시지를 보내면
 *    "지금은 선생님 근무시간 외예요. 다음 근무시간(08:30)에 확인 후 답변드릴게요."
 *    자동 안내가 표시된다.
 *
 * 지금은 기기에 저장한다. `0007_parent_rooms_direct_chat.sql`의
 * `teacher_office_hours`를 적용하면 선생님 계정(서버) 값이 이 자리를 대신한다.
 */

import { useCallback, useEffect, useState } from 'react';

import { readJson, writeJson } from '../lib/localStore';

const KEY = 'donghaeon.officeHours.v1';

export interface OfficeHours {
  /** 'HH:MM' */
  start: string;
  /** 'HH:MM' */
  end: string;
  /** false면 근무시간 제한 없이 언제나 답변 */
  enabled: boolean;
}

export const DEFAULT_OFFICE_HOURS: OfficeHours = {
  start: '08:30',
  end: '16:30',
  enabled: true,
};

let cache: OfficeHours | null = null;
let loading: Promise<OfficeHours> | null = null;
const listeners = new Set<(value: OfficeHours) => void>();

function normalize(value: unknown): OfficeHours {
  if (!value || typeof value !== 'object') return DEFAULT_OFFICE_HOURS;
  const raw = value as Partial<OfficeHours>;
  const valid = (text: unknown) => typeof text === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(text);
  return {
    start: valid(raw.start) ? (raw.start as string) : DEFAULT_OFFICE_HOURS.start,
    end: valid(raw.end) ? (raw.end as string) : DEFAULT_OFFICE_HOURS.end,
    enabled: raw.enabled !== false,
  };
}

function publish(next: OfficeHours) {
  cache = next;
  for (const listener of listeners) listener(next);
}

function ensureLoaded(): Promise<OfficeHours> {
  if (cache !== null) return Promise.resolve(cache);
  if (!loading) {
    loading = readJson<OfficeHours>(KEY, DEFAULT_OFFICE_HOURS).then((value) => {
      const normalized = normalize(value);
      publish(normalized);
      return normalized;
    });
  }
  return loading;
}

function toMinutes(text: string): number {
  const [hour, minute] = text.split(':').map(Number);
  return hour * 60 + minute;
}

/** HH:MM 형식인지 */
export function isValidTime(text: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(text.trim());
}

/** 지금이 상담 가능 시간인지 — 자정을 넘기는 구간(예: 22:00~01:00)도 처리한다 */
export function isWithinOfficeHours(hours: OfficeHours, now: Date = new Date()): boolean {
  if (!hours.enabled) return true;
  const minutes = now.getHours() * 60 + now.getMinutes();
  const start = toMinutes(hours.start);
  const end = toMinutes(hours.end);
  if (start === end) return false;
  if (start < end) return minutes >= start && minutes < end;
  // 자정을 넘기는 구간
  return minutes >= start || minutes < end;
}

/** 다음 상담 시작 시각 — 근무시간 안이면 null */
export function nextOfficeHoursStart(hours: OfficeHours, now: Date = new Date()): string | null {
  if (!hours.enabled) return null;
  if (isWithinOfficeHours(hours, now)) return null;
  return hours.start;
}

/** 근무시간 외 자동 안내 문구 (요청한 문장 그대로) */
export function officeHoursNotice(hours: OfficeHours, now: Date = new Date()): string | null {
  if (!hours.enabled) return null;
  if (isWithinOfficeHours(hours, now)) return null;
  const next = nextOfficeHoursStart(hours, now) ?? hours.start;
  return `지금은 선생님 근무시간 외예요. 다음 근무시간(${next})에 확인 후 답변드릴게요.`;
}

export interface OfficeHoursValue {
  hours: OfficeHours;
  ready: boolean;
  /** 지금 상담 가능 시간인지 */
  openNow: boolean;
  /** 근무시간 외 자동 안내 문구 (근무시간 안이면 null) */
  outOfOfficeNotice: string | null;
  setHours: (next: OfficeHours) => void;
}

export function useOfficeHours(): OfficeHoursValue {
  const [hours, setHoursState] = useState<OfficeHours>(cache ?? DEFAULT_OFFICE_HOURS);

  useEffect(() => {
    let alive = true;
    void ensureLoaded().then((value) => {
      if (alive) setHoursState(value);
    });
    const listener = (value: OfficeHours) => setHoursState(value);
    listeners.add(listener);
    return () => {
      alive = false;
      listeners.delete(listener);
    };
  }, []);

  const setHours = useCallback((next: OfficeHours) => {
    const normalized = normalize(next);
    publish(normalized);
    void writeJson(KEY, normalized);
  }, []);

  const now = new Date();
  const openNow = isWithinOfficeHours(hours, now);
  const outOfOfficeNotice = officeHoursNotice(hours, now);

  return { hours, ready: cache !== null, openNow, outOfOfficeNotice, setHours };
}
