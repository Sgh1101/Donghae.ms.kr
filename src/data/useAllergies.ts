/**
 * 내 알레르기 번호 — 기기 저장(AsyncStorage) + 화면끼리 공유하는 작은 저장소
 *
 * 급식 화면에서 고른 번호를 `우리 학교` 홈 카드도 바로 따라가야 하므로,
 * Context Provider를 새로 끼우지 않고 모듈 단위 상태 + 구독으로 맞춘다.
 * (앱을 꺼도 남고, 로그인 계정과 무관한 개인 설정이라 서버에 올리지 않는다)
 */

import { useCallback, useEffect, useState } from 'react';

import { readJson, writeJson } from '../lib/localStore';

const KEY = 'donghaeon.allergies.v1';

let cache: string[] | null = null;
let loading: Promise<string[]> | null = null;
const listeners = new Set<(value: string[]) => void>();

/** 1~19 정수 문자열만 남기고 오름차순 */
function normalize(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const found = new Set<string>();
  for (const item of value) {
    const no = String(item);
    const parsed = Number(no);
    if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 19) found.add(String(parsed));
  }
  return Array.from(found).sort((a, b) => Number(a) - Number(b));
}

function publish(next: string[]) {
  cache = next;
  for (const listener of listeners) listener(next);
}

function ensureLoaded(): Promise<string[]> {
  if (cache !== null) return Promise.resolve(cache);
  if (!loading) {
    loading = readJson<string[]>(KEY, []).then((value) => {
      const normalized = normalize(value);
      publish(normalized);
      return normalized;
    });
  }
  return loading;
}

export interface AllergiesValue {
  /** 내가 고른 1~19 번호 (오름차순) */
  mine: string[];
  /** 아직 저장소를 읽는 중이면 false */
  ready: boolean;
  toggle: (no: string) => void;
  clear: () => void;
}

export function useAllergies(): AllergiesValue {
  const [mine, setMine] = useState<string[]>(cache ?? []);

  useEffect(() => {
    listeners.add(setMine);
    void ensureLoaded();
    return () => {
      listeners.delete(setMine);
    };
  }, []);

  const toggle = useCallback((no: string) => {
    const current = cache ?? [];
    const next = current.includes(no)
      ? current.filter((value) => value !== no)
      : [...current, no].sort((a, b) => Number(a) - Number(b));
    publish(next);
    void writeJson(KEY, next);
  }, []);

  const clear = useCallback(() => {
    publish([]);
    void writeJson(KEY, []);
  }, []);

  return { mine, ready: cache !== null, toggle, clear };
}
