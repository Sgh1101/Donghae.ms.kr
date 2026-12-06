import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Glass from '../components/Glass';
import GradientBackdrop from '../components/GradientBackdrop';
import Pill, { type PillTone } from '../components/Pill';
import {
  classChatMemberCount,
  schoolProfile,
} from '../data/sample';
import {
  CHAT_ROOMS,
  DIRECT_TEACHERS,
  directRoomOf,
  type ChatRoom,
} from '../data/chatRooms';
import { isWithinOfficeHours, officeHoursNotice, useOfficeHours, useTeacherOfficeHours } from '../data/officeHours';
import { useKeyboardVisible } from '../utils/useKeyboardVisible';
import { useClassChat } from '../data/useClassChat';
import { useChatRoomDirectory, useDirectChat, useDirectPeers, useRoomChat } from '../data/useRoomChat';
import { useAuth } from '../state/AuthProvider';
import { describeSupabaseError } from '../lib/supabase';
import {
  glassMetrics,
  radius,
  spacing,
  tabBarSpace,
  touch,
  typography,
  useColors,
  type Palette,
} from '../theme';
import type { ChatMessage, ChatRole } from '../types';

/**
 * 반 톡 — 우리 반 학급 단톡
 *
 * Play 스토어 UGC 정책(AGENTS.md 8.1)에 맞춰 다음을 화면에서 바로 할 수 있어야 한다.
 *  - 신고: 메시지 메뉴 → 사유(스팸·광고 / 욕설·비방 / 개인정보 노출 / 기타) 선택
 *  - 차단: 작성자 단위로 즉시 숨김 + 숨긴 사실 안내, 해제 가능
 *  - 삭제: 관리자 모드(선생님·반장)에서 메시지 삭제
 * 서버 접수·24시간 내 검토는 Phase 3에서 붙는다. 지금은 화면 안 상태로 동작한다.
 *
 * 레이아웃은 카카오톡 단톡방을 기준으로 다듬었다 (색·재질은 앱의 Liquid Glass 톤 유지).
 *  - 날짜는 반투명 캡슐 알약, 같은 발신자의 연속 메시지는 아바타·이름 없이 4pt로 묶는다
 *  - 시간은 같은 분의 마지막 말풍선 옆에만, 안 읽은 인원 수는 그 위에 두 줄로 쌓는다
 *  - 말풍선을 길게 누르면 신고·차단·삭제 시트가 열린다 (⋯ 버튼 없음)
 *  - 말풍선 아래 ❤️ 반응 알약, @멘션은 파랑 강조
 *
 * 목록만 스크롤되고 제목·공지 배너·입력창은 고정되어야 해서
 * 공통 `Screen`(큰 제목 + 전체 스크롤) 대신 이 화면 전용 구조를 쓴다.
 */

/** 신고 사유 — 서버 접수 시 이 값을 코드로 보낸다 */
const REPORT_REASONS = ['스팸·광고', '욕설·비방', '개인정보 노출', '기타'] as const;
type ReportReason = (typeof REPORT_REASONS)[number];

const ROLE_BADGE: Record<ChatRole, { label: string; tone: PillTone } | null> = {
  teacher: { label: '선생님', tone: 'purple' },
  leader: { label: '반장', tone: 'blue' },
  student: null,
};

/** 반응 알약에서 고를 수 있는 이모지 (카톡 리액션처럼 하나만 눌러도 된다) */
const REACTION_EMOJIS = ['❤️', '👍', '😂', '🎉'] as const;

const WEEKDAY_LABEL = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'] as const;

/** 말풍선 모서리 (카톡: 꼬리 쪽만 6pt, 나머지 18pt) */
const BUBBLE_RADIUS = radius.bubble;
const BUBBLE_TAIL = radius.bubbleTail;
/** 아바타 지름 — 말풍선과 나란히 서는 크기 */
const AVATAR_SIZE = 34;

/** 메시지 메뉴 단계 — actions(신고·차단·삭제·반응) → reasons(신고 사유) */
type MenuStep = 'actions' | 'reasons';

function nowHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

/** '08:06' → '오전 8:06' / '13:19' → '오후 1:19' (카톡 표기) */
function formatChatTime(createdAt: string): string {
  const [hourText, minuteText] = createdAt.split(':');
  const hour = Number(hourText);
  if (!Number.isFinite(hour) || minuteText === undefined) return createdAt;
  const period = hour < 12 ? '오전' : '오후';
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${period} ${hour12}:${minuteText}`;
}

/** 날짜 구분 알약 — '2026년 12월 6일 일요일' */
function dayPillLabel(date: Date): string {
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일 ${WEEKDAY_LABEL[date.getDay()]}`;
}

/** '담임 선생님'·'반장'에 '님'을 붙일 때 '선생님님'이 되지 않게 한다 */
function withHonorific(name: string): string {
  return name.endsWith('님') ? name : `${name}님`;
}

export default function ChatScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  const styles = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const chat = useClassChat();
  const office = useOfficeHours();
  /** 서버 단톡방·1:1 개인톡 (0007) — 미로그인·미적용이면 비활성 */
  const directory = useChatRoomDirectory();
  const directPeers = useDirectPeers();

  /** 지금 보고 있는 방 — 'class'가 기본, 선생님 1:1은 'direct-<teacherId>' */
  const [activeRoomId, setActiveRoomId] = useState('class');
  /** 방별 대화 (서버에 없는 방은 화면 상태로만 유지) */
  const [threads, setThreads] = useState<Record<string, ChatMessage[]>>(() =>
    Object.fromEntries(CHAT_ROOMS.map((room) => [room.id, room.messages])),
  );
  const [teacherPickerOpen, setTeacherPickerOpen] = useState(false);

  /** 방 목록 — 서버에 연결됐으면 내가 참여한 방만, 미로그인 미리보기에서만 샘플 방을 쓴다 */
  const roomList: ChatRoom[] = useMemo(() => {
    const classRoom = CHAT_ROOMS[0];
    return [classRoom, ...(directory.enabled ? directory.rooms : CHAT_ROOMS.slice(1))];
  }, [directory.enabled, directory.rooms]);

  /** 개인톡 상대 — 서버 모드에서는 우리 반 담임·이미 대화한 선생님만 나온다 */
  const directTeachers = directory.enabled ? directPeers.peers : DIRECT_TEACHERS;

  const activeRoom: ChatRoom = useMemo(() => {
    const found = roomList.find((room) => room.id === activeRoomId);
    if (found) return found;
    const teacherId = activeRoomId.replace(/^direct-/, '');
    const teacher = directTeachers.find((item) => item.id === teacherId);
    return teacher ? directRoomOf(teacher) : roomList[0] ?? CHAT_ROOMS[0];
  }, [activeRoomId, roomList, directTeachers]);
  const isClassRoom = activeRoom.kind === 'class';
  const isDirectRoom = activeRoom.kind === 'direct';
  const isRoomRoom = !isClassRoom && !isDirectRoom;
  const activeTeacher = isDirectRoom ? activeRoom.teacher ?? null : null;

  /** 서버 단톡방·1:1 대화 훅 — 해당 방이 아니면 roomId/teacher가 null이라 비활성 */
  const roomChat = useRoomChat(isRoomRoom && activeRoom.serverBacked ? activeRoom.id : null);
  const directChat = useDirectChat(activeTeacher);

  /** 상대 선생님의 서버 상담 시간 (없으면 기기 기본값) */
  const teacherOffice = useTeacherOfficeHours(
    isDirectRoom && auth.serverMode ? activeTeacher?.id ?? null : null,
  );
  const directHours = isDirectRoom && teacherOffice.hours ? teacherOffice.hours : office.hours;
  const directOpenNow = isDirectRoom ? isWithinOfficeHours(directHours) : office.openNow;
  const directOutOfOffice = isDirectRoom ? officeHoursNotice(directHours) : null;

  /** 반 톡(기본방)이 서버와 연결되지 않았을 때는 샘플 대화가 threads['class']에 들어 있다. */
  const messages =
    isClassRoom && chat.enabled
      ? chat.messages
      : isDirectRoom && directChat.enabled
        ? directChat.messages
        : isRoomRoom && roomChat.enabled
          ? roomChat.messages
          : auth.serverMode
            ? [] // 로그인 상태에서는 샘플 대화를 대신 보여 주지 않는다
            : threads[activeRoom.id] ?? [];
  const setMessages = useCallback<React.Dispatch<React.SetStateAction<ChatMessage[]>>>(
    (updater) => {
      if (isClassRoom && chat.enabled) {
        chat.setMessages(updater);
        return;
      }
      if (isDirectRoom && directChat.enabled) {
        directChat.setMessages(updater);
        return;
      }
      if (isRoomRoom && roomChat.enabled) {
        roomChat.setMessages(updater);
        return;
      }
      setThreads((previous) => {
        const current = previous[activeRoom.id] ?? [];
        const next = typeof updater === 'function' ? updater(current) : updater;
        return { ...previous, [activeRoom.id]: next };
      });
    },
    [
      isClassRoom,
      chat.enabled,
      chat.setMessages,
      isDirectRoom,
      directChat.enabled,
      directChat.setMessages,
      isRoomRoom,
      roomChat.enabled,
      roomChat.setMessages,
      activeRoom.id,
    ],
  );
  const [draft, setDraft] = useState('');
  const [noticeExpanded, setNoticeExpanded] = useState(false);
  const [adminMode, setAdminMode] = useState(false);
  /**
   * 서버에 붙은 뒤에는 승인된 교사만 삭제 버튼을 본다.
   * 로그아웃 미리보기에서는 기존 데모 토글을 유지한다.
   */
  const canModerate =
    !auth.serverMode ||
    (auth.isApproved &&
      (auth.role === 'principal' ||
        auth.role === 'vice_principal' ||
        auth.role === 'homeroom_teacher' ||
        auth.role === 'subject_teacher'));
  const showAdminTools = canModerate && adminMode;
  /** 차단한 작성자 id 목록 — 이 작성자의 메시지는 목록에서 숨긴다 */
  const [blockedAuthors, setBlockedAuthors] = useState<string[]>([]);
  const [menuTarget, setMenuTarget] = useState<ChatMessage | null>(null);
  const [menuStep, setMenuStep] = useState<MenuStep>('actions');
  const [status, setStatus] = useState<string | null>(null);
  /** 검색 — 제목 옆 돋보기로 열고, 본문·작성자 이름으로 거른다 */
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  /** 반응 이모지를 고르는 중인 메시지 id */
  const [pickerFor, setPickerFor] = useState<string | null>(null);

  const listRef = useRef<FlatList<ChatMessage>>(null);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (statusTimer.current) clearTimeout(statusTimer.current);
    },
    [],
  );

  /** 결과 안내 문구 — 6초 뒤 사라진다 */
  const showStatus = useCallback((text: string) => {
    setStatus(text);
    if (statusTimer.current) clearTimeout(statusTimer.current);
    statusTimer.current = setTimeout(() => setStatus(null), 6000);
  }, []);

  /** 방 전환 — 검색·입력·차단 숨김을 방마다 초기화한다 */
  const openRoom = (roomId: string, room?: ChatRoom) => {
    if (room) {
      setThreads((previous) =>
        previous[room.id] ? previous : { ...previous, [room.id]: room.messages },
      );
    }
    setActiveRoomId(roomId);
    setDraft('');
    setQuery('');
    setSearchOpen(false);
    setStatus(null);
    setTeacherPickerOpen(false);
    setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 60);
  };

  // 서버 오류(권한·네트워크)는 대화 위 안내 문구로 보여 준다.
  useEffect(() => {
    if (chat.error) showStatus(chat.error);
  }, [chat.error, showStatus]);

  useEffect(() => {
    if (directChat.error) showStatus(directChat.error);
  }, [directChat.error, showStatus]);

  useEffect(() => {
    if (roomChat.error) showStatus(roomChat.error);
  }, [roomChat.error, showStatus]);

  useEffect(() => {
    if (directory.error) showStatus(directory.error);
  }, [directory.error, showStatus]);

  // 로그인(서버 모드)에서는 내가 실제로 속한 방·대화 상대만 연다.
  // 샘플 방·없는 상대가 선택된 채로 남아 있으면 반 톡으로 되돌린다 (PR #37).
  useEffect(() => {
    if (!auth.serverMode) return;
    const knownRoom = roomList.some((room) => room.id === activeRoomId);
    const knownDirect =
      activeRoomId.startsWith('direct-') &&
      directTeachers.some((teacher) => `direct-${teacher.id}` === activeRoomId);
    if (!knownRoom && !knownDirect) {
      setActiveRoomId('class');
      setTeacherPickerOpen(false);
    }
  }, [auth.serverMode, activeRoomId, roomList, directTeachers]);

  const trimmedQuery = query.trim();

  const visibleMessages = useMemo(
    () =>
      messages.filter((message) => {
        if (blockedAuthors.includes(message.authorId)) return false;
        if (!trimmedQuery) return true;
        return message.text.includes(trimmedQuery) || message.authorName.includes(trimmedQuery);
      }),
    [messages, blockedAuthors, trimmedQuery],
  );

  const canSend = draft.trim().length > 0;
  /** 로그아웃 미리보기에서는 샘플 방을, 로그인 상태에서는 내가 실제로 속한 방·대화 상대만 보여 준다. */
  const previewRooms = !auth.serverMode;
  const hasDirectPeers = previewRooms || directTeachers.length > 0;
  const showRoomBar = previewRooms || roomList.length > 1 || hasDirectPeers;

  /** 근무시간 외 1:1 메시지 — 자동 안내 말풍선을 잠시 뒤에 남긴다 */
  const appendAutoNoticeIfNeeded = () => {
    if (!isDirectRoom || !directOutOfOffice) return;
    const autoNotice = directOutOfOffice;
    setTimeout(() => {
      setMessages((previous) => [
        ...previous,
        {
          id: `auto-${Date.now()}`,
          authorId: 'system',
          authorName: '자동 안내',
          role: 'student',
          text: autoNotice,
          createdAt: nowHHMM(),
          unread: 0,
        },
      ]);
    }, 350);
    showStatus('근무시간 외라 자동 안내를 함께 남겼어요. 다음 근무시간에 확인 후 답변드려요.');
  };

  const handleSend = () => {
    const text = draft.trim();
    if (!text) return;
    // 서버 모드에서도 반 톡·단톡방·1:1 각각의 서버 훅으로 보낸다.
    // (샘플 대화로만 남기는 미리보기와 달리, 로그인 상태에서는 실제 방에만 쓴다)
    if (isClassRoom && chat.enabled) {
      // 서버 모드: 보낸 즉시 말풍선을 그리고, 저장 실패하면 훅이 되돌린다.
      void chat.send(text).catch((error) => showStatus(describeSupabaseError(error)));
    } else if (isDirectRoom && directChat.enabled) {
      void directChat.send(text).catch((error) => showStatus(describeSupabaseError(error)));
      appendAutoNoticeIfNeeded();
    } else if (isRoomRoom && roomChat.enabled) {
      void roomChat.send(text).catch((error) => showStatus(describeSupabaseError(error)));
    } else if (auth.serverMode) {
      showStatus(
        isDirectRoom || isRoomRoom
          ? '이 방은 아직 서버에 연결되지 않았어요. 잠시 뒤에 다시 시도해 주세요.'
          : '승인된 반에 들어간 뒤에 메시지를 보낼 수 있어요.',
      );
      return;
    } else {
      const sentAt = nowHHMM();
      setMessages((prev) => [
        ...prev,
        {
          id: `local-${Date.now()}`,
          authorId: 'u-me',
          authorName: '나',
          role: 'student',
          text,
          createdAt: sentAt,
          isMine: true,
          // 방금 보낸 메시지는 나를 뺀 인원이 아직 읽지 않았다
          unread: isClassRoom ? Math.max(classChatMemberCount - 1, 1) : 1,
        },
      ]);

      // 선생님 1:1 개인톡이 근무시간 외면 자동 안내를 바로 남긴다.
      if (isDirectRoom && directOutOfOffice) {
        const autoNotice = directOutOfOffice;
        setTimeout(() => {
          setMessages((prev) => [
            ...prev,
            {
              id: `auto-${Date.now()}`,
              authorId: 'system',
              authorName: '자동 안내',
              role: 'student',
              text: autoNotice,
              createdAt: nowHHMM(),
              unread: 0,
            },
          ]);
        }, 350);
        showStatus('근무시간 외라 자동 안내를 함께 남겼어요. 다음 근무시간에 확인 후 답변드려요.');
      }
    }
    setDraft('');
    setQuery('');
    // 보낸 메시지가 목록에 그려진 다음 맨 아래로 이동
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
  };

  const closeMenu = () => {
    setMenuTarget(null);
    setMenuStep('actions');
  };

  const openMenu = (message: ChatMessage) => {
    setPickerFor(null);
    setMenuTarget(message);
    setMenuStep('actions');
  };

  /** 반응 알약 토글 — 내가 누른 반응이면 취소, 아니면 +1 */
  const toggleReaction = useCallback((id: string, emoji: string) => {
    setMessages((prev) =>
      prev.map((message) => {
        if (message.id !== id) return message;
        const list = message.reactions ? [...message.reactions] : [];
        const index = list.findIndex((reaction) => reaction.emoji === emoji);
        if (index === -1) {
          return { ...message, reactions: [...list, { emoji, count: 1, mine: true }] };
        }
        const current = list[index];
        if (current.mine) {
          const count = current.count - 1;
          if (count <= 0) {
            list.splice(index, 1);
            return { ...message, reactions: list };
          }
          list[index] = { ...current, count, mine: false };
        } else {
          list[index] = { ...current, count: current.count + 1, mine: true };
        }
        return { ...message, reactions: list };
      }),
    );
  }, []);

  const handleReport = (reason: ReportReason) => {
    const target = menuTarget;
    if (!target) return;
    closeMenu();
    if (chat.enabled) {
      void chat
        .report(target.id, reason)
        .then(() =>
          showStatus(
            `${withHonorific(target.authorName)}의 메시지를 '${reason}' 사유로 신고했어요. 운영자가 24시간 안에 검토합니다.`,
          ),
        )
        .catch((error) => showStatus(describeSupabaseError(error)));
      return;
    }
    showStatus(
      `${withHonorific(target.authorName)}의 메시지를 '${reason}' 사유로 신고했어요. 데모에서는 이 기기에만 기록되고 운영자에게 전달되지 않습니다.`,
    );
  };

  const handleBlock = () => {
    const target = menuTarget;
    if (!target) return;
    closeMenu();
    setBlockedAuthors((prev) => (prev.includes(target.authorId) ? prev : [...prev, target.authorId]));
    if (chat.enabled) {
      void chat
        .block(target.authorId)
        .then(() => showStatus(`${withHonorific(target.authorName)}을 차단했어요. 서버에 저장되어 다음에도 보이지 않습니다.`))
        .catch((error) => showStatus(describeSupabaseError(error)));
      return;
    }
    showStatus(`${withHonorific(target.authorName)}을 차단했어요. 이 사용자의 메시지는 더 이상 보이지 않습니다.`);
  };

  const handleDelete = () => {
    const target = menuTarget;
    if (!target) return;
    closeMenu();
    if (!canModerate) {
      showStatus('메시지 삭제는 담당 선생님만 할 수 있어요.');
      return;
    }
    if (chat.enabled) {
      void chat
        .remove(target.id)
        .then(() => showStatus('메시지를 삭제했어요. (관리자 모드)'))
        .catch((error) => showStatus(describeSupabaseError(error)));
      return;
    }
    setMessages((prev) => prev.filter((message) => message.id !== target.id));
    showStatus('메시지를 삭제했어요. (관리자 모드)');
  };

  /** 시트에서 '반응 남기기' → 이모지 고르개를 그 메시지 아래에 펼친다 */
  const startReaction = () => {
    const target = menuTarget;
    if (!target) return;
    closeMenu();
    setPickerFor(target.id);
  };

  const renderMessage = ({ item, index }: { item: ChatMessage; index: number }) => {
    const isMine = Boolean(item.isMine);
    const badge = ROLE_BADGE[item.role];
    const previous = visibleMessages[index - 1];
    const next = visibleMessages[index + 1];
    // 같은 발신자가 연속으로 보냈으면 첫 말풍선에만 이름·아바타를 붙인다
    const firstInGroup = !previous || previous.authorId !== item.authorId;
    const lastInGroup = !next || next.authorId !== item.authorId;
    // 카톡처럼 같은 분(minute)의 마지막 말풍선 옆에만 시간을 붙인다
    const showTime = lastInGroup || next.createdAt !== item.createdAt;
    // 내 메시지 메뉴는 관리자 모드에서만 (삭제·반응용)
    const canMenu = !isMine || showAdminTools;
    const unread = item.unread !== undefined && item.unread > 0 ? item.unread : 0;

    /** 말풍선 모서리 — 꼬리 쪽만 6pt */
    const corners = isMine
      ? {
          borderTopLeftRadius: BUBBLE_RADIUS,
          borderTopRightRadius: firstInGroup ? BUBBLE_TAIL : BUBBLE_RADIUS,
          borderBottomLeftRadius: BUBBLE_RADIUS,
          borderBottomRightRadius: BUBBLE_RADIUS,
        }
      : {
          borderTopLeftRadius: firstInGroup ? BUBBLE_TAIL : BUBBLE_RADIUS,
          borderTopRightRadius: BUBBLE_RADIUS,
          borderBottomLeftRadius: BUBBLE_RADIUS,
          borderBottomRightRadius: BUBBLE_RADIUS,
        };

    /** 시간·안 읽음 수 — 말풍선 바닥선에 나란히, 두 줄로 쌓는다 */
    const metaStack = (
      <View style={styles.metaStack}>
        {unread > 0 ? (
          <Text style={styles.unreadText} accessibilityLabel={`안 읽은 사람 ${unread}명`}>
            {unread}
          </Text>
        ) : null}
        {showTime ? <Text style={styles.timeText}>{formatChatTime(item.createdAt)}</Text> : null}
      </View>
    );

    const hasReactions = Boolean(item.reactions && item.reactions.length > 0);
    const pickerOpen = pickerFor === item.id;

    return (
      <View
        style={[
          styles.messageRow,
          isMine && styles.messageRowMine,
          { marginBottom: lastInGroup ? spacing.sm : 4 },
        ]}
      >
        {!isMine ? (
          firstInGroup ? (
            <View style={[styles.avatar, badge ? styles.avatarStaff : null]}>
              <Text style={[styles.avatarText, badge ? styles.avatarTextStaff : null]}>
                {item.authorName.slice(0, 1)}
              </Text>
            </View>
          ) : (
            <View style={styles.avatarSpacer} />
          )
        ) : null}

        <View style={[styles.bubbleColumn, isMine && styles.bubbleColumnMine]}>
          {!isMine && firstInGroup ? (
            <View style={styles.senderRow}>
              <Text style={styles.senderName}>{item.authorName}</Text>
              {badge ? <Pill label={badge.label} tone={badge.tone} /> : null}
            </View>
          ) : null}

          <View style={[styles.bubbleLine, isMine && styles.bubbleLineMine]}>
            {isMine ? metaStack : null}

            <Pressable
              onLongPress={() => openMenu(item)}
              delayLongPress={320}
              disabled={!canMenu}
              accessibilityRole="button"
              accessibilityLabel={`${item.authorName}의 메시지: ${item.text}`}
              accessibilityHint={canMenu ? '길게 누르면 신고·차단 메뉴가 열립니다' : undefined}
              accessibilityActions={canMenu ? [{ name: 'menu', label: '메시지 메뉴 열기' }] : undefined}
              onAccessibilityAction={(event) => {
                if (event.nativeEvent.actionName === 'menu') openMenu(item);
              }}
              style={({ pressed }) => [
                styles.bubble,
                corners,
                isMine ? styles.bubbleMine : styles.bubbleOther,
                pressed && canMenu && styles.bubblePressed,
              ]}
            >
              {isMine ? (
                <LinearGradient
                  colors={c.bubble}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={StyleSheet.absoluteFill}
                />
              ) : null}
              <Text style={[styles.bubbleText, isMine && styles.bubbleTextMine]}>
                {renderMentionText(item, isMine, styles)}
              </Text>
            </Pressable>

            {!isMine ? metaStack : null}
          </View>

          {hasReactions || pickerOpen ? (
            <View style={[styles.reactionRow, isMine && styles.reactionRowMine]}>
              {item.reactions?.map((reaction) => (
                <Pressable
                  key={reaction.emoji}
                  onPress={() => toggleReaction(item.id, reaction.emoji)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: Boolean(reaction.mine) }}
                  accessibilityLabel={`${reaction.emoji} 반응 ${reaction.count}개${reaction.mine ? ', 내가 눌렀어요' : ''}`}
                  style={({ pressed }) => [
                    styles.reactionPill,
                    reaction.mine && styles.reactionPillMine,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.reactionEmoji}>{reaction.emoji}</Text>
                  <Text style={[styles.reactionCount, reaction.mine && styles.reactionCountMine]}>
                    {reaction.count}
                  </Text>
                </Pressable>
              ))}

              {pickerOpen ? (
                <View style={styles.reactionPicker}>
                  {REACTION_EMOJIS.map((emoji) => (
                    <Pressable
                      key={emoji}
                      onPress={() => {
                        toggleReaction(item.id, emoji);
                        setPickerFor(null);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`${emoji} 반응 남기기`}
                      style={({ pressed }) => [styles.reactionPickerItem, pressed && styles.pressed]}
                    >
                      <Text style={styles.reactionEmoji}>{emoji}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <Pressable
                  onPress={() => setPickerFor(item.id)}
                  accessibilityRole="button"
                  accessibilityLabel={`${item.authorName}의 메시지에 반응 남기기`}
                  style={({ pressed }) => [styles.reactionAdd, pressed && styles.pressed]}
                >
                  <Ionicons name="add" size={14} color={c.secondaryText} />
                </Pressable>
              )}
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.root}>
      <GradientBackdrop />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* 큰 제목 + 검색·관리자 아이콘 */}
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.headerText}>
            <Text style={styles.title} accessibilityRole="header">
              {isClassRoom ? '반 톡' : activeRoom.name}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {isClassRoom
                ? chat.enabled
                  ? `${auth.classLabel ?? '내 반'} · 실시간 연결`
                  : `${schoolProfile.classLabel} · ${classChatMemberCount}명`
                : isDirectRoom
                  ? `${activeRoom.teacher?.subject ?? ''} · ${directOpenNow ? '상담 가능' : '근무시간 외'} ${directHours.start}~${directHours.end}`
                  : `${activeRoom.description} · ${activeRoom.memberCount}명`}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                setSearchOpen((prev) => !prev);
                setQuery('');
              }}
              accessibilityRole="button"
              accessibilityLabel="대화 검색"
              accessibilityState={{ expanded: searchOpen }}
              hitSlop={6}
              style={({ pressed }) => [
                styles.iconButton,
                searchOpen && styles.iconButtonOn,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="search" size={18} color={searchOpen ? c.blueOnSoft : c.secondaryText} />
            </Pressable>
            {canModerate ? (
              <Pressable
                onPress={() => setAdminMode((prev) => !prev)}
                accessibilityRole="switch"
                accessibilityState={{ checked: adminMode }}
                accessibilityLabel="관리자 모드 (담당 선생님 메시지 삭제)"
                hitSlop={6}
                style={({ pressed }) => [
                  styles.iconButton,
                  adminMode && styles.iconButtonOn,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={adminMode ? 'shield-checkmark' : 'shield-outline'}
                  size={18}
                  color={adminMode ? c.blueOnSoft : c.secondaryText}
                />
              </Pressable>
            ) : null}
          </View>
        </View>

        {/* 방 전환 바 — 미리보기(샘플 방) 또는 내가 실제로 속한 방·개인톡 상대가 있을 때 */}
        {showRoomBar ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.roomScroll}
          contentContainerStyle={styles.roomBar}
          accessibilityLabel="대화방 선택"
        >
          {roomList.map((room) => {
            const selected = room.id === activeRoom.id;
            return (
              <Pressable
                key={room.id}
                onPress={() => openRoom(room.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={`${room.name} 방으로 이동`}
                style={({ pressed }) => [
                  styles.roomChip,
                  selected && styles.roomChipOn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.roomChipText, selected && styles.roomChipTextOn]}>
                  {room.shortName}
                </Text>
              </Pressable>
            );
          })}
          {hasDirectPeers ? (
          <Pressable
            onPress={() => setTeacherPickerOpen(true)}
            accessibilityRole="tab"
            accessibilityState={{ selected: isDirectRoom }}
            accessibilityLabel="선생님 1:1 개인톡 열기"
            style={({ pressed }) => [
              styles.roomChip,
              isDirectRoom && styles.roomChipOn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name="person-circle-outline"
              size={14}
              color={isDirectRoom ? c.blueOnSoft : c.secondaryText}
            />
            <Text style={[styles.roomChipText, isDirectRoom && styles.roomChipTextOn]}>
              개인톡
            </Text>
          </Pressable>
          ) : null}
        </ScrollView>
        ) : null}

        {/* 검색창 — 돋보기를 누르면 제목 아래로 슬림하게 내려온다 */}
        {searchOpen ? (
          <View style={styles.searchRow}>
            <Glass style={styles.searchGlass} cornerRadius={radius.md} intensity={22} padded={false}>
              <View style={styles.searchInner}>
                <Ionicons name="search" size={16} color={c.secondaryText} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="본문·이름으로 검색"
                  placeholderTextColor={c.secondaryText}
                  autoFocus
                  maxLength={40}
                  accessibilityLabel="대화 검색어"
                  style={styles.searchInput}
                />
                {query ? (
                  <Pressable
                    onPress={() => setQuery('')}
                    accessibilityRole="button"
                    accessibilityLabel="검색어 지우기"
                    hitSlop={touch.hitSlop}
                  >
                    <Ionicons name="close-circle" size={16} color={c.tertiaryText} />
                  </Pressable>
                ) : null}
              </View>
            </Glass>
          </View>
        ) : null}

        {/* 상단 고정 공지 배너 — 방에 공지가 있을 때만 (탭하면 펼치기/접기) */}
        {previewRooms && activeRoom.notice ? (
          <Glass
            style={styles.notice}
            cornerRadius={radius.md}
            intensity={15}
            veil={c.noticeGlass}
            padded={false}
          >
            <Pressable
              onPress={() => setNoticeExpanded((prev) => !prev)}
              accessibilityRole="button"
              accessibilityState={{ expanded: noticeExpanded }}
              accessibilityLabel={`${activeRoom.name} 공지: ${activeRoom.notice.text}`}
              style={({ pressed }) => [styles.noticeInner, pressed && styles.pressed]}
            >
              <Ionicons name="megaphone" size={16} color={c.orangeOnSoft} />
              <Text style={styles.noticeText} numberOfLines={noticeExpanded ? undefined : 1}>
                {activeRoom.notice.text}
              </Text>
              <Ionicons
                name={noticeExpanded ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={c.orangeOnSoft}
              />
            </Pressable>
          </Glass>
        ) : null}

        <FlatList
          ref={listRef}
          data={visibleMessages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            <View>
              <View style={styles.dayPillWrap}>
                <View style={styles.dayPill}>
                  <Text style={styles.dayPillText}>{dayPillLabel(new Date())}</Text>
                </View>
              </View>
              <Text style={styles.hintText}>메시지를 길게 누르면 신고·차단할 수 있어요</Text>
            </View>
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {trimmedQuery
                ? '검색 결과가 없어요.'
                : auth.serverMode
                  ? '아직 반 톡 메시지가 없어요.'
                  : '차단한 사용자의 메시지만 남아 있어요. 아래에서 차단을 해제할 수 있습니다.'}
            </Text>
          }
        />

        {/* 차단 안내 — 숨긴 사실과 해제 경로를 항상 보여 준다 */}
        {blockedAuthors.length > 0 ? (
          <View style={styles.blockedBar}>
            <Ionicons name="ban-outline" size={14} color={c.secondaryText} />
            <Text style={styles.blockedText}>차단한 사용자 {blockedAuthors.length}명의 메시지 숨김</Text>
            <Pressable
              onPress={() => {
                setBlockedAuthors([]);
                showStatus('차단을 모두 해제했어요.');
              }}
              accessibilityRole="button"
              accessibilityLabel="차단 해제"
              hitSlop={touch.hitSlop}
              style={({ pressed }) => [styles.blockedAction, pressed && styles.pressed]}
            >
              <Text style={styles.blockedActionText}>해제</Text>
            </Pressable>
          </View>
        ) : null}

        {/* 동작 결과 안내 (신고 접수·차단·삭제) */}
        {status ? (
          <View style={styles.statusBar} accessibilityLiveRegion="polite">
            <Text style={styles.statusText}>{status}</Text>
            <Pressable
              onPress={() => setStatus(null)}
              accessibilityRole="button"
              accessibilityLabel="안내 닫기"
              hitSlop={touch.hitSlop}
              style={styles.statusClose}
            >
              <Ionicons name="close" size={16} color={c.secondaryText} />
            </Pressable>
          </View>
        ) : null}

        {/* 선생님 근무시간 안내 — 1:1 개인톡에서 근무시간 외에만 보여 준다 */}
        {isDirectRoom && directOutOfOffice ? (
          <View style={styles.officeBanner} accessibilityLiveRegion="polite">
            <Ionicons name="moon-outline" size={16} color={c.orangeOnSoft} />
            <View style={styles.officeBannerText}>
              <Text style={styles.officeBannerTitle}>근무시간 외</Text>
              <Text style={styles.officeBannerBody}>{directOutOfOffice}</Text>
            </View>
          </View>
        ) : null}

        {/* 입력창 + 전송 — 1줄 44pt 유리 알약, 탭바 바로 위에 뜬다 (키보드가 열리면 탭바 자리만큼 띄우지 않는다) */}
        <View
          style={[
            styles.inputBar,
            { paddingBottom: keyboardVisible ? spacing.sm : tabBarSpace(insets.bottom) + spacing.sm },
          ]}
        >
          <Glass
            style={styles.inputGlass}
            cornerRadius={radius.pill}
            intensity={30}
            padded={false}
          >
            <View style={styles.inputRow}>
              <TextInput
                value={draft}
                onChangeText={setDraft}
                placeholder="메시지 입력"
                placeholderTextColor={c.secondaryText}
                multiline={false}
                numberOfLines={1}
                maxLength={500}
                returnKeyType="send"
                submitBehavior="submit"
                onSubmitEditing={handleSend}
                accessibilityLabel="메시지 입력"
                style={styles.input}
              />
            </View>
          </Glass>
          <Pressable
            onPress={handleSend}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="메시지 보내기"
            accessibilityState={{ disabled: !canSend }}
            hitSlop={4}
            style={({ pressed }) => [styles.sendButton, pressed && canSend && styles.pressed]}
          >
            <LinearGradient
              colors={canSend ? c.bubble : (['#C7C7CC', '#AEAEB2'] as const)}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.sendButtonGradient}
            >
              <Ionicons name="arrow-up" size={19} color={c.white} />
            </LinearGradient>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* 선생님 1:1 개인톡 고르기 — 선생님을 고르면 그 선생님과의 방으로 이동 */}
      <Modal
        visible={hasDirectPeers && teacherPickerOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setTeacherPickerOpen(false)}
      >
        <Pressable
          style={styles.overlay}
          onPress={() => setTeacherPickerOpen(false)}
          accessibilityRole="button"
          accessibilityLabel="선생님 1:1 닫기"
        >
          <Pressable
            style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}
            onPress={() => undefined}
          >
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>선생님 1:1 개인톡</Text>
            <Text style={styles.sheetCaption}>
              상담 가능 시간 {directHours.start}~{directHours.end} · 근무시간 외에는 자동 안내를 남겨요.
            </Text>
            {directTeachers.length === 0 ? (
              <Text style={styles.pickerNote}>
                담임 선생님이 배정되고 반 소속이 승인되면 개인톡을 열 수 있어요.
              </Text>
            ) : null}
            {directTeachers.map((teacher) => {
              const roomId = `direct-${teacher.id}`;
              const selected = activeRoom.id === roomId;
              return (
                <Pressable
                  key={teacher.id}
                  onPress={() => openRoom(roomId, directRoomOf(teacher))}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${teacher.name} 1:1 개인톡 열기, ${teacher.subject}`}
                  style={({ pressed }) => [styles.teacherRow, pressed && styles.pressed]}
                >
                  <View style={styles.teacherAvatar}>
                    <Text style={styles.teacherAvatarText}>{teacher.name.slice(0, 1)}</Text>
                  </View>
                  <View style={styles.teacherText}>
                    <Text style={styles.teacherName}>{teacher.name}</Text>
                    <Text style={styles.teacherSub}>{teacher.subject}</Text>
                  </View>
                  {selected ? <Pill label="열림" tone="blue" /> : null}
                  <Ionicons name="chevron-forward" size={16} color={c.tertiaryText} />
                </Pressable>
              );
            })}
            <Text style={styles.pickerNote}>
              개인톡은 선생님과 나만 볼 수 있고, 근무시간 외 메시지는 다음 근무시간에 확인해요.
            </Text>
          </Pressable>
        </Pressable>
      </Modal>

      {/* 메시지 메뉴 (반응·신고·차단·삭제) — 화면 아래에서 올라오는 시트 */}
      <Modal
        visible={menuTarget !== null}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={closeMenu}
      >
        <Pressable
          style={styles.overlay}
          onPress={closeMenu}
          accessibilityRole="button"
          accessibilityLabel="메뉴 닫기"
        >
          <Pressable
            style={[styles.sheet, { paddingBottom: insets.bottom + spacing.md }]}
            onPress={() => undefined}
          >
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>
              {menuStep === 'actions'
                ? `${menuTarget?.authorName ?? ''} 메시지`
                : '신고 사유 선택'}
            </Text>
            {menuStep === 'reasons' ? (
              <Text style={styles.sheetCaption}>
                {chat.enabled
                  ? '신고는 운영자에게 전달되고, 24시간 안에 검토합니다.'
                  : '데모에서는 신고가 이 기기에만 남고 운영자에게 전달되지 않습니다. 서버 연동 후 24시간 검토를 연결합니다.'}
              </Text>
            ) : (
              <Text style={styles.sheetCaption} numberOfLines={2}>
                {menuTarget?.text ?? ''}
              </Text>
            )}

            {menuStep === 'actions' ? (
              <>
                <SheetRow
                  icon="heart-outline"
                  label="반응 남기기"
                  onPress={startReaction}
                  c={c}
                />
                <SheetRow
                  icon="flag-outline"
                  label="신고하기"
                  onPress={() => setMenuStep('reasons')}
                  c={c}
                />
                <SheetRow icon="ban-outline" label="이 사용자 차단" onPress={handleBlock} c={c} />
                {showAdminTools ? (
                  <SheetRow
                    icon="trash-outline"
                    label="메시지 삭제 (관리자)"
                    tone={c.red}
                    onPress={handleDelete}
                    c={c}
                  />
                ) : null}
              </>
            ) : (
              REPORT_REASONS.map((reason) => (
                <SheetRow
                  key={reason}
                  icon="ellipse-outline"
                  label={reason}
                  onPress={() => handleReport(reason)}
                  c={c}
                />
              ))
            )}

            <Pressable
              onPress={closeMenu}
              accessibilityRole="button"
              accessibilityLabel="취소"
              style={({ pressed }) => [styles.sheetCancel, pressed && styles.pressed]}
            >
              <Text style={styles.sheetCancelText}>취소</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/**
 * 본문 안의 `@이름`을 파란색으로 강조한다.
 * 이름을 문자열로 찾지 않고 `mentions` 목록과 정확히 맞춰 자르므로
 * '서연아' 같은 조사·호칭이 붙어도 엉뚱한 글자가 파랗게 되지 않는다.
 */
function renderMentionText(
  item: ChatMessage,
  isMine: boolean,
  styles: ReturnType<typeof createStyles>,
): React.ReactNode {
  const mentions = item.mentions ?? [];
  if (mentions.length === 0) return item.text;

  const tokens = mentions.map((name) => `@${name}`);
  const pieces: { text: string; mention: boolean }[] = [];
  let rest = item.text;

  while (rest.length > 0) {
    let foundIndex = -1;
    let foundToken = '';
    for (const token of tokens) {
      const index = rest.indexOf(token);
      if (index !== -1 && (foundIndex === -1 || index < foundIndex)) {
        foundIndex = index;
        foundToken = token;
      }
    }
    if (foundIndex === -1) {
      pieces.push({ text: rest, mention: false });
      break;
    }
    if (foundIndex > 0) pieces.push({ text: rest.slice(0, foundIndex), mention: false });
    pieces.push({ text: foundToken, mention: true });
    rest = rest.slice(foundIndex + foundToken.length);
  }

  return pieces.map((piece, index) =>
    piece.mention ? (
      <Text key={index} style={isMine ? styles.mentionMine : styles.mention}>
        {piece.text}
      </Text>
    ) : (
      <React.Fragment key={index}>{piece.text}</React.Fragment>
    ),
  );
}

/** 메뉴 시트의 한 줄 — 최소 44pt 터치 영역 */
function SheetRow({
  icon,
  label,
  onPress,
  c,
  tone,
}: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  label: string;
  onPress: () => void;
  c: Palette;
  tone?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        sheetRowStyles.row,
        { borderTopColor: c.separator },
        pressed && { backgroundColor: c.cardPressed },
      ]}
    >
      <Ionicons name={icon} size={20} color={tone ?? c.blue} />
      <Text style={[sheetRowStyles.label, { color: tone ?? c.text }]}>{label}</Text>
    </Pressable>
  );
}

const sheetRowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s12,
    minHeight: touch.min,
    paddingVertical: spacing.s12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  label: {
    ...typography.body,
    fontWeight: '600',
  },
});

function createStyles(c: Palette) {
  return StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: c.backdrop[0],
    },
    flex: {
      flex: 1,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingHorizontal: spacing.gutter,
      paddingBottom: spacing.sm,
    },
    headerText: {
      flex: 1,
    },
    title: {
      ...typography.largeTitle,
      color: c.text,
    },
    subtitle: {
      ...typography.subhead,
      color: c.secondaryText,
      marginTop: 2,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 2,
    },
    iconButton: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.inputFill,
    },
    iconButtonOn: {
      backgroundColor: c.blueSoft,
    },
    pressed: {
      opacity: 0.7,
    },

    /* 검색 */
    searchRow: {
      paddingHorizontal: spacing.gutter,
      paddingBottom: spacing.sm,
    },
    searchGlass: {
      width: '100%',
    },
    searchInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 40,
      paddingHorizontal: spacing.s12,
    },
    searchInput: {
      flex: 1,
      height: 40,
      paddingVertical: 0,
      // 웹은 포커스 시 기본 검은 outline을 그린다 — 유리 입력창에는 어울리지 않는다
      outlineWidth: 0,
      ...typography.subhead,
      color: c.text,
    },

    /* 방 전환 바 — 가로 스크롤 칩 (높이를 고정해 목록을 밀어내지 않게) */
    roomScroll: {
      flexGrow: 0,
      flexShrink: 0,
      height: 44,
      marginBottom: spacing.sm,
    },
    roomBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.gutter,
    },
    roomChip: {
      minHeight: 32,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: spacing.s12,
      borderRadius: radius.pill,
      backgroundColor: c.inputFill,
      borderWidth: 1,
      borderColor: 'transparent',
    },
    roomChipOn: {
      backgroundColor: c.blueSoft,
      borderColor: c.blue,
    },
    roomChipText: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.secondaryText,
    },
    roomChipTextOn: {
      color: c.blueOnSoft,
    },

    /* 선생님 근무시간 안내 — 입력창 바로 위 */
    officeBanner: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      marginHorizontal: spacing.gutter,
      marginTop: spacing.xs,
      paddingHorizontal: spacing.s12,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: c.orangeSoft,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.orange,
    },
    officeBannerText: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    officeBannerTitle: {
      ...typography.caption,
      fontWeight: '700',
      color: c.orangeOnSoft,
    },
    officeBannerBody: {
      ...typography.footnote,
      color: c.orangeOnSoft,
      lineHeight: 18,
    },

    /* 선생님 1:1 고르기 */
    teacherRow: {
      minHeight: touch.min,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s12,
      paddingVertical: spacing.s12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    teacherAvatar: {
      width: 36,
      height: 36,
      borderRadius: radius.pill,
      backgroundColor: c.purpleSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    teacherAvatarText: {
      ...typography.footnote,
      fontWeight: '700',
      color: c.purpleOnSoft,
    },
    teacherText: {
      flex: 1,
      minWidth: 0,
      gap: 1,
    },
    teacherName: {
      ...typography.body,
      fontWeight: '600',
      color: c.text,
    },
    teacherSub: {
      ...typography.footnote,
      color: c.secondaryText,
    },
    pickerNote: {
      ...typography.caption,
      color: c.secondaryText,
      marginTop: spacing.s12,
      lineHeight: 17,
    },

    /* 상단 고정 공지 (색을 얹은 유리) */
    notice: {
      marginHorizontal: spacing.gutter,
      marginBottom: spacing.sm,
    },
    noticeInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.s12,
      paddingVertical: spacing.s12,
    },
    noticeText: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.orangeOnSoft,
      flex: 1,
      lineHeight: 18,
    },

    /* 메시지 목록 */
    list: {
      flex: 1,
    },
    listContent: {
      paddingHorizontal: spacing.gutter,
      paddingTop: 0,
      paddingBottom: spacing.sm,
      flexGrow: 1,
      // 대화가 적은 방(새 1:1 등)에서는 말풍선을 입력창 위로 붙인다
      justifyContent: 'flex-end',
    },
    dayPillWrap: {
      alignItems: 'center',
      marginTop: 2,
      marginBottom: 6,
    },
    /** 날짜 구분 — 반투명 캡슐 알약 */
    dayPill: {
      paddingHorizontal: 14,
      paddingVertical: 5,
      borderRadius: 14,
      backgroundColor: c.chatDayPill,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.glassBorder,
      overflow: 'hidden',
    },
    dayPillText: {
      ...typography.caption,
      fontWeight: '600',
      color: c.secondaryText,
    },
    hintText: {
      ...typography.caption2,
      color: c.tertiaryText,
      textAlign: 'center',
      marginBottom: spacing.s12,
    },
    messageRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    messageRowMine: {
      justifyContent: 'flex-end',
    },
    avatar: {
      width: AVATAR_SIZE,
      height: AVATAR_SIZE,
      borderRadius: AVATAR_SIZE / 2,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 20,
    },
    avatarStaff: {
      backgroundColor: c.blueSoft,
    },
    avatarText: {
      ...typography.footnote,
      fontWeight: '700',
      color: c.secondaryText,
    },
    avatarTextStaff: {
      color: c.blueOnSoft,
    },
    avatarSpacer: {
      width: AVATAR_SIZE,
    },
    bubbleColumn: {
      flex: 1,
      alignItems: 'flex-start',
    },
    bubbleColumnMine: {
      alignItems: 'flex-end',
    },
    senderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginBottom: 3,
      marginLeft: 2,
    },
    senderName: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.text,
    },
    bubbleLine: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: 4,
      width: '100%',
    },
    bubbleLineMine: {
      justifyContent: 'flex-end',
    },
    bubble: {
      maxWidth: '74%',
      paddingHorizontal: 13,
      paddingVertical: 9,
      overflow: 'hidden',
    },
    bubbleOther: {
      backgroundColor: c.glass,
      borderColor: c.glassBorder,
      borderWidth: glassMetrics.borderWidth,
    },
    /** 내 말풍선 — iOS 블루 그라데이션으로 입체감 */
    bubbleMine: {
      shadowColor: c.blue,
      shadowOpacity: 0.28,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    bubblePressed: {
      opacity: 0.88,
    },
    bubbleText: {
      ...typography.body,
      lineHeight: 22,
      color: c.text,
    },
    bubbleTextMine: {
      color: c.white,
    },
    mention: {
      color: c.blue,
      fontWeight: '600',
    },
    mentionMine: {
      color: c.white,
      fontWeight: '700',
      textDecorationLine: 'underline',
    },
    /** 안 읽음 수 + 시각 2줄 스택 */
    metaStack: {
      alignItems: 'flex-end',
      justifyContent: 'flex-end',
      marginBottom: 1,
      minWidth: 22,
    },
    unreadText: {
      ...typography.caption2,
      fontWeight: '700',
      color: c.chatUnread,
      marginBottom: 1,
    },
    timeText: {
      ...typography.caption2,
      color: c.secondaryText,
    },

    /* 반응 */
    reactionRow: {
      flexDirection: 'row',
      alignItems: 'center',
      flexWrap: 'wrap',
      gap: 4,
      marginTop: 4,
      marginLeft: 2,
      maxWidth: '80%',
    },
    reactionRowMine: {
      marginLeft: 0,
      marginRight: 2,
      justifyContent: 'flex-end',
    },
    reactionPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 3,
      height: 26,
      paddingHorizontal: 8,
      borderRadius: 13,
      backgroundColor: c.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.separator,
    },
    reactionPillMine: {
      backgroundColor: c.blueSoft,
      borderColor: c.blue,
    },
    reactionEmoji: {
      fontSize: 12,
      lineHeight: 15,
    },
    reactionCount: {
      ...typography.caption2,
      fontWeight: '700',
      color: c.secondaryText,
    },
    reactionCountMine: {
      color: c.blueOnSoft,
    },
    reactionAdd: {
      width: 26,
      height: 26,
      borderRadius: 13,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.separator,
    },
    reactionPicker: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      height: 30,
      paddingHorizontal: 6,
      borderRadius: 15,
      backgroundColor: c.card,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.separator,
    },
    reactionPickerItem: {
      width: 28,
      height: 28,
      alignItems: 'center',
      justifyContent: 'center',
    },

    emptyText: {
      ...typography.subhead,
      color: c.secondaryText,
      textAlign: 'center',
      marginTop: spacing.xl,
      paddingHorizontal: spacing.lg,
    },

    /* 차단·상태 안내 */
    blockedBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      marginHorizontal: spacing.gutter,
      marginBottom: spacing.sm,
      paddingHorizontal: spacing.s12,
      paddingVertical: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: c.surface,
    },
    blockedText: {
      ...typography.caption,
      fontWeight: '600',
      color: c.secondaryText,
      flex: 1,
    },
    blockedAction: {
      minHeight: touch.minCompact,
      minWidth: touch.min,
      alignItems: 'center',
      justifyContent: 'center',
    },
    blockedActionText: {
      ...typography.caption,
      fontWeight: '700',
      color: c.blue,
    },
    statusBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginHorizontal: spacing.gutter,
      marginBottom: spacing.sm,
      paddingLeft: spacing.s12,
      paddingRight: spacing.xs,
      paddingVertical: spacing.sm,
      borderRadius: radius.sm,
      backgroundColor: c.blueSoft,
    },
    statusText: {
      ...typography.caption,
      color: c.blueOnSoft,
      flex: 1,
      lineHeight: 16,
    },
    statusClose: {
      width: touch.minCompact,
      height: touch.minCompact,
      alignItems: 'center',
      justifyContent: 'center',
    },

    /* 입력창 — 1줄 44pt 알약 */
    inputBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.gutter,
      paddingTop: spacing.sm,
    },
    inputGlass: {
      /* 부모 Row 안에서 줄어들 수 있어야 한다 — 웹(react-native-web)은 flex item의
         min-width 기본값이 auto라서, 이걸 풀지 않으면 입력창이 제 폭을 고집해
         옆의 38pt 전송 버튼을 밀어낼 수 있다. */
      flex: 1,
      minWidth: 0,
    },
    inputRow: {
      height: 44,
      minWidth: 0,
      justifyContent: 'center',
      paddingHorizontal: 16,
    },
    input: {
      flex: 1,
      minWidth: 0,
      height: 44,
      paddingVertical: 0,
      paddingHorizontal: 0,
      // 웹은 포커스 시 기본 검은 outline을 그린다 — 유리 입력창에는 어울리지 않는다
      outlineWidth: 0,
      ...typography.body,
      color: c.text,
    },
    sendButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      overflow: 'hidden',
      /* 입력창이 좁아져도 전송 버튼은 38×38을 유지한다 (줄어들면 원형이 깎인다) */
      flexShrink: 0,
    },
    sendButtonGradient: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },

    /* 메뉴 시트 */
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: c.overlay,
    },
    sheet: {
      /* 사연이 비치지 않게 불투명한 카드 면 — 카톡 하단 시트처럼 또렷하게 */
      backgroundColor: c.card,
      borderTopWidth: 1,
      borderColor: c.glassBorder,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingHorizontal: spacing.lg,
      paddingTop: spacing.sm,
    },
    sheetHandle: {
      alignSelf: 'center',
      width: 36,
      height: 5,
      borderRadius: 3,
      backgroundColor: c.hairline,
      marginBottom: spacing.sm,
    },
    sheetTitle: {
      ...typography.headline,
      color: c.text,
      marginBottom: 2,
    },
    sheetCaption: {
      ...typography.footnote,
      color: c.secondaryText,
      marginBottom: spacing.xs,
    },
    sheetCancel: {
      minHeight: touch.min,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: spacing.s12,
      backgroundColor: c.surface,
    },
    sheetCancelText: {
      ...typography.subhead,
      fontWeight: '600',
      color: c.text,
    },
  });
}
