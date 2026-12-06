import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Card from '../components/Card';
import GradeFilter from '../components/GradeFilter';
import Pill, { type PillTone } from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { useContent } from '../state/ContentProvider';
import type { RootStackParamList } from '../navigation/types';
import { iconSize, radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import type { NoticeCategory, SchoolNotice } from '../types';
import { NOTICE_GRADE_FILTERS, matchesGradeFilter, targetGradesLabel, targetGradesOf, type GradeFilterKey } from '../utils/audience';
import { daysUntilDate, deadlineInfo, formatDeadlineLabel, isOpenDeadline } from '../utils/deadline';

type Props = NativeStackScreenProps<RootStackParamList, 'Notices'>;

const CATEGORY_TONE: Record<NoticeCategory, PillTone> = {
  학사: 'blue',
  행사: 'purple',
  안전: 'orange',
  일반: 'gray',
};

/** 마감 D-day 배지 색 — 3일 이내는 주황, 당일·D-1은 빨강 */
function deadlineTone(days: number): PillTone {
  if (days <= 1) return 'red';
  if (days <= 3) return 'orange';
  return 'blue';
}

function sortByDeadline(a: SchoolNotice, b: SchoolNotice): number {
  const left = a.applyDeadline ?? '';
  const right = b.applyDeadline ?? '';
  return left.localeCompare(right);
}

/**
 * 공지사항 목록 — `/notices`
 *
 * 이 화면의 목적은 두 가지다 (조사보고 P4).
 *  1. **신청·접수형 공지의 마감 D-day**를 한곳에 모아 보여 준다. 학교 게시판에는 마감 필드가 없어
 *     본문 문장 속에만 있던 정보를 목록에서 바로 보이게 한다.
 *  2. **대상 학년 필터**로 내 학년과 무관한 글을 걸러 낸다. 제목의 `(1,2학년)` 표기를 읽지 않아도 된다.
 *
 * 마감이 지난 신청 글은 기본으로 접어 두고, 사용자가 펼쳐야 보이게 한다.
 */
export default function NoticesScreen({ navigation }: Props) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const { notices, loading, source } = useContent();
  const [filter, setFilter] = useState<GradeFilterKey>('all');
  const [showClosed, setShowClosed] = useState(false);
  const now = new Date();

  const filtered = useMemo(
    () => notices.filter((notice) => matchesGradeFilter(notice, filter)),
    [notices, filter],
  );
  const applyNotices = useMemo(
    () => filtered.filter((notice) => Boolean(notice.applyDeadline)).sort(sortByDeadline),
    [filtered],
  );
  const openApply = applyNotices.filter((notice) => isOpenDeadline(notice.applyDeadline, now));
  const closedApply = applyNotices.filter((notice) => !isOpenDeadline(notice.applyDeadline, now));
  const plainNotices = filtered.filter((notice) => !notice.applyDeadline);
  const urgentCount = openApply.filter((notice) => {
    const days = notice.applyDeadline ? daysUntilDate(notice.applyDeadline, now) : 99;
    return days <= 3;
  }).length;

  const filterCaption =
    filter === 'all'
      ? '전체 공지'
      : filter === 'none'
        ? '학년 대상이 따로 없는 공지'
        : `${filter}학년이 대상인 공지`;

  return (
    <Screen
      title="공지사항"
      subtitle="대상 학년과 신청 마감을 함께 봐요"
      right={
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="이전 화면으로 돌아가기"
          hitSlop={touch.hitSlop}
          style={({ pressed }) => [s.headerButton, pressed && s.pressed]}
        >
          <Ionicons name="chevron-back" size={iconSize.footnote} color={c.blue} />
          <Text style={s.headerButtonText}>뒤로</Text>
        </Pressable>
      }
    >
      <GradeFilter
        options={NOTICE_GRADE_FILTERS}
        value={filter}
        onChange={setFilter}
        accessibilityPrefix="공지 학년 필터"
      />
      <Text style={s.filterCaption}>
        {filterCaption} · {filtered.length}건
        {urgentCount > 0 ? ` · 마감 임박 ${urgentCount}건` : ''}
      </Text>

      {/* 신청·접수 — 마감이 있는 글만 모은다 */}
      <SectionHeader
        title="신청·접수"
        caption={
          openApply.length > 0
            ? `신청 가능 ${openApply.length}건${urgentCount > 0 ? ` · 마감 임박 ${urgentCount}건` : ''}`
            : '지금 신청할 수 있는 공지가 없어요'
        }
      />
      {openApply.length === 0 ? (
        <Card>
          <View style={s.emptyRow}>
            <Ionicons name="checkmark-circle-outline" size={iconSize.title} color={c.tertiaryText} />
            <Text style={s.emptyText}>
              {loading && notices.length === 0
                ? '공지를 불러오는 중…'
                : '신청 기간이 남은 공지가 없어요. 새 공지가 올라오면 여기에 보여요.'}
            </Text>
          </View>
        </Card>
      ) : (
        <Card padded={false} style={s.listCard}>
          {openApply.map((notice, index) => {
            const deadline = deadlineInfo(notice.applyDeadline, now);
            return (
              <Pressable
                key={notice.id}
                onPress={() => navigation.navigate('NoticeDetail', { noticeId: notice.id })}
                accessibilityRole="button"
                accessibilityLabel={`${notice.title}, 신청 마감 ${deadline?.label ?? ''}, ${targetGradesLabel(
                  targetGradesOf(notice),
                )} 대상`}
                style={({ pressed }) => [
                  s.row,
                  index < openApply.length - 1 && s.rowDivider,
                  pressed && s.pressed,
                ]}
              >
                <View style={s.metaRow}>
                  <Pill label={notice.category} tone={CATEGORY_TONE[notice.category]} />
                  <Pill
                    label={targetGradesLabel(targetGradesOf(notice))}
                    tone={targetGradesOf(notice).length > 0 ? 'purple' : 'gray'}
                  />
                  {deadline ? (
                    <Pill label={deadline.label} tone={deadlineTone(deadline.days)} solid={deadline.urgent} />
                  ) : null}
                  <Text style={s.date}>{notice.date}</Text>
                </View>
                <Text style={s.title}>{notice.title}</Text>
                <Text style={s.summary} numberOfLines={2}>
                  {notice.summary}
                </Text>
                {notice.applyDeadline ? (
                  <View style={s.deadlineRow}>
                    <Ionicons name="time-outline" size={iconSize.caption} color={c.secondaryText} />
                    <Text style={s.deadlineText}>
                      신청 마감 {formatDeadlineLabel(notice.applyDeadline)}
                      {notice.applyMethod ? ` · ${notice.applyMethod}` : ''}
                    </Text>
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </Card>
      )}

      {closedApply.length > 0 ? (
        <Pressable
          onPress={() => setShowClosed((previous) => !previous)}
          accessibilityRole="button"
          accessibilityState={{ expanded: showClosed }}
          accessibilityLabel={`마감된 신청 ${closedApply.length}건 ${showClosed ? '접기' : '펼치기'}`}
          style={({ pressed }) => [s.closedToggle, pressed && s.pressed]}
        >
          <Text style={s.closedToggleText}>마감된 신청 {closedApply.length}건</Text>
          <Ionicons
            name={showClosed ? 'chevron-up' : 'chevron-down'}
            size={iconSize.footnote}
            color={c.secondaryText}
          />
        </Pressable>
      ) : null}
      {showClosed && closedApply.length > 0 ? (
        <Card padded={false} style={s.listCard}>
          {closedApply.map((notice, index) => (
            <Pressable
              key={notice.id}
              onPress={() => navigation.navigate('NoticeDetail', { noticeId: notice.id })}
              accessibilityRole="button"
              accessibilityLabel={`${notice.title}, 마감된 신청`}
              style={({ pressed }) => [
                s.row,
                s.rowMuted,
                index < closedApply.length - 1 && s.rowDivider,
                pressed && s.pressed,
              ]}
            >
              <View style={s.metaRow}>
                <Pill label="마감" tone="gray" />
                <Pill label={targetGradesLabel(targetGradesOf(notice))} tone={targetGradesOf(notice).length > 0 ? 'purple' : 'gray'} />
                <Text style={s.date}>{notice.date}</Text>
              </View>
              <Text style={[s.title, s.titleMuted]}>{notice.title}</Text>
              {notice.applyDeadline ? (
                <Text style={s.summary}>신청 마감 {formatDeadlineLabel(notice.applyDeadline)}</Text>
              ) : null}
            </Pressable>
          ))}
        </Card>
      ) : null}

      {/* 일반 공지 */}
      <SectionHeader title="공지" caption={`${plainNotices.length}건`} />
      {plainNotices.length === 0 ? (
        <Card>
          <View style={s.emptyRow}>
            <Ionicons name="document-text-outline" size={iconSize.title} color={c.tertiaryText} />
            <Text style={s.emptyText}>
              {filtered.length === 0
                ? '선택한 학년 대상 공지가 없어요. 위에서 전체를 눌러 보세요.'
                : '마감이 없는 공지는 아직 없어요.'}
            </Text>
          </View>
        </Card>
      ) : (
        <Card padded={false} style={s.listCard}>
          {plainNotices.map((notice, index) => (
            <Pressable
              key={notice.id}
              onPress={() => navigation.navigate('NoticeDetail', { noticeId: notice.id })}
              accessibilityRole="button"
              accessibilityLabel={`${notice.category}, ${notice.title}, ${notice.date}`}
              style={({ pressed }) => [
                s.row,
                index < plainNotices.length - 1 && s.rowDivider,
                pressed && s.pressed,
              ]}
            >
              <View style={s.metaRow}>
                <Pill label={notice.category} tone={CATEGORY_TONE[notice.category]} />
                {targetGradesOf(notice).length > 0 ? (
                  <Pill label={targetGradesLabel(targetGradesOf(notice))} tone="purple" />
                ) : null}
                {notice.isNew ? <Pill label="NEW" tone="blue" solid /> : null}
                <Text style={s.date}>{notice.date}</Text>
              </View>
              <Text style={s.title}>{notice.title}</Text>
              <Text style={s.summary} numberOfLines={2}>
                {notice.summary}
              </Text>
            </Pressable>
          ))}
        </Card>
      )}

      <Card>
        <View style={s.sourceRow}>
          <Ionicons name="information-circle-outline" size={iconSize.footnote} color={c.blue} />
          <Text style={s.sourceText}>
            {source === 'server'
              ? '학교에서 등록한 공지예요. 마감일·대상 학년은 선생님이 입력한 값입니다.'
              : '화면 확인용 더미 공지예요. 실제 학교 공지가 아닙니다.'}
          </Text>
        </View>
      </Card>
    </Screen>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    headerButton: {
      minHeight: touch.min,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xxs,
      paddingHorizontal: spacing.xs,
    },
    headerButtonText: { ...typography.footnote, fontWeight: '600', color: c.blue },
    pressed: { opacity: 0.75 },
    filterCaption: {
      ...typography.footnote,
      color: c.secondaryText,
      marginBottom: spacing.xs,
    },
    listCard: { overflow: 'hidden' },
    row: {
      minHeight: touch.min,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.s12,
    },
    rowMuted: { opacity: 0.7 },
    rowDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.xs,
    },
    date: { ...typography.caption2, color: c.secondaryText, marginLeft: 'auto' },
    title: { ...typography.headline, color: c.text },
    titleMuted: { color: c.secondaryText },
    summary: { ...typography.footnote, color: c.secondaryText, marginTop: spacing.xs, lineHeight: 20 },
    deadlineRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xxs,
      marginTop: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.separator,
    },
    deadlineText: { ...typography.caption, color: c.secondaryText, flex: 1, lineHeight: 16 },
    closedToggle: {
      minHeight: touch.min,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      marginTop: spacing.sm,
      borderRadius: radius.pill,
    },
    closedToggleText: { ...typography.footnote, fontWeight: '600', color: c.secondaryText },
    emptyRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
    },
    emptyText: { ...typography.footnote, color: c.secondaryText, flex: 1, lineHeight: 19 },
    sourceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
    sourceText: { ...typography.caption, color: c.secondaryText, flex: 1, lineHeight: 17 },
  });
}
