import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { describeSupabaseError } from '../lib/supabase';
import { useAuth } from '../state/AuthProvider';
import type { QaItem } from '../types';
import { qaItems as sampleQaItems } from './sample';
import {
  blockAuthor,
  fetchNoticeQuestions,
  insertNoticeQuestion,
  MissingTableError,
  reportNoticeQuestion,
  softDeleteNoticeQuestion,
  updateNoticeQuestion,
  type ReportReason,
} from './supabaseRepo';

interface QaStoreValue {
  items: QaItem[];
  loading: boolean;
  error: string | null;
  /** 승인된 로그인 계정이고 소속 반이 있을 때. 이때 샘플 질문을 보여 주지 않는다. */
  serverBacked: boolean;
  /** 0013이 실DB에 아직 없을 때. 목록은 비운다. */
  missingTable: boolean;
  createQuestion: (question: string) => Promise<void>;
  updateQuestion: (id: string, question: string) => Promise<void>;
  deleteQuestion: (id: string) => Promise<void>;
  reportQuestion: (id: string, reason: ReportReason) => Promise<void>;
  blockQuestionAuthor: (authorId: string) => Promise<void>;
}

const QaContext = createContext<QaStoreValue | undefined>(undefined);

function formatCreatedAt(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function QaProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth();
  const serverBacked = Boolean(
    auth.serverMode && auth.isApproved && auth.classId && auth.userId && auth.profile?.school_id,
  );
  const [items, setItems] = useState<QaItem[]>(() =>
    !auth.serverMode && auth.ready ? sampleQaItems : [],
  );
  const [loading, setLoading] = useState(serverBacked || !auth.ready);
  const [error, setError] = useState<string | null>(null);
  const [missingTable, setMissingTable] = useState(false);

  useEffect(() => {
    if (!auth.ready) return;
    if (!serverBacked || !auth.classId || !auth.userId) {
      setItems(auth.serverMode ? [] : sampleQaItems);
      setMissingTable(false);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    fetchNoticeQuestions(auth.classId, auth.userId)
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
  }, [auth.ready, auth.serverMode, auth.classId, auth.userId, auth.isApproved, serverBacked]);

  const createQuestion = useCallback(
    async (question: string) => {
      if (!serverBacked || !auth.classId || !auth.userId || !auth.profile?.school_id) {
        if (auth.serverMode) {
          throw new Error(
            auth.isApproved
              ? '소속 반이 있어야 질문을 남길 수 있어요.'
              : '승인된 뒤에 질문을 남길 수 있어요.',
          );
        }
        const now = new Date();
        const newItem: QaItem = {
          id: `qa-${now.getTime()}`,
          authorLabel: '나',
          question,
          createdAt: formatCreatedAt(now),
          isMine: true,
        };
        setItems((current) => [newItem, ...current]);
        return;
      }
      if (missingTable) throw new MissingTableError('notice_questions');
      const created = await insertNoticeQuestion({
        schoolId: auth.profile.school_id,
        classId: auth.classId,
        authorId: auth.userId,
        body: question,
      });
      setItems((current) => [created, ...current.filter((item) => item.id !== created.id)]);
    },
    [auth.classId, auth.isApproved, auth.profile?.school_id, auth.serverMode, auth.userId, missingTable, serverBacked],
  );

  const updateQuestion = useCallback(
    async (id: string, question: string) => {
      if (!serverBacked || !auth.userId) {
        setItems((current) =>
          current.map((item) => (item.id === id && item.isMine ? { ...item, question } : item)),
        );
        return;
      }
      const updated = await updateNoticeQuestion({ id, authorId: auth.userId, body: question });
      setItems((current) => current.map((item) => (item.id === id ? updated : item)));
    },
    [auth.userId, serverBacked],
  );

  const deleteQuestion = useCallback(
    async (id: string) => {
      if (!serverBacked || !auth.userId) {
        setItems((current) => current.filter((item) => item.id !== id || !item.isMine));
        return;
      }
      await softDeleteNoticeQuestion(id, auth.userId);
      setItems((current) => current.filter((item) => item.id !== id));
    },
    [auth.userId, serverBacked],
  );

  const reportQuestion = useCallback(
    async (id: string, reason: ReportReason) => {
      if (!serverBacked || !auth.userId) return;
      if (missingTable) throw new MissingTableError('notice_questions');
      await reportNoticeQuestion({ questionId: id, reporterId: auth.userId, reason });
    },
    [auth.userId, missingTable, serverBacked],
  );

  const blockQuestionAuthor = useCallback(
    async (authorId: string) => {
      if (!serverBacked || !auth.userId) return;
      await blockAuthor({ blockerId: auth.userId, blockedId: authorId });
      setItems((current) => current.filter((item) => item.authorId !== authorId));
    },
    [auth.userId, serverBacked],
  );

  const value = useMemo(
    () => ({
      items,
      loading,
      error,
      serverBacked,
      missingTable,
      createQuestion,
      updateQuestion,
      deleteQuestion,
      reportQuestion,
      blockQuestionAuthor,
    }),
    [
      items,
      loading,
      error,
      serverBacked,
      missingTable,
      createQuestion,
      updateQuestion,
      deleteQuestion,
      reportQuestion,
      blockQuestionAuthor,
    ],
  );

  return <QaContext.Provider value={value}>{children}</QaContext.Provider>;
}

export function useQaStore(): QaStoreValue {
  const value = useContext(QaContext);
  if (!value) {
    throw new Error('useQaStore는 QaProvider 안에서 사용해야 합니다.');
  }
  return value;
}
