/**
 * 교사·관리자 공지 Q&A 답변 (0013 `notice_questions`)
 *
 * PR #43은 표와 RLS만 열고 답변 작성 화면을 두지 않았다.
 * 여기서 담당 반(관리자는 학교 전체)의 질문을 읽어 `answer`·`answered_by`·`answered_at`을
 * 저장한다. `0013`의 `notice_questions_update_teacher`(can_write_class)와
 * `guard_notice_question_update`(답변 주체 = 로그인 사용자)가 서버에서 최종 판정한다.
 *
 * 실DB에 `0013`이 없으면 `missingTable`로 알리고 샘플 질문을 실제처럼 보여 주지 않는다.
 * 로그아웃 미리보기에서는 아래 샘플로 화면만 확인한다.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';

import { describeSupabaseError } from '../lib/supabase';
import type { QaItem } from '../types';
import { useAuth } from '../state/AuthProvider';
import {
  answerNoticeQuestion,
  clearNoticeQuestionAnswer,
  fetchTeacherQuestions,
  MissingTableError,
} from './supabaseRepo';
import { useLiveClassLabels } from './useTeacherWrites';

/** 미리보기용 질문 — 실제 데이터가 아니다. 이름·반은 모두 예시. */
export const PREVIEW_TEACHER_QUESTIONS: QaItem[] = [
  {
    id: 'qa-preview-1',
    classLabel: '2학년 1반',
    authorLabel: '학생 A',
    question: '12월 15일 수행평가 준비물이 뭔가요? 교과서도 가져가야 하나요?',
    createdAt: '2026-12-06 21:40',
    isMine: false,
  },
  {
    id: 'qa-preview-2',
    classLabel: '2학년 1반',
    authorLabel: '학생 B',
    question: '가정통신문 동의서는 어디에 내면 되나요?',
    createdAt: '2026-12-06 19:12',
    isMine: false,
    answer: {
      author: '담임 선생님',
      text: '교무실 앞 제출함에 넣어 주세요. 마감은 12월 12일입니다.',
      createdAt: '2026-12-06 20:05',
    },
  },
  {
    id: 'qa-preview-3',
    classLabel: '2학년 3반',
    authorLabel: '학생 C',
    question: '체육 시간에 운동화를 꼭 신어야 하나요?',
    createdAt: '2026-12-05 15:03',
    isMine: false,
  },
];

export interface TeacherQaStore {
  items: QaItem[];
  loading: boolean;
  error: string | null;
  missingTable: boolean;
  /** 서버에 연결된 교사 화면인지 (미리보기면 false) */
  live: boolean;
  pendingCount: number;
  answeredCount: number;
  reload: () => void;
  answer: (id: string, text: string) => Promise<void>;
  clearAnswer: (id: string) => Promise<void>;
}

export function useTeacherQa(): TeacherQaStore {
  const auth = useAuth();
  const liveClasses = useLiveClassLabels();
  const live = auth.serverMode && auth.isApproved;
  const classIds = useMemo(() => liveClasses.rows.map((row) => row.id), [liveClasses.rows]);
  const classKey = classIds.join(',');

  const [items, setItems] = useState<QaItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [missingTable, setMissingTable] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!live) {
      setItems([]);
      setLoading(false);
      setError(null);
      setMissingTable(false);
      return undefined;
    }
    if (classIds.length === 0 || !auth.userId) {
      setItems([]);
      setLoading(false);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    fetchTeacherQuestions({ classIds, myId: auth.userId, classLabels: liveClasses.labelById })
      .then((rows) => {
        if (cancelled) return;
        setItems(rows);
        setMissingTable(false);
        setError(null);
      })
      .catch((loadError: unknown) => {
        if (cancelled) return;
        setItems([]);
        if (loadError instanceof MissingTableError) {
          setMissingTable(true);
          setError(null);
          return;
        }
        setMissingTable(false);
        setError(describeSupabaseError(loadError));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
    // classKey로 반 목록의 실제 변화만 다시 불러온다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, classKey, auth.userId, reloadToken]);

  const patch = useCallback((next: QaItem) => {
    setItems((current) => current.map((item) => (item.id === next.id ? next : item)));
  }, []);

  const answer = useCallback(
    async (id: string, text: string) => {
      const trimmed = text.trim();
      if (!trimmed) throw new Error('답변 내용을 입력해 주세요.');
      if (!live || !auth.userId) {
        // 미리보기 — 이 실행 중에만 화면에 반영한다.
        setItems((current) =>
          current.map((item) =>
            item.id === id
              ? {
                  ...item,
                  answer: { author: '나', text: trimmed, createdAt: '방금' },
                }
              : item,
          ),
        );
        return;
      }
      const updated = await answerNoticeQuestion({
        id,
        answer: trimmed,
        answeredBy: auth.userId,
        myId: auth.userId,
        classLabels: liveClasses.labelById,
      });
      patch(updated);
    },
    [auth.userId, live, liveClasses.labelById, patch],
  );

  const clearAnswer = useCallback(
    async (id: string) => {
      if (!live || !auth.userId) {
        setItems((current) => current.map((item) => (item.id === id ? { ...item, answer: undefined } : item)));
        return;
      }
      const updated = await clearNoticeQuestionAnswer({
        id,
        myId: auth.userId,
        classLabels: liveClasses.labelById,
      });
      patch(updated);
    },
    [auth.userId, live, liveClasses.labelById, patch],
  );

  const visible = live ? items : PREVIEW_TEACHER_QUESTIONS;
  const pendingCount = visible.filter((item) => !item.answer).length;
  const answeredCount = visible.length - pendingCount;

  return {
    items: visible,
    loading: live ? loading : false,
    error: live ? error : null,
    missingTable: live ? missingTable : false,
    live,
    pendingCount,
    answeredCount,
    reload: () => setReloadToken((token) => token + 1),
    answer,
    clearAnswer,
  };
}
