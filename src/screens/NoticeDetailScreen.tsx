import React, { useMemo } from 'react';
import { Alert, Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Card from '../components/Card';
import Pill, { type PillTone } from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { HWP_OPEN_NOTE, openSchoolAttachment } from '../data/attachments';
import { useContent } from '../state/ContentProvider';
import type { RootStackParamList } from '../navigation/types';
import { iconSize, radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import type { NoticeAttachment, NoticeCategory } from '../types';
import { targetGradesLabel, targetGradesOf } from '../utils/audience';
import { deadlineInfo, formatDeadlineLabel } from '../utils/deadline';

async function pressAttachment(attachment: NoticeAttachment) {
  try {
    const result = await openSchoolAttachment(attachment);
    if (result === 'sample') {
      Alert.alert(
        '샘플 첨부파일',
        `${attachment.name}\n${attachment.format} · ${attachment.sizeLabel}\n\n이 저장소에는 실제 문서 파일이 포함되어 있지 않습니다. 경로가 있는 파일만 열 수 있어요.`,
        [{ text: '확인' }],
      );
    }
  } catch (error) {
    Alert.alert('파일을 열 수 없어요', error instanceof Error ? error.message : '잠시 뒤에 다시 시도해 주세요.');
  }
}

type Props = NativeStackScreenProps<RootStackParamList, 'NoticeDetail'>;
type IoniconsName = React.ComponentProps<typeof Ionicons>['name'];

const CATEGORY_TONE: Record<NoticeCategory, PillTone> = {
  학사: 'blue',
  행사: 'purple',
  안전: 'orange',
  일반: 'gray',
};

export default function NoticeDetailScreen({ route, navigation }: Props) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const { notices, source } = useContent();
  const notice = notices.find((item) => item.id === route.params.noticeId);

  const onShare = async () => {
    if (!notice) return;
    try {
      await Share.share({
        title: notice.title,
        message: `${notice.title}\n${notice.date}\n\n${notice.content ?? notice.summary}`,
      });
    } catch {
      Alert.alert('공유할 수 없어요', '잠시 후 다시 시도해 주세요.');
    }
  };

  if (!notice) {
    return (
      <Screen
        title="공지 상세"
        right={<HeaderAction icon="chevron-back" label="뒤로" onPress={() => navigation.goBack()} />}
      >
        <Card>
          <View style={styles.emptyCard}>
            <Ionicons name="document-text-outline" size={iconSize.title} color={c.tertiaryText} />
            <Text style={styles.emptyTitle}>공지를 찾을 수 없어요</Text>
            <Text style={styles.emptyDescription}>목록으로 돌아가 다시 선택해 주세요.</Text>
          </View>
        </Card>
      </Screen>
    );
  }

  const paragraphs = (notice.content ?? notice.summary).split('\n\n').filter(Boolean);
  const grades = targetGradesOf(notice);
  const deadline = deadlineInfo(notice.applyDeadline);

  return (
    <Screen
      title="공지 상세"
      subtitle="우리 학교"
      right={
        <View style={styles.headerActions}>
          <HeaderAction icon="chevron-back" label="뒤로" onPress={() => navigation.goBack()} />
          <HeaderAction icon="share-outline" label="공유" onPress={() => void onShare()} />
        </View>
      }
    >
      <Card>
        <View style={styles.metaRow}>
          <Pill label={notice.category} tone={CATEGORY_TONE[notice.category]} />
          {notice.isNew ? <Pill label="NEW" tone="blue" solid /> : null}
          {deadline ? (
            <Pill
              label={deadline.label}
              tone={deadline.days <= 1 ? 'red' : deadline.days <= 3 ? 'orange' : 'blue'}
              solid={deadline.urgent}
            />
          ) : null}
          <Text style={styles.date}>{notice.date}</Text>
        </View>
        <Text style={styles.title}>{notice.title}</Text>
        <Text style={styles.summary}>{notice.summary}</Text>
      </Card>

      {/* 신청·접수 정보 — 마감일과 대상 학년을 본문 위에서 바로 보여 준다 (조사보고 P4) */}
      {deadline || grades.length > 0 || notice.applyMethod ? (
        <Card>
          <View style={styles.applyBlock}>
            <View style={styles.applyRow}>
              <Ionicons name="people-outline" size={iconSize.footnote} color={c.secondaryText} />
              <Text style={styles.applyLabel}>대상</Text>
              <Text style={styles.applyValue}>{targetGradesLabel(grades)}</Text>
            </View>
            {notice.applyDeadline ? (
              <View style={styles.applyRow}>
                <Ionicons name="time-outline" size={iconSize.footnote} color={c.secondaryText} />
                <Text style={styles.applyLabel}>신청 마감</Text>
                <Text style={styles.applyValue}>
                  {formatDeadlineLabel(notice.applyDeadline)}
                  {deadline ? ` · ${deadline.label}` : ''}
                </Text>
              </View>
            ) : null}
            {notice.applyMethod ? (
              <View style={styles.applyRow}>
                <Ionicons name="paper-plane-outline" size={iconSize.footnote} color={c.secondaryText} />
                <Text style={styles.applyLabel}>신청 방법</Text>
                <Text style={styles.applyValue}>{notice.applyMethod}</Text>
              </View>
            ) : null}
          </View>
        </Card>
      ) : null}

      <SectionHeader title="공지 내용" />
      <Card>
        <View style={styles.contentCard}>
          {paragraphs.map((paragraph, index) => (
            <Text key={`${index}-${paragraph.slice(0, 12)}`} style={styles.paragraph}>
              {paragraph}
            </Text>
          ))}
        </View>
      </Card>

      {notice.attachments?.length ? (
        <>
          <SectionHeader title="첨부파일" caption={`${notice.attachments.length}개`} />
          <Card padded={false} style={styles.attachmentCard}>
            {notice.attachments.map((attachment, index) => (
              <Pressable
                key={attachment.id}
                onPress={() => void pressAttachment(attachment)}
                accessibilityRole="button"
                accessibilityLabel={`${attachment.name}, ${attachment.format}, ${attachment.sizeLabel}. ${attachment.path ? '파일 열기' : '샘플 첨부파일 정보 보기'}`}
                style={({ pressed }) => [
                  styles.attachmentRow,
                  index < notice.attachments!.length - 1 && styles.attachmentDivider,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.fileIcon}>
                  <Ionicons
                    name={attachment.format === 'PDF' ? 'document-text-outline' : 'document-outline'}
                    size={iconSize.body}
                    color={attachment.format === 'PDF' ? c.red : c.blue}
                  />
                </View>
                <View style={styles.fileText}>
                  <Text style={styles.fileName} numberOfLines={1}>{attachment.name}</Text>
                  <Text style={styles.fileMeta}>{attachment.format} · {attachment.sizeLabel}</Text>
                </View>
                <Ionicons name="chevron-forward" size={iconSize.caption} color={c.tertiaryText} />
              </Pressable>
            ))}
          </Card>
          {notice.attachments.some((item) => item.format === 'HWP' || item.path) ? (
            <Text style={styles.fileNote}>{HWP_OPEN_NOTE} 주소는 120초 동안만 열려요.</Text>
          ) : null}
        </>
      ) : null}

      <Card>
        <View style={styles.sourceNote}>
          <Ionicons name="information-circle-outline" size={iconSize.footnote} color={c.blue} />
          <Text style={styles.sourceText}>
            {source === 'server'
              ? '학교에서 등록한 공지예요. 마감일·대상 학년은 선생님이 입력한 값입니다.'
              : '화면 확인용 더미 공지입니다. 실제 학교 공지나 첨부파일이 아닙니다.'}
          </Text>
        </View>
      </Card>
    </Screen>
  );
}

function HeaderAction({
  icon,
  label,
  onPress,
}: {
  icon: IoniconsName;
  label: string;
  onPress: () => void;
}) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label === '뒤로' ? '이전 화면으로 돌아가기' : '공지 내용 공유하기'}
      hitSlop={touch.hitSlop}
      style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={iconSize.footnote} color={c.blue} />
      <Text style={styles.headerButtonText}>{label}</Text>
    </Pressable>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    headerButton: {
      minHeight: touch.min,
      minWidth: touch.min,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xxs,
      paddingHorizontal: spacing.xs,
    },
    headerButtonText: {
      ...typography.footnote,
      color: c.blue,
      fontWeight: '600',
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginBottom: spacing.md,
    },
    applyBlock: { gap: spacing.sm, paddingVertical: 2 },
    applyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    applyLabel: { ...typography.footnote, color: c.secondaryText, width: 58 },
    applyValue: { ...typography.footnote, fontWeight: '600', color: c.text, flex: 1, lineHeight: 19 },
    date: {
      ...typography.footnote,
      color: c.secondaryText,
      marginLeft: 'auto',
    },
    title: {
      ...typography.title2,
      color: c.text,
    },
    summary: {
      ...typography.subhead,
      color: c.secondaryText,
      marginTop: spacing.sm,
    },
    contentCard: {
      gap: spacing.md,
    },
    paragraph: {
      ...typography.body,
      color: c.text,
    },
    attachmentCard: {
      overflow: 'hidden',
    },
    attachmentRow: {
      minHeight: touch.min + spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    fileNote: { ...typography.caption, color: c.secondaryText, lineHeight: 18 },
    attachmentDivider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    fileIcon: {
      width: touch.min - spacing.xs,
      height: touch.min - spacing.xs,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.sm,
      backgroundColor: c.surface,
    },
    fileText: {
      flex: 1,
      gap: spacing.xxs,
    },
    fileName: {
      ...typography.footnote,
      fontWeight: '600',
      color: c.text,
    },
    fileMeta: {
      ...typography.caption2,
      color: c.secondaryText,
    },
    sourceNote: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
    },
    sourceText: {
      ...typography.footnote,
      color: c.secondaryText,
      flex: 1,
      // react-native-web flex 기본 minWidth:auto 때문에 wrap되지 않고 카드를 넘어가던 문제
      minWidth: 0,
    },
    emptyCard: {
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.md,
    },
    emptyTitle: {
      ...typography.headline,
      color: c.text,
    },
    emptyDescription: {
      ...typography.footnote,
      color: c.secondaryText,
      textAlign: 'center',
    },
    pressed: {
      backgroundColor: c.cardPressed,
      borderRadius: radius.sm,
    },
  });
}
