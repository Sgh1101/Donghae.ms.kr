/**
 * 제출물 체크리스트 — `submissions` 실연동
 *
 * - 서버 모드(로그인 + 프로필): 우리 반 수행평가·과제를 읽고, 체크하면
 *   `submissions`에 (assessment_id, student_id) 한 행을 upsert 한다.
 * - 미리보기(환경변수 없음·로그인 전): 기존 샘플 `checklistItems`를 기기 메모리에서만 토글한다.
 *
 * 화면(`ClassScreen`)은 items·checked·toggle만 알면 된다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { checklistItems as sampleChecklist } from './sample';
import { fetchStudentChecklist, setSubmissionChecked, type StudentChecklistItem } from './supabaseRepo';
import { describeSupabaseError } from '../lib/supabase';
import type { ChecklistItem } from '../types';
import { useAuth } from '../state/AuthProvider';

export interface ChecklistValue {
  source: 'server' | 'preview';
  loading: boolean;
  error: string | null;
  items: ChecklistItem[];
  isChecked: (item: ChecklistItem) => boolean;
  doneCount: number;
  /** 체크 토글 — 서버 모드에서는 저장 실패 시 되돌리고 오류를 알린다 */
  toggle: (item: ChecklistItem) => Promise<void>;
  refresh: () => Promise<void>;
}

export function useChecklist(): ChecklistValue {
  const auth = useAuth();
  const classId = auth.classId;
  const studentId = auth.userId;
  const serverMode = auth.serverMode && auth.status === 'approved' && Boolean(classId) && Boolean(studentId);

  const [items, setItems] = useState<StudentChecklistItem[]>([]);
  const [localChecked, setLocalChecked] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    if (!serverMode || !classId || !studentId) return;
    const current = ++requestId.current;
    setLoading(true);
    try {
      const next = await fetchStudentChecklist(classId, studentId);
      if (current !== requestId.current) return;
      setItems(next);
      setError(null);
    } catch (loadError) {
      if (current !== requestId.current) return;
      setError(describeSupabaseError(loadError));
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [serverMode, classId, studentId]);

  useEffect(() => {
    if (!serverMode) {
      setItems([]);
      setError(null);
      return;
    }
    void load();
  }, [serverMode, load, auth.userId]);

  const isChecked = useCallback(
    (item: ChecklistItem) => {
      if (!serverMode) return Boolean(localChecked[item.id]);
      return Boolean(items.find((row) => row.id === item.id)?.submitted);
    },
    [serverMode, localChecked, items],
  );

  const toggle = useCallback(
    async (item: ChecklistItem) => {
      if (!serverMode || !classId || !studentId) {
        setLocalChecked((previous) => ({ ...previous, [item.id]: !previous[item.id] }));
        return;
      }
      const nextChecked = !items.find((row) => row.id === item.id)?.submitted;
      // 낙관적 반영 — 저장이 실패하면 아래 catch에서 되돌린다.
      setItems((previous) =>
        previous.map((row) =>
          row.id === item.id
            ? { ...row, submitted: nextChecked, serverStatus: nextChecked ? 'submitted' : 'pending' }
            : row,
        ),
      );
      try {
        await setSubmissionChecked({
          classId,
          assessmentId: item.assessmentId ?? item.id,
          studentId,
          checked: nextChecked,
        });
        setError(null);
      } catch (saveError) {
        setItems((previous) =>
          previous.map((row) =>
            row.id === item.id
              ? { ...row, submitted: !nextChecked, serverStatus: !nextChecked ? 'submitted' : 'pending' }
              : row,
          ),
        );
        setError(describeSupabaseError(saveError));
      }
    },
    [serverMode, classId, studentId, items],
  );

  const visibleItems: ChecklistItem[] = useMemo(() => {
    if (!serverMode) return sampleChecklist;
    return items.map((row) => ({
      id: row.id,
      title: row.title,
      subject: row.subject,
      due: row.due,
      note: row.note,
      assessmentId: row.assessmentId,
      submitted: row.submitted,
    }));
  }, [serverMode, items]);

  const doneCount = visibleItems.filter((item) => isChecked(item)).length;

  return {
    source: serverMode ? 'server' : 'preview',
    loading,
    error,
    items: visibleItems,
    isChecked,
    doneCount,
    toggle,
    refresh: load,
  };
}
