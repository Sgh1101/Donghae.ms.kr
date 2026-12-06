import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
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
  chatMessages as sampleChatMessages,
  classChatNotice,
  schoolProfile,
} from '../data/sample';
import { useKeyboardVisible } from '../utils/useKeyboardVisible';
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
 * 레이아웃: 목록만 스크롤되고 제목·공지 배너·입력창은 고정되어야 해서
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

/** 메시지 메뉴 단계 — actions(신고·차단·삭제) → reasons(신고 사유) */
type MenuStep = 'actions' | 'reasons';

function nowHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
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

  const [messages, setMessages] = useState<ChatMessage[]>(sampleChatMessages);
  const [draft, setDraft] = useState('');
  const [noticeExpanded, setNoticeExpanded] = useState(false);
  const [adminMode, setAdminMode] = useState(false);
  /** 차단한 작성자 id 목록 — 이 작성자의 메시지는 목록에서 숨긴다 */
  const [blockedAuthors, setBlockedAuthors] = useState<string[]>([]);
  const [menuTarget, setMenuTarget] = useState<ChatMessage | null>(null);
  const [menuStep, setMenuStep] = useState<MenuStep>('actions');
  const [status, setStatus] = useState<string | null>(null);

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

  const visibleMessages = useMemo(
    () => messages.filter((message) => !blockedAuthors.includes(message.authorId)),
    [messages, blockedAuthors],
  );

  const participantCount = useMemo(
    () => new Set(messages.map((message) => message.authorId)).size,
    [messages],
  );

  const canSend = draft.trim().length > 0;

  const handleSend = () => {
    const text = draft.trim();
    if (!text) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `local-${Date.now()}`,
        authorId: 'u-me',
        authorName: '나',
        role: 'student',
        text,
        createdAt: nowHHMM(),
        isMine: true,
      },
    ]);
    setDraft('');
    // 보낸 메시지가 목록에 그려진 다음 맨 아래로 이동
    setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50);
  };

  const closeMenu = () => {
    setMenuTarget(null);
    setMenuStep('actions');
  };

  const openMenu = (message: ChatMessage) => {
    setMenuTarget(message);
    setMenuStep('actions');
  };

  const handleReport = (reason: ReportReason) => {
    const target = menuTarget;
    if (!target) return;
    closeMenu();
    showStatus(
      `${withHonorific(target.authorName)}의 메시지를 '${reason}' 사유로 신고했어요. 운영자가 24시간 안에 검토합니다.`,
    );
  };

  const handleBlock = () => {
    const target = menuTarget;
    if (!target) return;
    closeMenu();
    setBlockedAuthors((prev) => (prev.includes(target.authorId) ? prev : [...prev, target.authorId]));
    showStatus(`${withHonorific(target.authorName)}을 차단했어요. 이 사용자의 메시지는 더 이상 보이지 않습니다.`);
  };

  const handleDelete = () => {
    const target = menuTarget;
    if (!target) return;
    closeMenu();
    setMessages((prev) => prev.filter((message) => message.id !== target.id));
    showStatus('메시지를 삭제했어요. (관리자 모드)');
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isMine = Boolean(item.isMine);
    const badge = ROLE_BADGE[item.role];
    // 내 메시지 메뉴는 관리자 모드에서만 (삭제용)
    const showMenu = !isMine || adminMode;

    return (
      <View style={[styles.messageRow, isMine && styles.messageRowMine]}>
        {!isMine ? (
          <View style={[styles.avatar, badge ? styles.avatarStaff : null]}>
            <Text style={[styles.avatarText, badge ? styles.avatarTextStaff : null]}>
              {item.authorName.slice(0, 1)}
            </Text>
          </View>
        ) : null}

        <View style={[styles.bubbleColumn, isMine && styles.bubbleColumnMine]}>
          {!isMine ? (
            <View style={styles.senderRow}>
              <Text style={styles.senderName}>{item.authorName}</Text>
              {badge ? <Pill label={badge.label} tone={badge.tone} /> : null}
            </View>
          ) : null}

          <View style={[styles.bubbleLine, isMine && styles.bubbleLineMine]}>
            {isMine ? <Text style={styles.time}>{item.createdAt}</Text> : null}

            <View
              style={[
                styles.bubble,
                isMine
                  ? styles.bubbleMine
                  : { backgroundColor: c.glass, borderColor: c.glassBorder, borderWidth: glassMetrics.borderWidth },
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
              <Text style={[styles.bubbleText, isMine && styles.bubbleTextMine]}>{item.text}</Text>
            </View>

            {!isMine ? <Text style={styles.time}>{item.createdAt}</Text> : null}

            {showMenu ? (
              <Pressable
                onPress={() => openMenu(item)}
                accessibilityRole="button"
                accessibilityLabel={`${item.authorName} 메시지 메뉴`}
                hitSlop={2}
                style={({ pressed }) => [styles.menuButton, pressed && styles.menuButtonPressed]}
              >
                <Ionicons name="ellipsis-horizontal" size={16} color={c.tertiaryText} />
              </Pressable>
            ) : null}
          </View>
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
        {/* 큰 제목 + 관리자 모드 토글 */}
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <View style={styles.headerText}>
            <Text style={styles.title} accessibilityRole="header">
              반 톡
            </Text>
            <Text style={styles.subtitle}>
              {schoolProfile.classLabel} · {participantCount}명 참여
            </Text>
          </View>
          <Pressable
            onPress={() => setAdminMode((prev) => !prev)}
            accessibilityRole="switch"
            accessibilityState={{ checked: adminMode }}
            accessibilityLabel="관리자 모드 (선생님·반장 메시지 삭제)"
            style={({ pressed }) => [
              styles.adminButton,
              adminMode && styles.adminButtonOn,
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name={adminMode ? 'shield-checkmark' : 'shield-outline'}
              size={16}
              color={adminMode ? c.blueOnSoft : c.secondaryText}
            />
            <Text style={[styles.adminButtonText, adminMode && styles.adminButtonTextOn]}>
              관리자
            </Text>
          </Pressable>
        </View>

        {/* 상단 고정 공지 배너 — 탭하면 펼치기/접기 (색을 얹은 유리) */}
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
            accessibilityLabel={`우리 반 공지: ${classChatNotice.text}`}
            style={({ pressed }) => [styles.noticeInner, pressed && styles.pressed]}
          >
            <Ionicons name="megaphone" size={16} color={c.orangeOnSoft} />
            <Text style={styles.noticeText} numberOfLines={noticeExpanded ? undefined : 1}>
              {classChatNotice.text}
            </Text>
            <Ionicons
              name={noticeExpanded ? 'chevron-up' : 'chevron-down'}
              size={16}
              color={c.orangeOnSoft}
            />
          </Pressable>
        </Glass>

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
            <View style={styles.dayDividerRow}>
              <View style={styles.dayDividerLine} />
              <Text style={styles.dayDividerText}>오늘</Text>
              <View style={styles.dayDividerLine} />
            </View>
          }
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              차단한 사용자의 메시지만 남아 있어요. 아래에서 차단을 해제할 수 있습니다.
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
            >              <Ionicons name="close" size={16} color={c.secondaryText} />
            </Pressable>
          </View>
        ) : null}

        {/* 입력창 + 전송 — 입력창은 유리 알약, 탭바 바로 위에 뜬다 (키보드가 열리면 탭바 자리만큼 띄우지 않는다) */}
        <View
          style={[
            styles.inputBar,
            { paddingBottom: keyboardVisible ? spacing.sm : tabBarSpace(insets.bottom) + spacing.xs },
          ]}
        >
          <Glass
            style={styles.inputGlass}
            cornerRadius={radius.lg}
            intensity={30}
            padded={false}
          >
            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder="메시지를 입력하세요"
              placeholderTextColor={c.secondaryText}
              multiline
              maxLength={500}
              accessibilityLabel="메시지 입력"
              style={styles.input}
            />
          </Glass>
          <Pressable
            onPress={handleSend}
            disabled={!canSend}
            accessibilityRole="button"
            accessibilityLabel="메시지 보내기"
            accessibilityState={{ disabled: !canSend }}
            style={({ pressed }) => [styles.sendButton, pressed && canSend && styles.pressed]}
          >
            <LinearGradient
              colors={canSend ? c.bubble : (['#C7C7CC', '#AEAEB2'] as const)}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.sendButtonGradient}
            >
              <Ionicons name="arrow-up" size={20} color={c.white} />
            </LinearGradient>
          </Pressable>
        </View>
      </KeyboardAvoidingView>

      {/* 메시지 메뉴 (신고·차단·삭제) — 화면 아래에서 올라오는 시트 */}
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
                운영자가 24시간 안에 검토합니다. 허위 신고는 제한될 수 있어요.
              </Text>
            ) : null}

            {menuStep === 'actions' ? (
              <>
                <SheetRow
                  icon="flag-outline"
                  label="신고하기"
                  onPress={() => setMenuStep('reasons')}
                  c={c}
                />
                <SheetRow icon="ban-outline" label="이 사용자 차단" onPress={handleBlock} c={c} />
                {adminMode ? (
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
      marginTop: 4,
    },
    adminButton: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      minHeight: touch.min,
      minWidth: touch.min,
      paddingHorizontal: spacing.s12,
      borderRadius: radius.pill,
      backgroundColor: c.inputFill,
      marginBottom: 2,
    },
    adminButtonOn: {
      backgroundColor: c.blueSoft,
    },
    adminButtonText: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.secondaryText,
    },
    adminButtonTextOn: {
      color: c.blueOnSoft,
    },
    pressed: {
      opacity: 0.75,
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
    },
    dayDividerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    dayDividerLine: {
      flex: 1,
      height: StyleSheet.hairlineWidth,
      backgroundColor: c.separator,
    },
    dayDividerText: {
      ...typography.caption,
      fontWeight: '600',
      color: c.secondaryText,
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
      width: 30,
      height: 30,
      borderRadius: 15,
      backgroundColor: c.surface,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 16,
    },
    avatarStaff: {
      backgroundColor: c.blueSoft,
    },
    avatarText: {
      ...typography.caption,
      fontWeight: '700',
      color: c.secondaryText,
    },
    avatarTextStaff: {
      color: c.blueOnSoft,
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
      marginBottom: 2,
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
      maxWidth: '78%',
      paddingHorizontal: spacing.s12,
      paddingVertical: 8,
      borderRadius: radius.bubble,
      overflow: 'hidden',
    },
    /** 내 말풍선 — iOS 블루 그라데이션으로 입체감 */
    bubbleMine: {
      shadowColor: c.blue,
      shadowOpacity: 0.28,
      shadowRadius: 10,
      shadowOffset: { width: 0, height: 4 },
      elevation: 2,
    },
    bubbleText: {
      ...typography.body,
      color: c.text,
      lineHeight: 22,
    },
    bubbleTextMine: {
      color: c.white,
    },
    time: {
      ...typography.caption2,
      color: c.secondaryText,
      marginBottom: 2,
    },
    menuButton: {
      width: touch.min,
      height: touch.min,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
    },
    menuButtonPressed: {
      backgroundColor: c.cardPressed,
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

    /* 입력창 */
    inputBar: {
      flexDirection: 'row',
      alignItems: 'flex-end',
      gap: spacing.sm,
      paddingHorizontal: spacing.gutter,
      paddingTop: spacing.sm,
    },
    inputGlass: {
      flex: 1,
    },
    input: {
      minHeight: touch.min,
      maxHeight: 120,
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 12,
      // 웹은 포커스 시 기본 검은 outline을 그린다 — 유리 입력창에는 어울리지 않는다
      outlineWidth: 0,
      ...typography.body,
      color: c.text,
    },
    sendButton: {
      width: touch.min,
      height: touch.min,
      borderRadius: radius.pill,
      overflow: 'hidden',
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
      backgroundColor: c.glassRaised,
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
