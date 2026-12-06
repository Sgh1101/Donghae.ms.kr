/**
 * 급식 데이터 훅 — 화면은 `meals` · `source` · `loading`만 알면 된다.
 *
 * - 서버에 동기화된 급식(`0017`)이 그 기간을 덮으면 그 값을 쓴다.
 * - 표가 없거나 그 기간을 아직 가져오지 않았으면 학교 홈페이지 스냅샷으로 내려간다.
 * - 같은 기간을 여러 화면(우리 학교 홈 · 급식 탭)이 동시에 열어도 호출은 한 번만 하도록
 *   기간별로 결과를 기억한다. (`refresh()`는 기억을 건너뛰고 다시 부른다)
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { isSupabaseConfigured } from '../lib/supabase';
import { createNeisAdapter } from './neisAdapter';
import { fetchSyncedMeals } from './supabaseRepo';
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
    const load = async () => {
      if (isSupabaseConfigured) {
        try {
          const synced = await fetchSyncedMeals(fromIso, toIso);
          if (synced.synced) {
            return { meals: synced.meals, source: 'neis' as const, reason: undefined };
          }
        } catch {
          // 표가 없거나 권한이 아니면 아래 스냅샷으로 내려간다.
        }
      }
      const result = await adapter.meals(fromIso, toIso);
      return {
        meals: result.data,
        source: result.source === 'neis' ? ('neis' as const) : ('snapshot' as const),
        reason: result.reason,
      };
    };
    load()
      .then((result) => {
        if (!alive) return;
        const value: CachedMeals = result;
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
