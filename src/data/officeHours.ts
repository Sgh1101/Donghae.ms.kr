/**
 * 선생님 개인톡 상담 가능 시간 (근무시간)
 *
 * 회장님 지시(2026-12-06):
 *  - 선생님 계정에서 개인톡 상담 가능 시간을 정한다. (기본 08:30~16:30)
 *  - 근무시간 외에 학생·학부모가 메시지를 보내면
 *    "지금은 선생님 근무시간 외예요. 다음 근무시간(08:30)에 확인 후 답변드릴게요."
 *    자동 안내가 표시된다.
 *
 * - 선생님 본인: 서버 모드에서 `teacher_office_hours`(0007)에 저장하고, 기기 값은 오프라인 폴백이다.
 * - 학생·학부모: `useTeacherOfficeHours(teacherId)`로 그 선생님의 서버 시간을 읽는다.
 */

import { useCallback, useEffect, useState } from 'react';

import { readJson, writeJson } from '../lib/localStore';
import { describeSupabaseError } from '../lib/supabase';
import { fetchTeacherOfficeHours, saveTeacherOfficeHours } from './supabaseRepo';
import { useAuth } from '../state/AuthProvider';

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
  /** 'server'면 선생님 계정(teacher_office_hours) 값 */
  mode: 'server' | 'device';
  saving: boolean;
  saveError: string | null;
}

/**
 * 선생님 본인 상담 시간.
 * - `serverSync`(로그인한 선생님)이면 서버 값을 먼저 읽고, 저장은 서버 + 기기에 같이 한다.
 * - 서버가 없거나 마이그레이션 전이면 기기 저장만으로 동작한다.
 */
export function useOfficeHours(options: { serverSync?: boolean } = {}): OfficeHoursValue {
  const auth = useAuth();
  const [hours, setHoursState] = useState<OfficeHours>(cache ?? DEFAULT_OFFICE_HOURS);
  const [mode, setMode] = useState<'server' | 'device'>('device');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const serverSync =
    options.serverSync === true && auth.serverMode && Boolean(auth.userId) && Boolean(auth.school?.id);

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

  useEffect(() => {
    if (!serverSync || !auth.userId) return undefined;
    let alive = true;
    fetchTeacherOfficeHours(auth.userId)
      .then((record) => {
        if (!alive) return;
        if (!record) return;
        const normalized = normalize({ start: record.start, end: record.end, enabled: record.enabled });
        publish(normalized);
        void writeJson(KEY, normalized);
        setMode('server');
      })
      .catch(() => {
        // 서버 조회 실패는 기기 값으로 계속 쓴다.
      });
    return () => {
      alive = false;
    };
  }, [serverSync, auth.userId]);

  const setHours = useCallback(
    (next: OfficeHours) => {
      const normalized = normalize(next);
      publish(normalized);
      void writeJson(KEY, normalized);
      if (!serverSync || !auth.userId || !auth.school?.id) return;
      setSaving(true);
      setSaveError(null);
      void saveTeacherOfficeHours({
        teacherId: auth.userId,
        schoolId: auth.school.id,
        start: normalized.start,
        end: normalized.end,
        enabled: normalized.enabled,
      })
        .then(() => setMode('server'))
        .catch((error) => setSaveError(describeSupabaseError(error)))
        .finally(() => setSaving(false));
    },
    [serverSync, auth.userId, auth.school?.id],
  );

  const now = new Date();
  const openNow = isWithinOfficeHours(hours, now);
  const outOfOfficeNotice = officeHoursNotice(hours, now);

  return { hours, ready: cache !== null, openNow, outOfOfficeNotice, setHours, mode, saving, saveError };
}

/** 다른 선생님(개인톡 상대)의 서버 상담 시간 — 없으면 null */
export function useTeacherOfficeHours(teacherId: string | null | undefined): {
  hours: OfficeHours | null;
  ready: boolean;
} {
  const auth = useAuth();
  const enabled = auth.serverMode && Boolean(teacherId);
  const [hours, setHours] = useState<OfficeHours | null>(null);
  const [ready, setReady] = useState(!enabled);

  useEffect(() => {
    if (!enabled || !teacherId) {
      setHours(null);
      setReady(true);
      return undefined;
    }
    let alive = true;
    setReady(false);
    fetchTeacherOfficeHours(teacherId)
      .then((record) => {
        if (!alive) return;
        setHours(record ? normalize({ start: record.start, end: record.end, enabled: record.enabled }) : null);
        setReady(true);
      })
      .catch(() => {
        if (!alive) return;
        setHours(null);
        setReady(true);
      });
    return () => {
      alive = false;
    };
  }, [enabled, teacherId]);

  return { hours, ready };
}
