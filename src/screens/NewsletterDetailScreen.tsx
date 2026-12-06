import React, { useMemo } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Card from '../components/Card';
import Pill from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { useContent } from '../state/ContentProvider';
import { useNewsletterResponses } from '../data/useNewsletterResponses';
import { HWP_OPEN_NOTE, openSchoolAttachment } from '../data/attachments';
import { sourceUrlHost } from '../data/newsletterSource';
import type { RootStackParamList } from '../navigation/types';
import { iconSize, radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import type { NoticeAttachment } from '../types';
import { targetGradesLabel, targetGradesOf } from '../utils/audience';
import { deadlineInfo, formatDeadlineLabel } from '../utils/deadline';

async function pressAttachment(attachment: NoticeAttachment) {
  try {
    const result = await openSchoolAttachment(attachment);
    if (result === 'sample') {
      Alert.alert(
        attachment.name,
        `${attachment.format} · ${attachment.sizeLabel}\n\n경로가 없는 안내 파일이에요. 교사가 올린 파일만 열 수 있어요.`,
        [{ text: '확인' }],
      );
    }
  } catch (error) {
    Alert.alert('파일을 열 수 없어요', error instanceof Error ? error.message : '잠시 뒤에 다시 시도해 주세요.');
  }
}

type Props = NativeStackScreenProps<RootStackParamList, 'NewsletterDetail'>;

/**
 * 학교 공식 홈페이지 원문·인쇄 창을 연다.
 *
 * 웹에서는 `Linking.openURL`이 새 탭(`window.open`)으로 열리고,
 * 앱에서는 기기 브라우저로 넘어간다. 실패하면 주소를 그대로 보여 줘 복사할 수 있게 한다.
 */
async function openSourceUrl(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert('공식 홈페이지를 열 수 없어요', `주소를 복사해 브라우저에 붙여 넣어 주세요.\n${url}`, [
      { text: '확인' },
    ]);
  }
}

/**
 * 가정통신문 상세 — 제목·대상 학년·본문 문단·첨부 목록
 *
 * 본문은 빈 줄(`\n\n`) 기준으로 문단을 나눠 읽기 좋게 보여 준다.
 * 첨부파일은 아직 실제 파일이 없으므로 파일 정보만 안내한다(공지 상세와 같은 규칙).
 */
export default function NewsletterDetailScreen({ route, navigation }: Props) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const { newsletters, source, loading } = useContent();
  const { isDone, toggle, mode, error } = useNewsletterResponses();
  const newsletter = newsletters.find((item) => item.id === route.params.newsletterId);

  if (!newsletter) {
    return (
      <Screen
        title="가정통신문"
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
        <Card>
          <View style={s.emptyBlock}>
            <Ionicons name="document-text-outline" size={iconSize.title} color={c.tertiaryText} />
            <Text style={s.emptyTitle}>
              {loading ? '가정통신문을 불러오는 중…' : '가정통신문을 찾을 수 없어요'}
            </Text>
            <Text style={s.emptyDescription}>목록으로 돌아가 다시 선택해 주세요.</Text>
          </View>
        </Card>
      </Screen>
    );
  }

  const paragraphs = newsletter.body.split('\n\n').filter((paragraph) => paragraph.trim().length > 0);
  /** 학교가 넣은 공식 홈 원문·인쇄 링크 (없으면 null) */
  const sourceUrl = newsletter.sourceUrl;
  const grades = targetGradesOf(newsletter);
  const responseKind = newsletter.responseKind ?? '동의';
  const done = isDone(newsletter.id);
  const deadline = newsletter.requiresResponse ? deadlineInfo(newsletter.responseDeadline) : null;

  return (
    <Screen
      title="가정통신문"
      subtitle={`${targetGradesLabel(grades)} 대상`}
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
      <Card>
        <View style={s.metaRow}>
          <Pill
            label={targetGradesLabel(grades)}
            tone={grades.length > 0 ? 'purple' : 'blue'}
          />
          {newsletter.isNew ? <Pill label="NEW" tone="blue" solid /> : null}
          <Text style={s.date}>{newsletter.date}</Text>
        </View>
        <Text style={s.title}>{newsletter.title}</Text>
        {newsletter.summary ? <Text style={s.summary}>{newsletter.summary}</Text> : null}
      </Card>

      {/* 동의서·제출 확인 — 체크는 기기에 저장되고, 로그인 학생은 서버(0006)에도 기록한다 */}
      {newsletter.requiresResponse ? (
        <Card>
          <View style={s.responseHeader}>
            <Pill label={done ? `${responseKind} 완료` : `${responseKind} 필요`} tone={done ? 'green' : 'orange'} solid={!done} />
            {deadline && !done ? (
              <Pill
                label={deadline.label}
                tone={deadline.days <= 1 ? 'red' : deadline.days <= 3 ? 'orange' : 'blue'}
                solid={deadline.urgent}
              />
            ) : null}
            {newsletter.responseDeadline ? (
              <Text style={s.responseDeadline}>
                회신 기한 {formatDeadlineLabel(newsletter.responseDeadline)}
              </Text>
            ) : null}
          </View>
          <Pressable
            onPress={() => toggle(newsletter.id, responseKind)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: done }}
            accessibilityLabel={`${newsletter.title} ${responseKind} 완료로 표시`}
            style={({ pressed }) => [
              s.responseCheck,
              { borderColor: done ? c.green : c.separator, backgroundColor: done ? c.greenSoft : c.surface },
              pressed && s.pressed,
            ]}
          >
            <View
              style={[
                s.responseBox,
                { borderColor: done ? c.green : c.hairline, backgroundColor: done ? c.green : 'transparent' },
              ]}
            >
              {done ? <Ionicons name="checkmark" size={15} color={c.white} /> : null}
            </View>
            <View style={s.responseTextBlock}>
              <Text style={[s.responseTitle, done && { color: c.greenOnSoft }]}>
                {done ? `${responseKind} 완료로 표시했어요` : `${responseKind} 완료로 표시`}
              </Text>
              <Text style={s.responseHint}>
                {done
                  ? '다시 누르면 표시가 취소돼요.'
                  : '보호자 서명이 끝난 뒤 눌러 주세요. 실제 제출은 선생님이 확인해요.'}
              </Text>
            </View>
          </Pressable>
          <Text style={s.responseSource}>
            {mode === 'server'
              ? '학교 서버에도 기록했어요. 선생님이 제출 현황을 볼 수 있어요.'
              : '로그인 전이라 이 기기에만 저장했어요. 앱을 지우면 표시도 사라져요.'}
            {error ? ` · 서버 저장 실패: ${error}` : ''}
          </Text>
        </Card>
      ) : null}

      {/* 공식 홈 원문·인쇄 다운로드 — 학교가 링크를 넣은 가정통신문에만 뜬다 */}
      {sourceUrl ? (
        <Pressable
          onPress={() => void openSourceUrl(sourceUrl)}
          accessibilityRole="link"
          accessibilityLabel={`인쇄하기, 공식 원문 다운로드 — ${sourceUrlHost(sourceUrl)}`}
          accessibilityHint="학교 공식 홈페이지의 가정통신문 원문으로 이동해요"
          style={({ pressed }) => [s.printButton, pressed && s.pressed]}
        >
          <View style={s.printLeading}>
            <Ionicons name="print-outline" size={iconSize.body} color={c.blueOnSoft} />
          </View>
          <View style={s.printText}>
            <Text style={s.printTitle}>🖨️ 인쇄하기 / 공식 원문 다운로드</Text>
            <Text style={s.printHost} numberOfLines={1}>
              {sourceUrlHost(sourceUrl)} · 학교 공식 홈페이지
            </Text>
          </View>
          <Ionicons name="open-outline" size={iconSize.footnote} color={c.blueOnSoft} />
        </Pressable>
      ) : null}

      <SectionHeader title="안내 내용" />
      <Card>
        <View style={s.body}>
          {paragraphs.length > 0 ? (
            paragraphs.map((paragraph, index) => (
              <Text key={`${index}-${paragraph.slice(0, 10)}`} style={s.paragraph}>
                {paragraph}
              </Text>
            ))
          ) : (
            <Text style={s.paragraph}>등록된 본문이 없어요.</Text>
          )}
        </View>
      </Card>

      {newsletter.attachments.length > 0 ? (
        <>
          <SectionHeader title="첨부파일" caption={`${newsletter.attachments.length}개`} />
          <Card padded={false} style={s.attachmentCard}>
            {newsletter.attachments.map((attachment, index) => (
              <Pressable
                key={attachment.id}
                onPress={() => void pressAttachment(attachment)}
                accessibilityRole="button"
                accessibilityLabel={`${attachment.name}, ${attachment.format}, ${attachment.sizeLabel}`}
                style={({ pressed }) => [
                  s.attachmentRow,
                  index < newsletter.attachments.length - 1 && s.attachmentDivider,
                  pressed && s.pressed,
                ]}
              >
                <View style={s.fileIcon}>
                  <Ionicons
                    name={attachment.format === 'PDF' ? 'document-text-outline' : 'document-outline'}
                    size={iconSize.body}
                    color={attachment.format === 'PDF' ? c.red : c.blue}
                  />
                </View>
                <View style={s.fileText}>
                  <Text style={s.fileName} numberOfLines={1}>
                    {attachment.name}
                  </Text>
                  <Text style={s.fileMeta}>
                    {attachment.format} · {attachment.sizeLabel}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={iconSize.caption} color={c.tertiaryText} />
              </Pressable>
            ))}
          </Card>
          {newsletter.attachments.some((item) => item.format === 'HWP' || item.path) ? (
            <Text style={s.fileNote}>{HWP_OPEN_NOTE} 주소는 120초 동안만 열려요.</Text>
          ) : null}
        </>
      ) : null}

      <Card>
        <View style={s.sourceNote}>
          <Ionicons name="information-circle-outline" size={iconSize.footnote} color={c.blue} />
          <Text style={s.sourceText}>
            {source === 'server'
              ? '학교가 등록한 가정통신문이에요.'
              : '화면 확인용 더미 가정통신문이에요. 실제 학교 문서가 아닙니다.'}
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
    emptyBlock: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.s24 },
    emptyTitle: { ...typography.headline, color: c.text, marginTop: spacing.sm, textAlign: 'center' },
    emptyDescription: { ...typography.footnote, color: c.secondaryText, textAlign: 'center' },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.md },
    date: { ...typography.caption2, color: c.secondaryText, marginLeft: 'auto' },
    title: { ...typography.title2, color: c.text },
    summary: { ...typography.subhead, color: c.secondaryText, marginTop: spacing.sm, lineHeight: 22 },
    responseHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.sm },
    responseDeadline: { ...typography.caption, color: c.secondaryText, marginLeft: 'auto' },
    responseCheck: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      padding: spacing.s12,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
    },
    responseBox: {
      width: 24,
      height: 24,
      borderRadius: 8,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: 1,
    },
    responseTextBlock: { flex: 1, gap: 2 },
    responseTitle: { ...typography.subhead, fontWeight: '700', color: c.text },
    responseHint: { ...typography.caption, color: c.secondaryText, lineHeight: 16 },
    responseSource: { ...typography.caption2, color: c.tertiaryText, marginTop: spacing.sm, lineHeight: 15 },
    body: { gap: spacing.md },
    paragraph: { ...typography.body, color: c.text, lineHeight: 24 },
    printButton: {
      minHeight: touch.min + spacing.sm,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
      borderRadius: radius.md,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: c.blue,
      backgroundColor: c.blueSoft,
    },
    printLeading: {
      width: touch.min - spacing.sm,
      height: touch.min - spacing.sm,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.pill,
      backgroundColor: c.card,
    },
    printText: { flex: 1, minWidth: 0, gap: 2 },
    printTitle: { ...typography.subhead, fontWeight: '700', color: c.blueOnSoft },
    printHost: { ...typography.caption, color: c.blueOnSoft },
    fileNote: { ...typography.caption, color: c.secondaryText, lineHeight: 18 },
    attachmentCard: { overflow: 'hidden' },
    attachmentRow: {
      minHeight: touch.min + spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.sm,
    },
    attachmentDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
    fileIcon: {
      width: touch.min - spacing.xs,
      height: touch.min - spacing.xs,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.sm,
      backgroundColor: c.surface,
    },
    fileText: { flex: 1, minWidth: 0, gap: 2 },
    fileName: { ...typography.subhead, fontWeight: '600', color: c.text },
    fileMeta: { ...typography.caption, color: c.secondaryText },
    sourceNote: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
    sourceText: { ...typography.caption, color: c.secondaryText, flex: 1, lineHeight: 17 },
  });
}
