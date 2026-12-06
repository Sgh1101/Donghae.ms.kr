import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { spacing, useColors } from '../theme';

export default function LoadingSkeleton({ lines = 3 }: { lines?: number }) {
  const c = useColors();
  return (
    <View style={[styles.container, { backgroundColor: c.surface }]} accessibilityLabel="로딩 중" accessibilityRole="progressbar" accessible={true}>
      <View style={[styles.spinnerBar, { backgroundColor: c.card }]}><ActivityIndicator size="small" color={c.blue} /></View>
      {Array.from({ length: lines }).map((_, i) => (
        <View key={i} style={[styles.line, { backgroundColor: c.separator, opacity: 0.6 }]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.md, borderRadius: 20, rowGap: spacing.sm },
  spinnerBar: { height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.xs },
  line: { height: 14, borderRadius: 7 },
});
