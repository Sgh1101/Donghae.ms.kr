import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import Card from './Card';
import Pill from './Pill';
import type { DayPlan } from '../types';
import { radius, spacing, typography, useColors, type Palette } from '../theme';

/**
 * "오늘 몇 교시까지 · 하교 HH:MM" 배너
 *
 * 시간표·우리 학교 화면 위쪽에 한 줄로 붙는다. 학사일정(기말고사 4교시, 학예제 3교시)이나
 * 요일 기본값(월·수·금 6교시, 화·목 7교시)을 그대로 반영하고, 교사 확인 전 값은 그 사실을 적는다.
 * 주말·휴일에는 다음 수업일 plan을 넘겨 "다음 수업일(월) 6교시까지"로 보여 준다.
 */
export default function DayPlanBanner({ plan, label }: { plan: DayPlan; label: string }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const noClass = plan.lastPeriod === 0;

  return (
    <Card style={s.card} padded>
      <View style={s.row}>
        <View style={s.icon}>
          <Ionicons name={noClass ? 'calendar-outline' : 'time-outline'} size={20} color={c.blue} />
        </View>
        <View style={s.body}>
          <Text style={s.title} numberOfLines={1}>
            {label} {noClass ? '수업 없음' : `${plan.lastPeriod}교시까지`}
          </Text>
          <Text style={s.sub} numberOfLines={1}>
            {noClass
              ? plan.reason ?? '행사·휴업일이라 수업이 없어요'
              : `하교 ${plan.dismissal} · 조회 ${plan.homeroom?.start ?? '08:30'}`}
          </Text>
        </View>
        <Pill
          label={plan.source === 'override' ? '학사일정' : '기본 일과'}
          tone={plan.source === 'override' ? 'orange' : 'gray'}
        />
      </View>
      {plan.reason && !noClass ? (
        <Text style={s.reason}>
          {plan.reason}
          {plan.verified ? '' : ' · 선생님 확인 전 값이에요'}
        </Text>
      ) : null}
    </Card>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    card: {
      marginTop: spacing.sm,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.s12,
    },
    icon: {
      width: 36,
      height: 36,
      borderRadius: radius.sm,
      backgroundColor: c.blueSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    body: {
      flex: 1,
      minWidth: 0,
      gap: 2,
    },
    title: {
      ...typography.headline,
      color: c.text,
    },
    sub: {
      ...typography.footnote,
      color: c.secondaryText,
    },
    reason: {
      ...typography.caption,
      color: c.secondaryText,
      marginTop: spacing.sm,
    },
  });
}
