import React from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Card from '../components/Card';
import Pill, { type PillTone } from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import {
  academicEvents,
  principalMessage,
  schoolNotices,
  schoolProfile,
  todayMeal,
} from '../data/sample';
import { palette, spacing, typography } from '../theme';
import type { AcademicEventKind, NoticeCategory } from '../types';

const CATEGORY_TONE: Record<NoticeCategory, PillTone> = {
  학사: 'blue',
  행사: 'purple',
  안전: 'orange',
  일반: 'gray',
};

const EVENT_TONE: Record<AcademicEventKind, PillTone> = {
  시험: 'red',
  행사: 'purple',
  방학: 'green',
  기타: 'gray',
};

function showComingSoon(title: string) {
  Alert.alert(title, '상세 화면은 Phase 2에서 연결됩니다.');
}

export default function SchoolScreen() {
  return (
    <Screen title="우리 학교" subtitle={`${schoolProfile.name} · ${schoolProfile.region}`}>
      {/* 다가오는 학사일정 */}
      <View style={styles.ddayRow}>
        {academicEvents.map((event) => (
          <Pressable
            key={event.id}
            onPress={() => showComingSoon(event.title)}
            accessibilityRole="button"
            accessibilityLabel={`${event.title}, ${event.dday}일 남음`}
            style={({ pressed }) => [styles.ddayCard, pressed && styles.pressed]}
          >
            <Pill label={event.kind} tone={EVENT_TONE[event.kind]} />
            <Text style={styles.ddayNumber}>D-{event.dday}</Text>
            <Text style={styles.ddayTitle} numberOfLines={2}>
              {event.title}
            </Text>
            <Text style={styles.ddayDate}>{event.date}</Text>
          </Pressable>
        ))}
      </View>

      {/* 교장 선생님 말씀 */}
      <SectionHeader title="교장 선생님 말씀" caption={principalMessage.date} />
      <Card>
        <View style={styles.quoteRow}>
          <Ionicons name="chatbox-ellipses-outline" size={22} color={palette.blue} />
          <Text style={styles.quoteTitle}>{principalMessage.title}</Text>
        </View>
        <Text style={styles.quoteBody}>{principalMessage.message}</Text>
        <Text style={styles.quoteAuthor}>— {principalMessage.author}</Text>
      </Card>

      {/* 오늘의 급식 */}
      <SectionHeader title="오늘의 급식" caption={`${todayMeal.date} · ${todayMeal.type}`} />
      <Card>
        <View style={styles.mealHeader}>
          <View>
            <Text style={styles.mealType}>{todayMeal.type}</Text>
            <Text style={styles.mealCalories}>{todayMeal.calories}</Text>
          </View>
          <Pill label="NEIS 연동 예정" tone="green" />
        </View>
        <View style={styles.mealList}>
          {todayMeal.dishes.map((dish) => (
            <View key={dish} style={styles.mealItem}>
              <View style={styles.mealDot} />
              <Text style={styles.mealDish}>{dish}</Text>
            </View>
          ))}
        </View>
        <Text style={styles.allergen}>알레르기 유발 식품: {todayMeal.allergens.join(', ')}</Text>
        {todayMeal.note ? <Text style={styles.mealNote}>{todayMeal.note}</Text> : null}
      </Card>

      {/* 학교 공지 */}
      <SectionHeader
        title="학교 공지"
        actionLabel="모두 보기"
        onPressAction={() => showComingSoon('학교 공지 전체 보기')}
      />
      <Card padded={false} style={styles.noticeCard}>
        {schoolNotices.map((notice, index) => (
          <Pressable
            key={notice.id}
            onPress={() => showComingSoon(notice.title)}
            accessibilityRole="button"
            accessibilityLabel={notice.title}
            style={({ pressed }) => [
              styles.noticeRow,
              index < schoolNotices.length - 1 && styles.noticeDivider,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.noticeTop}>
              <Pill label={notice.category} tone={CATEGORY_TONE[notice.category]} />
              {notice.isNew ? <Pill label="NEW" tone="red" solid /> : null}
              <Text style={styles.noticeDate}>{notice.date}</Text>
            </View>
            <Text style={styles.noticeTitle}>{notice.title}</Text>
            <Text style={styles.noticeSummary} numberOfLines={2}>
              {notice.summary}
            </Text>
          </Pressable>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  ddayRow: {
    flexDirection: 'row',
    gap: 10,
  },
  ddayCard: {
    flex: 1,
    backgroundColor: palette.card,
    borderRadius: 18,
    padding: 12,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    elevation: 2,
  },
  pressed: {
    opacity: 0.6,
  },
  ddayNumber: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.5,
    color: palette.text,
    marginTop: spacing.sm,
  },
  ddayTitle: {
    ...typography.footnote,
    fontWeight: '600',
    color: palette.text,
    marginTop: 2,
  },
  ddayDate: {
    fontSize: 11,
    color: palette.tertiaryText,
    marginTop: 2,
  },
  quoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  quoteTitle: {
    ...typography.headline,
    color: palette.text,
    flex: 1,
  },
  quoteBody: {
    ...typography.subhead,
    color: palette.secondaryText,
    lineHeight: 23,
  },
  quoteAuthor: {
    ...typography.footnote,
    color: palette.tertiaryText,
    marginTop: spacing.md,
    textAlign: 'right',
  },
  mealHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  mealType: {
    ...typography.headline,
    color: palette.text,
  },
  mealCalories: {
    ...typography.footnote,
    color: palette.tertiaryText,
    marginTop: 2,
  },
  mealList: {
    gap: 8,
  },
  mealItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mealDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: palette.blue,
  },
  mealDish: {
    ...typography.body,
    color: palette.text,
  },
  allergen: {
    ...typography.footnote,
    color: palette.secondaryText,
    marginTop: spacing.md,
  },
  mealNote: {
    fontSize: 12,
    color: palette.tertiaryText,
    marginTop: 6,
  },
  noticeCard: {
    overflow: 'hidden',
  },
  noticeRow: {
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  noticeDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.separator,
  },
  noticeTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  noticeDate: {
    ...typography.footnote,
    fontSize: 12,
    color: palette.tertiaryText,
    marginLeft: 'auto',
  },
  noticeTitle: {
    ...typography.body,
    fontWeight: '600',
    color: palette.text,
  },
  noticeSummary: {
    ...typography.footnote,
    color: palette.secondaryText,
    marginTop: 3,
  },
});
