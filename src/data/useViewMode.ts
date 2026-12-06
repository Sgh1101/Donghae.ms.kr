/**
 * 보기 모드 — 학생 화면 / 학부모 화면
 *
 * - 학생: 우리 학교 · 시간표 · 우리 반 · 반 톡 · 설정 (5탭)
 * - 학부모: 학교 공지 · 가정통신문(동의/제출) · 급식 · 시험 D-day · 설정 (5탭)
 *   반 톡은 학부모 화면에서 숨긴다. (학급 단톡은 학생·교사 공간)
 *
 * 로그인한 학부모 계정은 언제나 학부모 화면이고, 로그인한 학생 계정은 언제나 학생 화면이다.
 * 서버 연결 전(미리보기)에는 설정 화면에서 학생/학부모 화면을 바꿔 볼 수 있고,
 * 고른 값은 기기에 남는다. (`useAllergies`와 같은 모듈 상태 + 구독 방식)
 */

import { useCallback, useEffect, useState } from 'react';

import { readJson, writeJson } from '../lib/localStore';
import { useAuth } from '../state/AuthProvider';

const KEY = 'donghaeon.viewMode.v1';

export type ViewMode = 'student' | 'parent';

let cache: ViewMode | null = null;
let loading: Promise<ViewMode> | null = null;
const listeners = new Set<(value: ViewMode) => void>();

function publish(next: ViewMode) {
  cache = next;
  for (const listener of listeners) listener(next);
}

function normalize(value: unknown): ViewMode {
  return value === 'parent' ? 'parent' : 'student';
}

function ensureLoaded(): Promise<ViewMode> {
  if (cache !== null) return Promise.resolve(cache);
  if (!loading) {
    loading = readJson<ViewMode>(KEY, 'student').then((value) => {
      const normalized = normalize(value);
      publish(normalized);
      return normalized;
    });
  }
  return loading;
}

export interface ViewModeValue {
  /** 지금 화면에 적용되는 모드 — 계정이 학부모면 항상 'parent' */
  mode: ViewMode;
  /** 기기에 저장된 미리보기 선택값 */
  selected: ViewMode;
  isParent: boolean;
  /** 계정 직급 때문에 전환이 잠긴 상태 (설정 화면에서 칩을 숨긴다) */
  fixedByAccount: boolean;
  /** 잠근 이유. 미리보기면 null */
  lockReason: 'parent' | 'student' | null;
  setMode: (mode: ViewMode) => void;
}

export function useViewMode(): ViewModeValue {
  const auth = useAuth();
  const [selected, setSelected] = useState<ViewMode>(cache ?? 'student');

  useEffect(() => {
    let alive = true;
    void ensureLoaded().then((value) => {
      if (alive) setSelected(value);
    });
    const listener = (value: ViewMode) => setSelected(value);
    listeners.add(listener);
    return () => {
      alive = false;
      listeners.delete(listener);
    };
  }, []);

  const lockReason: 'parent' | 'student' | null =
    auth.role === 'parent' ? 'parent' : auth.serverMode && auth.role === 'student' ? 'student' : null;
  const fixedByAccount = lockReason !== null;
  const mode: ViewMode = lockReason === 'parent' ? 'parent' : lockReason === 'student' ? 'student' : selected;

  const setMode = useCallback(
    (next: ViewMode) => {
      if (auth.role === 'parent' || (auth.serverMode && auth.role === 'student')) return;
      publish(next);
      void writeJson(KEY, next);
    },
    [auth.role, auth.serverMode],
  );

  return { mode, selected, isParent: mode === 'parent', fixedByAccount, lockReason, setMode };
}
