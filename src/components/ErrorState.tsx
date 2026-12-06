import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spacing, typography, touch, useColors } from '../theme';

interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export default function ErrorState({ title = '오류가 발생했어요', message, onRetry }: ErrorStateProps) {
  const c = useColors();
  return (
    <View style={[styles.container, { backgroundColor: c.redSoft }]}>
      <Ionicons name="alert-circle" size={28} color={c.red} />
      <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">{title}</Text>
      <Text style={[styles.message, { color: c.secondaryText }]}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} accessibilityRole="button" accessibilityLabel="다시 시도" style={[styles.button, { backgroundColor: c.red }]} hitSlop={touch.hitSlop}>
          <Text style={[styles.buttonText, { color: c.white }]}>다시 시도</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', padding: spacing.xl, borderRadius: 20, rowGap: spacing.sm },
  title: { ...typography.title3, fontWeight: '700' },
  message: { ...typography.body, textAlign: 'center' },
  button: { minHeight: touch.min, minWidth: touch.min, paddingHorizontal: spacing.md, borderRadius: 999, justifyContent: 'center', alignItems: 'center' },
  buttonText: { ...typography.subhead, fontWeight: '600' },
});
