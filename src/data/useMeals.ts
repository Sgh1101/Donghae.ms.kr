/**
 * 급식 데이터 훅 — 화면은 `meals` · `source` · `loading`만 알면 된다.
 *
 * - NEIS 인증키가 있으면 `neisAdapter.meals()`가 실시간 식단을 준다.
 * - 키가 없거나 호출이 실패하면 `meals.ts`의 학교 홈페이지 스냅샷으로 내려간다 (`source: 'snapshot'`).
 * - 같은 기간을 여러 화면(우리 학교 홈 · 급식 탭)이 동시에 열어도 호출은 한 번만 하도록
 *   기간별로 결과를 기억한다. (`refresh()`는 기억을 건너뛰고 다시 부른다)
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { createNeisAdapter } from './neisAdapter';
import type { Meal } from '../types';

export type MealSource = 'neis' | 'snapshot';

export interface MealsValue {
  meals: Meal[];
  source: MealSource;
  loading: boolean;
  /** NEIS 응답이 실패한 이유(있다면) — 화면 하단 안내에 쓴다 */
  reason?: string;
  refresh: () => void;
}

interface CachedMeals {
  meals: Meal[];
  source: MealSource;
  reason?: string;
}

const cache = new Map<string, CachedMeals>();

export function useMeals(fromIso: string, toIso: string): MealsValue {
  const key = `${fromIso}~${toIso}`;
  const adapter = useMemo(() => createNeisAdapter(), []);
  const [state, setState] = useState<CachedMeals | null>(() => cache.get(key) ?? null);
  const [loading, setLoading] = useState(() => !cache.has(key));
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    const cached = cache.get(key);
    if (cached && nonce === 0) {
      setState(cached);
      setLoading(false);
      return;
    }

    let alive = true;
    setLoading(true);
    adapter
      .meals(fromIso, toIso)
      .then((result) => {
        if (!alive) return;
        const value: CachedMeals = {
          meals: result.data,
          source: result.source === 'neis' ? 'neis' : 'snapshot',
          reason: result.reason,
        };
        cache.set(key, value);
        setState(value);
        setLoading(false);
      })
      .catch((error: unknown) => {
        if (!alive) return;
        setState({
          meals: [],
          source: 'snapshot',
          reason: error instanceof Error ? error.message : String(error),
        });
        setLoading(false);
      });

    return () => {
      alive = false;
    };
  }, [adapter, fromIso, toIso, key, nonce]);

  const refresh = useCallback(() => {
    cache.delete(key);
    setNonce((value) => value + 1);
  }, [key]);

  return {
    meals: state?.meals ?? [],
    source: state?.source ?? 'snapshot',
    loading,
    reason: state?.reason,
    refresh,
  };
}
