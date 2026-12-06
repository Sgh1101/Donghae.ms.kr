import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Card from './Card';
import Pill from './Pill';
import ProgressBar from './ProgressBar';
import { fetchNewsletterStatus, type NewsletterStatusRow } from '../data/supabaseRepo';
import { describeSupabaseError } from '../lib/supabase';
import { useAuth } from '../state/AuthProvider';
import { radius, spacing, typography, useColors, type Palette } from '../theme';
import { deadlineInfo } from '../utils/deadline';

/**
 * 가정통신문 동의·제출 현황 — 담임·관리자용
 *
 * - 서버: `newsletters`(requires_response) + `newsletter_submissions`(0006)를 읽어
 *   통신문별 **제출 / 대상 인원**을 보여 준다. RLS가 담임=담당 반, 교장·교감=학교 전체로 좁힌다.
 * - 미리보기: 화면 확인용 더미 두 줄.
 */
export default function NewsletterStatusCard() {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();
  const serverMode = auth.serverMode;
  const [rows, setRows] = useState<NewsletterStatusRow[]>([]);
  const [loading, setLoading] = useState(serverMode);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!serverMode) return undefined;
    let alive = true;
    setLoading(true);
    fetchNewsletterStatus(3)
      .then((items) => {
        if (!alive) return;
        setRows(items);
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
  }, [serverMode]);

  const preview: NewsletterStatusRow[] = [
    { newsletterId: 'preview-1', title: '겨울방학 생활 안내', responseKind: '제출', responseDeadline: null, submitted: 18, eligible: 24 },
    { newsletterId: 'preview-2', title: '스마트기기 활용 동의', responseKind: '동의', responseDeadline: null, submitted: 21, eligible: 24 },
  ];
  const items = serverMode ? rows : preview;

  return (
    <Card>
      <View style={s.header}>
        <View style={s.headerText}>
          <Text style={s.title}>가정통신문 회신 현황</Text>
          <Text style={s.caption}>
            동의·제출이 필요한 통신문의 제출 인원이에요. 앱에서 체크한 자기 기록 기준이에요.
          </Text>
        </View>
        <Pill label={serverMode ? '서버' : '미리보기'} tone={serverMode ? 'green' : 'gray'} />
      </View>

      {loading ? <Text style={s.empty}>현황을 불러오는 중…</Text> : null}
      {error ? <Text style={s.error}>{error}</Text> : null}
      {!loading && !error && items.length === 0 ? (
        <Text style={s.empty}>동의·제출이 필요한 가정통신문이 없어요.</Text>
      ) : null}

      {!loading &&
        items.map((item) => {
          const total = Math.max(item.eligible, item.submitted, 1);
          const missing = Math.max(item.eligible - item.submitted, 0);
          const rate = item.eligible > 0 ? item.submitted / total : 0;
          const deadline = item.responseDeadline ? deadlineInfo(item.responseDeadline) : null;
          return (
            <View key={item.newsletterId} style={s.row}>
              <View style={s.rowTop}>
                <Text style={s.rowTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Pill label={item.responseKind} tone={item.responseKind === '제출' ? 'blue' : 'purple'} />
                {deadline ? (
                  <Pill
                    label={deadline.label}
                    tone={deadline.days <= 1 ? 'red' : deadline.days <= 3 ? 'orange' : 'gray'}
                  />
                ) : null}
              </View>
              <ProgressBar value={rate} />
              <View style={s.rowFoot}>
                <Text style={[s.count, { color: c.greenOnSoft }]}>제출 {item.submitted}명</Text>
                <Text style={s.count}>미제출 {missing}명</Text>
                <Text style={s.total}>/ 대상 {item.eligible}명</Text>
              </View>
            </View>
          );
        })}

      <View style={s.noteRow}>
        <Ionicons name="information-circle-outline" size={13} color={c.secondaryText} />
        <Text style={s.note}>
          앱 체크는 학생·학부모의 자기 기록이에요. 실제 서류 수합 여부는 학교에서 확인해 주세요.
        </Text>
      </View>
    </Card>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    headerText: { flex: 1, gap: 2 },
    title: { ...typography.headline, color: c.text },
    caption: { ...typography.caption, color: c.secondaryText, lineHeight: 16 },
    empty: { ...typography.footnote, color: c.secondaryText },
    error: { ...typography.footnote, color: c.orangeOnSoft, lineHeight: 18 },
    row: { gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.separator },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    rowTitle: { ...typography.subhead, fontWeight: '600', color: c.text, flex: 1, minWidth: 0 },
    rowFoot: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    count: { ...typography.caption, color: c.secondaryText },
    total: { ...typography.caption2, color: c.tertiaryText, marginLeft: 'auto' },
    noteRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs, marginTop: spacing.xs },
    note: { ...typography.caption2, color: c.secondaryText, flex: 1, lineHeight: 15 },
    pressed: { opacity: 0.7 },
    badge: { borderRadius: radius.pill },
  });
}
