/**
 * 단톡방·선생님 1:1 개인톡 서버 연동 훅 (0007)
 *
 * - 서버 모드: `chat_rooms`·`chat_room_members`·`messages.room_id`·`direct_messages`를 읽고 쓴다.
 * - 미로그인·마이그레이션 미적용: `enabled=false` — 화면은 기존 샘플/기기 상태로 그대로 동작한다.
 * - 반 톡(kind='class')은 `useClassChat`(`messages.class_id`)이 맡고, 여기서는 나머지 방만 다룬다.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

import {
  fetchDirectMessages,
  fetchDirectPeers,
  fetchMyChatRooms,
  fetchRoomMessages,
  insertDirectMessage,
  insertRoomMessage,
  subscribeToDirectMessages,
  subscribeToRoomMessages,
  type ChatRoomSummary,
} from './supabaseRepo';
import { describeSupabaseError } from '../lib/supabase';
import { useAuth } from '../state/AuthProvider';
import type { ChatMessage } from '../types';
import type { ChatRoom, ChatRoomKind, DirectTeacher } from './chatRooms';

function shortNameOf(name: string): string {
  // '교사 단톡방' → '교사', '과학 탐구 동아리' → '동아리'처럼 전환 바에 짧게 쓴다.
  if (name.includes('단톡')) return name.split(' ')[0];
  if (name.includes('임원')) return '임원';
  if (name.includes('동아리')) return '동아리';
  return name.length > 4 ? name.slice(0, 4) : name;
}

function kindOf(kind: ChatRoomSummary['kind']): ChatRoomKind {
  if (kind === 'teachers' || kind === 'leadership' || kind === 'club') return kind;
  if (kind === 'class') return 'class';
  return 'custom';
}

function descriptionOf(kind: ChatRoomSummary['kind'], memberCount: number): string {
  const suffix = ` · ${memberCount}명`;
  if (kind === 'teachers') return `담임·교과 선생님 공지방${suffix}`;
  if (kind === 'leadership') return `회장·부회장·반장 (선생님 초대)${suffix}`;
  if (kind === 'club') return `동아리·자율 방${suffix}`;
  return `우리 학교 단톡방${suffix}`;
}

/** 내가 참여한 서버 단톡방 목록 — 서버 모드가 아니면 enabled=false */
export function useChatRoomDirectory(): {
  enabled: boolean;
  loading: boolean;
  rooms: ChatRoom[];
  error: string | null;
} {
  const auth = useAuth();
  const enabled = auth.serverMode && Boolean(auth.userId);
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !auth.userId) {
      setRooms([]);
      setLoading(false);
      setError(null);
      return undefined;
    }
    let alive = true;
    setLoading(true);
    fetchMyChatRooms(auth.userId)
      .then((summaries) => {
        if (!alive) return;
        setRooms(
          summaries.map((room) => ({
            id: room.id,
            kind: kindOf(room.kind),
            name: room.name,
            shortName: shortNameOf(room.name),
            description: descriptionOf(room.kind, room.memberCount),
            memberCount: room.memberCount,
            notice: null,
            messages: [],
            serverBacked: true,
          })),
        );
        setError(null);
      })
      .catch((loadError) => {
        if (alive) setError(describeSupabaseError(loadError));
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [enabled, auth.userId]);

  return { enabled, loading, rooms, error };
}

export interface RoomChatValue {
  enabled: boolean;
  loading: boolean;
  error: string | null;
  messages: ChatMessage[];
  setMessages: Dispatch<SetStateAction<ChatMessage[]>>;
  send: (text: string) => Promise<void>;
}

/** 특정 단톡방의 대화 — roomId가 null이면 비활성(샘플 대화 유지) */
export function useRoomChat(roomId: string | null): RoomChatValue {
  const auth = useAuth();
  const enabled = auth.serverMode && Boolean(roomId) && Boolean(auth.userId);
  const userId = auth.userId;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled || !roomId || !userId) return;
    const current = ++requestId.current;
    try {
      const rows = await fetchRoomMessages(roomId, userId);
      if (current !== requestId.current) return;
      setMessages(rows);
      setError(null);
    } catch (loadError) {
      if (current !== requestId.current) return;
      setError(describeSupabaseError(loadError));
    }
  }, [enabled, roomId, userId]);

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
    if (!enabled || !roomId) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeToRoomMessages(roomId, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void reload(), 120);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [enabled, roomId, reload]);

  const send = useCallback(
    async (text: string) => {
      if (!roomId || !userId) throw new Error('로그인이 필요해요.');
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
        const saved = await insertRoomMessage({ roomId, authorId: userId, body: text });
        setMessages((previous) => previous.map((message) => (message.id === optimistic.id ? saved : message)));
        setError(null);
      } catch (sendError) {
        setMessages((previous) => previous.filter((message) => message.id !== optimistic.id));
        setError(describeSupabaseError(sendError));
        throw sendError;
      }
    },
    [auth.displayName, auth.role, roomId, userId],
  );

  return { enabled, loading, error, messages, setMessages, send };
}

/** 1:1 개인톡 상대 — 우리 반 담임·이미 대화한 선생님 */
export function useDirectPeers(): { enabled: boolean; peers: DirectTeacher[] } {
  const auth = useAuth();
  const enabled = auth.serverMode && Boolean(auth.userId);
  const [peers, setPeers] = useState<DirectTeacher[]>([]);

  useEffect(() => {
    if (!enabled || !auth.userId) {
      setPeers([]);
      return undefined;
    }
    let alive = true;
    fetchDirectPeers(auth.classId, auth.userId)
      .then((rows) => {
        if (alive) setPeers(rows);
      })
      .catch(() => {
        if (alive) setPeers([]);
      });
    return () => {
      alive = false;
    };
  }, [enabled, auth.classId, auth.userId]);

  return { enabled, peers };
}

/** 특정 선생님과의 1:1 개인톡 — teacher가 null이면 비활성(샘플 대화 유지) */
export function useDirectChat(teacher: DirectTeacher | null): RoomChatValue {
  const auth = useAuth();
  const peerId = teacher?.id ?? null;
  const enabled = auth.serverMode && Boolean(peerId) && Boolean(auth.userId) && Boolean(auth.school?.id);
  const userId = auth.userId;
  const myName = auth.displayName ?? '나';
  const peerName = teacher?.name ?? '선생님';
  const schoolId = auth.school?.id ?? null;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled || !peerId || !userId) return;
    const current = ++requestId.current;
    try {
      const rows = await fetchDirectMessages({ peerId, myId: userId, peerName, myName });
      if (current !== requestId.current) return;
      setMessages(rows);
      setError(null);
    } catch (loadError) {
      if (current !== requestId.current) return;
      setError(describeSupabaseError(loadError));
    }
  }, [enabled, peerId, userId, myName, peerName]);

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
    if (!enabled || !peerId || !userId) return undefined;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const unsubscribe = subscribeToDirectMessages(peerId, userId, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void reload(), 120);
    });
    return () => {
      if (timer) clearTimeout(timer);
      unsubscribe();
    };
  }, [enabled, peerId, userId, reload]);

  const send = useCallback(
    async (text: string) => {
      if (!peerId || !userId || !schoolId) throw new Error('로그인과 학교 소속이 필요해요.');
      const optimistic: ChatMessage = {
        id: `local-${Date.now()}`,
        authorId: userId,
        authorName: myName,
        role: 'teacher',
        text,
        createdAt: new Date().toISOString().slice(11, 16),
        isMine: true,
      };
      setMessages((previous) => [...previous, optimistic]);
      try {
        const saved = await insertDirectMessage({
          peerId,
          myId: userId,
          peerName,
          myName,
          body: text,
          schoolId,
        });
        setMessages((previous) => previous.map((message) => (message.id === optimistic.id ? saved : message)));
        setError(null);
      } catch (sendError) {
        setMessages((previous) => previous.filter((message) => message.id !== optimistic.id));
        setError(describeSupabaseError(sendError));
        throw sendError;
      }
    },
    [myName, peerId, peerName, schoolId, userId],
  );

  return { enabled, loading, error, messages, setMessages, send };
}
