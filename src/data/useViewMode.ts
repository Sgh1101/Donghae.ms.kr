/**
 * 보기 모드 — 학생 화면 / 학부모 화면
 *
 * - 학생: 우리 학교 · 시간표 · 우리 반 · 반 톡 · 설정 (5탭)
 * - 학부모: 학교 공지 · 가정통신문(동의/제출) · 급식 · 시험 D-day · 설정 (5탭)
 *   반 톡은 학부모 화면에서 숨긴다. (학급 단톡은 학생·교사 공간)
 *
 * 로그인한 계정의 직급이 `parent`면 언제나 학부모 화면이다.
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
  /** 계정 직급이 학부모라서 고정된 상태인지 (설정 화면에서 전환 불가) */
  fixedByAccount: boolean;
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

  const fixedByAccount = auth.role === 'parent';
  const mode: ViewMode = fixedByAccount ? 'parent' : selected;

  const setMode = useCallback((next: ViewMode) => {
    publish(next);
    void writeJson(KEY, next);
  }, []);

  return { mode, selected, isParent: mode === 'parent', fixedByAccount, setMode };
}
