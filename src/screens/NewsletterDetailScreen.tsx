import React, { useMemo } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Card from '../components/Card';
import Pill from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import { useContent } from '../state/ContentProvider';
import { sourceUrlHost } from '../data/newsletterSource';
import type { RootStackParamList } from '../navigation/types';
import { iconSize, radius, spacing, touch, typography, useColors, type Palette } from '../theme';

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

  return (
    <Screen
      title="가정통신문"
      subtitle={newsletter.targetGrade ? `${newsletter.targetGrade}학년 대상` : '전 학년 대상'}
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
            label={newsletter.targetGrade ? `${newsletter.targetGrade}학년` : '전 학년'}
            tone={newsletter.targetGrade ? 'purple' : 'blue'}
          />
          {newsletter.isNew ? <Pill label="NEW" tone="blue" solid /> : null}
          <Text style={s.date}>{newsletter.date}</Text>
        </View>
        <Text style={s.title}>{newsletter.title}</Text>
        {newsletter.summary ? <Text style={s.summary}>{newsletter.summary}</Text> : null}
      </Card>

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
                onPress={() =>
                  Alert.alert(
                    attachment.name,
                    `${attachment.format} · ${attachment.sizeLabel}\n\n실제 파일 미리보기는 첨부파일 저장소 연동 단계에서 연결합니다.`,
                    [{ text: '확인' }],
                  )
                }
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
