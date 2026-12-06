import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { requestNeisSync } from '../data/supabaseRepo';
import type { TeacherRole } from '../data/teacher';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';

function iso(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** 이번 달 1일 ~ 다음 달 말. Edge Function의 기본 구간과 같다. */
function syncRange(now = new Date()): { from: string; to: string } {
  const from = new Date(now.getFullYear(), now.getMonth(), 1);
  const to = new Date(now.getFullYear(), now.getMonth() + 2, 0);
  return { from: iso(from), to: iso(to) };
}

/**
 * 교장·교감이 나이스 일정을 서버로 가져오는 패널.
 * 인증키는 앱에 없고, 함수가 없거나 0017이 없으면 안내만 보여 준다.
 */
export default function NeisSyncPanel({
  role,
  serverMode,
}: {
  role: TeacherRole;
  serverMode: boolean;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const range = useMemo(() => syncRange(), []);
  const allowed = role === 'principal' || role === 'vice_principal';
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const run = async () => {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      setNotice(await requestNeisSync(range.from, range.to));
    } catch (syncError) {
      setError(syncError instanceof Error ? syncError.message : '가져오지 못했어요.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={s.wrap}>
      <Text style={s.body}>
        학사일정, 급식, 반별 시간표를 나이스에서 학교 서버로 가져옵니다. 인증키는 앱에 들어가지 않고, 가져온 뒤에는 학생·학부모·교사 화면이 그 표를 읽습니다.
      </Text>
      <Text style={s.meta}>
        기간 {range.from} ~ {range.to}
      </Text>
      {!serverMode ? <Text style={s.note}>미리보기예요. 서버에 연결되면 교장·교감이 가져올 수 있어요.</Text> : null}
      {serverMode && !allowed ? <Text style={s.note}>나이스 동기화는 교장·교감만 할 수 있어요.</Text> : null}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="나이스에서 가져오기"
        disabled={!serverMode || !allowed || busy}
        onPress={() => void run()}
        style={({ pressed }) => [s.button, (!serverMode || !allowed || busy) && s.disabled, pressed && s.pressed]}
      >
        <Text style={s.buttonText}>{busy ? '가져오는 중' : '나이스에서 가져오기'}</Text>
      </Pressable>
      {notice ? <Text style={s.ok}>{notice}</Text> : null}
      {error ? <Text style={s.err}>{error}</Text> : null}
      <Text style={s.note}>함수나 0017 표가 없으면 기존 식단 스냅샷과 빈 시간표를 유지합니다. 실DB에는 이 버튼만으로 적용되지 않습니다.</Text>
    </View>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    wrap: { gap: spacing.s12 },
    body: { ...typography.body, color: c.text, lineHeight: 22 },
    meta: { ...typography.footnote, color: c.secondaryText },
    note: { ...typography.footnote, color: c.secondaryText, lineHeight: 20 },
    button: {
      alignSelf: 'flex-start',
      minHeight: touch.min,
      paddingHorizontal: spacing.md,
      borderRadius: radius.md,
      backgroundColor: c.blueSolid,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonText: { ...typography.subhead, fontWeight: '600', color: c.white },
    ok: { ...typography.footnote, color: c.blueOnSoft, lineHeight: 20 },
    err: { ...typography.footnote, color: c.orangeOnSoft, lineHeight: 20 },
    disabled: { opacity: 0.45 },
    pressed: { opacity: 0.7 },
  });
}
