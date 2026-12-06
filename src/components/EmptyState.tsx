import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { spacing, typography, useColors } from '../theme';

interface EmptyStateProps {
  title: string;
  description?: string;
  iconName?: React.ComponentProps<typeof Ionicons>['name'];
  actionLabel?: string;
  onAction?: () => void;
}

export default function EmptyState({ title, description, iconName = 'document-outline', actionLabel, onAction }: EmptyStateProps) {
  const c = useColors();
  return (
    <View style={[styles.container, { borderColor: c.separator }]}>
      <Ionicons name={iconName} size={36} color={c.tertiaryText} />
      <Text style={[styles.title, { color: c.text }]} accessibilityRole="header">{title}</Text>
      {description ? <Text style={[styles.description, { color: c.secondaryText }]}>{description}</Text> : null}
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" accessibilityLabel={actionLabel} style={[styles.action, { backgroundColor: c.blue }]}>
          <Text style={[styles.actionText, { color: c.white }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center', padding: spacing.xl, borderWidth: 1, borderStyle: 'dashed', borderRadius: 20, rowGap: spacing.sm },
  title: { ...typography.title3, fontWeight: '700', textAlign: 'center' },
  description: { ...typography.body, textAlign: 'center' },
  action: { minHeight: 44, minWidth: 44, paddingHorizontal: spacing.md, justifyContent: 'center', alignItems: 'center', borderRadius: 999, marginTop: spacing.sm },
  actionText: { ...typography.subhead, fontWeight: '600' },
});
