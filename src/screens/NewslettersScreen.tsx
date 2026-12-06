import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Card from '../components/Card';
import Pill from '../components/Pill';
import Screen from '../components/Screen';
import { useAuth } from '../state/AuthProvider';
import { useContent } from '../state/ContentProvider';
import type { RootStackParamList } from '../navigation/types';
import { iconSize, radius, spacing, touch, typography, useColors, type Palette } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Newsletters'>;

/**
 * 가정통신문 목록 — 학생 앱 `우리 학교`에서 들어온다.
 *
 * - 서버 모드: 교사(교장·교감)가 등록한 `newsletters` 중 내 학년 대상 글 (RLS가 거른다)
 * - 미리보기: `sample.ts`의 더미 가정통신문
 * - 누르면 상세 화면(`/newsletters/:id`)으로 이동한다
 */
export default function NewslettersScreen({ navigation }: Props) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const { newsletters, source, loading } = useContent();

  const gradeLabel = auth.classRow ? `${auth.classRow.grade}학년` : null;

  return (
    <Screen
      title="가정통신문"
      subtitle={
        source === 'server'
          ? `${auth.school?.name ?? '우리 학교'} · ${gradeLabel ? `${gradeLabel} 대상 포함` : '우리 학교'}`
          : '우리 학교 · 미리보기'
      }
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
      {loading && newsletters.length === 0 ? (
        <Card>
          <Text style={s.emptyText}>가정통신문을 불러오는 중…</Text>
        </Card>
      ) : null}

      {!loading && newsletters.length === 0 ? (
        <Card>
          <View style={s.emptyBlock}>
            <Ionicons name="mail-open-outline" size={iconSize.title} color={c.tertiaryText} />
            <Text style={s.emptyTitle}>아직 가정통신문이 없어요</Text>
            <Text style={s.emptyDescription}>
              {source === 'server'
                ? '선생님이 가정통신문을 올리면 여기에 보여요.'
                : '선생님이 가정통신문을 올리면 여기에 보여요. (지금은 미리보기예요)'}
            </Text>
          </View>
        </Card>
      ) : null}

      {newsletters.map((newsletter) => (
        <Pressable
          key={newsletter.id}
          onPress={() => navigation.navigate('NewsletterDetail', { newsletterId: newsletter.id })}
          accessibilityRole="button"
          accessibilityLabel={`${newsletter.title}, ${newsletter.date}${newsletter.isNew ? ', 새 글' : ''}`}
          style={({ pressed }) => [pressed && s.pressed]}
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
            <Text style={s.summary} numberOfLines={2}>
              {newsletter.summary || '내용을 확인해 주세요.'}
            </Text>
            <View style={s.footRow}>
              <Ionicons name="attach-outline" size={iconSize.caption} color={c.secondaryText} />
              <Text style={s.footText}>
                {newsletter.attachments.length > 0 ? `첨부 ${newsletter.attachments.length}개` : '첨부 없음'}
              </Text>
              <Ionicons name="chevron-forward" size={iconSize.caption} color={c.tertiaryText} style={s.chevron} />
            </View>
          </Card>
        </Pressable>
      ))}

      <Card>
        <View style={s.sourceNote}>
          <Ionicons name="information-circle-outline" size={iconSize.footnote} color={c.blue} />
          <Text style={s.sourceText}>
            {source === 'server'
              ? '학교에서 등록한 가정통신문이에요. 첨부파일 미리보기는 다음 단계에서 연결됩니다.'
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
    emptyTitle: { ...typography.headline, color: c.text, marginTop: spacing.sm },
    emptyDescription: { ...typography.footnote, color: c.secondaryText, textAlign: 'center' },
    emptyText: { ...typography.subhead, color: c.secondaryText, textAlign: 'center' },
    metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginBottom: spacing.sm },
    date: { ...typography.caption2, color: c.secondaryText, marginLeft: 'auto' },
    title: { ...typography.headline, color: c.text },
    summary: { ...typography.footnote, color: c.secondaryText, marginTop: spacing.xs, lineHeight: 20 },
    footRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs, marginTop: spacing.sm },
    footText: { ...typography.caption, color: c.secondaryText },
    chevron: { marginLeft: 'auto' },
    sourceNote: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
    sourceText: { ...typography.caption, color: c.secondaryText, flex: 1, lineHeight: 17 },
    cardGap: { gap: spacing.s12 },
    divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.separator, marginVertical: spacing.sm, borderRadius: radius.sm },
  });
}
