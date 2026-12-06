/**
 * 방학 체크리스트 저장 — 기기(AsyncStorage)에만 남긴다.
 *
 * 서버에 올릴 정보가 아니다(학생 개인 학습 습관). 앱을 껐다 켜도 체크가 유지되는 것이 목적이라
 * `lib/localStore`의 readJson/writeJson만 쓴다. 저장 실패는 화면을 막지 않는다.
 */

import { useCallback, useEffect, useState } from 'react';

import { readJson, writeJson } from '../lib/localStore';
import { vacationTasks } from './vacation';

const STORAGE_KEY = 'donghaeon.vacation.checklist.v1';

export interface VacationChecklistValue {
  loading: boolean;
  checked: Record<string, boolean>;
  isChecked: (id: string) => boolean;
  toggle: (id: string) => void;
  reset: () => void;
  doneCount: number;
}

export function useVacationChecklist(): VacationChecklistValue {
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    void readJson<Record<string, boolean>>(STORAGE_KEY, {}).then((saved) => {
      if (!alive) return;
      setChecked(saved ?? {});
      setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  const toggle = useCallback((id: string) => {
    setChecked((previous) => {
      const next = { ...previous, [id]: !previous[id] };
      void writeJson(STORAGE_KEY, next);
      return next;
    });
  }, []);

  const reset = useCallback(() => {
    setChecked({});
    void writeJson(STORAGE_KEY, {});
  }, []);

  const isChecked = useCallback((id: string) => Boolean(checked[id]), [checked]);
  const doneCount = vacationTasks.filter((task) => checked[task.id]).length;

  return { loading, checked, isChecked, toggle, reset, doneCount };
}
