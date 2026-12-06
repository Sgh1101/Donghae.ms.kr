/**
 * 가정통신문 동의·제출 체크
 *
 * - 화면은 `isDone(id)`·`toggle(id, kind)`만 알면 된다.
 * - **기기 저장(AsyncStorage)** 이 기본이다 — 로그인 전·서버 미적용에서도 체크가 유지된다.
 * - 로그인한 학생이면 `newsletter_submissions`(0006)에도 함께 기록한다. 테이블이 아직 없는
 *   서버에서는 저장을 건너뛰고 기기 값만 남기며, 화면에는 "이 기기에 저장"으로 보여 준다.
 *
 * ⚠️ 실제 제출(서류 수합)은 학교가 확인해야 한다. 앱의 체크는 "내가 냈다"는 자기 기록이다.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { readJson, writeJson } from '../lib/localStore';
import { describeSupabaseError } from '../lib/supabase';
import { useAuth } from '../state/AuthProvider';
import { fetchNewsletterResponses, setNewsletterResponse } from './supabaseRepo';

const STORAGE_KEY = 'donghaeon.newsletters.responses.v1';

export interface StoredResponse {
  kind: '동의' | '제출';
  /** ISO 시각 (기기 저장) */
  acknowledgedAt: string;
}

export interface NewsletterResponseValue {
  loading: boolean;
  isDone: (newsletterId: string) => boolean;
  doneCount: number;
  toggle: (newsletterId: string, kind: '동의' | '제출') => void;
  /** 'server'면 로그인 학생의 서버 기록까지 함께 읽었다 */
  mode: 'server' | 'device';
  error: string | null;
}

export function useNewsletterResponses(): NewsletterResponseValue {
  const auth = useAuth();
  const serverMode = auth.serverMode && Boolean(auth.userId);
  const [stored, setStored] = useState<Record<string, StoredResponse>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 1) 기기 저장값 — 로그인 여부와 무관하게 먼저 읽는다.
  useEffect(() => {
    let alive = true;
    void readJson<Record<string, StoredResponse>>(STORAGE_KEY, {}).then((saved) => {
      if (!alive) return;
      setStored(saved ?? {});
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  // 2) 서버 기록이 있으면 합친다 (서버 값이 더 최신 — acknowledgedAt 비교).
  useEffect(() => {
    if (!serverMode || !auth.userId) return undefined;
    let alive = true;
    void fetchNewsletterResponses(auth.userId)
      .then((rows) => {
        if (!alive || rows.length === 0) return;
        setStored((previous) => {
          const next = { ...previous };
          rows.forEach((row) => {
            const current = next[row.newsletterId];
            if (!current || new Date(row.acknowledgedAt) >= new Date(current.acknowledgedAt)) {
              next[row.newsletterId] = { kind: row.kind, acknowledgedAt: row.acknowledgedAt };
            }
          });
          // 서버 값은 기기 저장에도 남겨 다음 실행에서 로그인 전에도 보이게 한다.
          void writeJson(STORAGE_KEY, next);
          return next;
        });
      })
      .catch((loadError) => {
        if (alive) setError(describeSupabaseError(loadError));
      });
    return () => {
      alive = false;
    };
  }, [serverMode, auth.userId]);

  const toggle = useCallback(
    (newsletterId: string, kind: '동의' | '제출') => {
      const checked = !stored[newsletterId];
      setStored((previous) => {
        const next = { ...previous };
        if (checked) {
          next[newsletterId] = { kind, acknowledgedAt: new Date().toISOString() };
        } else {
          delete next[newsletterId];
        }
        void writeJson(STORAGE_KEY, next);
        return next;
      });

      if (!serverMode || !auth.userId) return;
      void setNewsletterResponse({ newsletterId, studentId: auth.userId, kind, checked }).catch(
        (saveError) => setError(describeSupabaseError(saveError)),
      );
    },
    [serverMode, auth.userId, stored],
  );

  const isDone = useCallback((newsletterId: string) => Boolean(stored[newsletterId]), [stored]);
  const doneCount = useMemo(() => Object.keys(stored).length, [stored]);

  return {
    loading,
    isDone,
    doneCount,
    toggle,
    mode: serverMode ? 'server' : 'device',
    error,
  };
}
