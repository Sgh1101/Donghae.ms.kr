import React from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { spacing, typography, useColors } from '../theme';

export interface BoardItem {
  id: string;
  title: string;
  date: string;
  category?: string;
  isNew?: boolean;
  isRead?: boolean;
}

interface BoardListProps {
  items: BoardItem[];
  onPressItem?: (item: BoardItem) => void;
  onEndReached?: () => void;
}

export default function BoardList({ items, onPressItem, onEndReached }: BoardListProps) {
  const c = useColors();
  return (
    <FlatList<BoardItem>
      data={items}
      keyExtractor={(it) => it.id}
      onEndReached={onEndReached}
      renderItem={({ item }) => (
        <Pressable style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.cardPressed : c.card, borderBottomColor: c.separator }]} onPress={() => onPressItem?.(item)} accessibilityRole="button" accessibilityLabel={item.title}>
          <View style={styles.textGroup}>
            <Text style={[styles.title, { color: c.text }]} numberOfLines={1}>{item.isNew ? 'NEW  ' : ''}{item.title}</Text>
            <Text style={[styles.meta, { color: c.secondaryText }]}>{item.category ? item.category + ' · ' : ''}{item.date}</Text>
          </View>
          {item.isRead ? <Text style={[styles.read, { color: c.tertiaryText }]}>읽음</Text> : null}
        </Pressable>
      )}
      ItemSeparatorComponent={() => <View style={[styles.separator, { backgroundColor: c.separator }]} />}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingVertical: 11, paddingHorizontal: spacing.md, gap: spacing.sm, borderBottomWidth: 1 },
  textGroup: { flex: 1 },
  title: { ...typography.body },
  meta: { ...typography.footnote, marginTop: 2 },
  read: { ...typography.footnote },
  separator: { height: StyleSheet.hairlineWidth, marginLeft: spacing.md },
});
