/**
 * 반 톡 실데이터 훅
 *
 * - Supabase가 설정되고 승인된 반이 있으면 서버 메시지를 읽고, Realtime으로 새 메시지를 받는다.
 * - 그렇지 않으면 `enabled=false` — ChatScreen은 기존 샘플 대화를 그대로 쓴다.
 * - 반응(리액션)·안 읽음 수는 스키마에 없어 화면 상태로만 유지한다.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import {
  blockAuthor,
  fetchMessages,
  insertMessage,
  reportMessage,
  softDeleteMessage,
  subscribeToMessages,
} from '../data/supabaseRepo';
import { describeSupabaseError } from '../lib/supabase';
import type { ChatMessage } from '../types';
import { useAuth } from '../state/AuthProvider';

const MODERATOR_ROLES = new Set([
  'principal',
  'vice_principal',
  'homeroom_teacher',
  'subject_teacher',
]);

/** 서버 message_reports.reason 체크 제약에 맞춘다 (화면 표기는 '욕설·비방') */
const REPORT_REASON_TO_DB: Record<string, string> = {
  '욕설·비방': '욕설·비하',
  '욕설·비하': '욕설·비하',
  '성희롱': '성희롱',
  '개인정보 노출': '개인정보 노출',
  '스팸·광고': '스팸·광고',
  '기타': '기타',
};

export interface ClassChatValue {
  enabled: boolean;
  loading: boolean;
  error: string | null;
  messages: ChatMessage[];
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  send: (text: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  report: (messageId: string, reason: string) => Promise<void>;
  block: (authorId: string) => Promise<void>;
}

export function useClassChat(): ClassChatValue {
  const auth = useAuth();
  const enabled = auth.serverMode && Boolean(auth.classId);
  const classId = auth.classId;
  const userId = auth.userId;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled || !classId || !userId) return;
    const current = ++requestId.current;
    try {
      const rows = await fetchMessages(classId, userId);
      if (current !== requestId.current) return;
      setMessages(rows);
      setError(null);
    } catch (loadError) {
      if (current !== requestId.current) return;
      setError(describeSupabaseError(loadError));
    }
  }, [enabled, classId, userId]);

  useEffect(() => {
    if (!enabled) {
      setMessages([]);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    void reload().finally(() => setLoading(false));
  }, [enabled, reload]);

  useEffect(() => {
    if (!enabled || !classId) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeToMessages(classId, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void reload(), 120);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [enabled, classId, reload]);

  const send = useCallback(
    async (text: string) => {
      if (!classId || !userId) throw new Error('로그인과 반 소속이 필요해요.');
      const optimistic: ChatMessage = {
        id: `local-${Date.now()}`,
        authorId: userId,
        authorName: auth.displayName ?? '나',
        role: auth.role === 'homeroom_teacher' || auth.role === 'subject_teacher' ? 'teacher' : 'student',
        text,
        createdAt: new Date().toISOString().slice(11, 16),
        isMine: true,
      };
      setMessages((previous) => [...previous, optimistic]);
      try {
        const saved = await insertMessage({ classId, authorId: userId, body: text });
        setMessages((previous) => previous.map((message) => (message.id === optimistic.id ? saved : message)));
        setError(null);
      } catch (sendError) {
        setMessages((previous) => previous.filter((message) => message.id !== optimistic.id));
        setError(describeSupabaseError(sendError));
        throw sendError;
      }
    },
    [auth.displayName, auth.role, classId, userId],
  );

  const remove = useCallback(
    async (id: string) => {
      if (!userId) return;
      if (!auth.isApproved || !auth.role || !MODERATOR_ROLES.has(auth.role)) {
        throw new Error('메시지 삭제는 담당 선생님만 할 수 있어요.');
      }
      await softDeleteMessage(id, userId);
      setMessages((previous) => previous.filter((message) => message.id !== id));
    },
    [auth.isApproved, auth.role, userId],
  );

  const report = useCallback(
    async (messageId: string, reason: string) => {
      if (!userId) throw new Error('로그인 정보가 없어요.');
      await reportMessage({ messageId, reporterId: userId, reason: REPORT_REASON_TO_DB[reason] ?? '기타' });
    },
    [userId],
  );

  const block = useCallback(
    async (authorId: string) => {
      if (!userId) throw new Error('로그인 정보가 없어요.');
      await blockAuthor({ blockerId: userId, blockedId: authorId });
    },
    [userId],
  );

  return { enabled, loading, error, messages, setMessages, send, remove, report, block };
}
