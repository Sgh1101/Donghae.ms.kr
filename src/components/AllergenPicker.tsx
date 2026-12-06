import React, { useMemo } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { ALLERGENS } from '../data/allergens';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';

interface AllergenPickerProps {
  visible: boolean;
  /** 지금 고른 번호 (1~19 문자열) */
  selected: string[];
  onToggle: (no: string) => void;
  onClear: () => void;
  onClose: () => void;
}

/**
 * 내 알레르기 번호 선택 시트 (①난류 ~ ⑲잣).
 *  - 급식 화면 상단 '내 알레르기' 버튼으로 연다.
 *  - 고른 번호는 `useAllergies`가 기기에 저장하고, 그 접시에 ⚠️ 배지를 붙인다.
 *  - 번호·이름은 학교 급식식단 표기와 같다 (범례는 `allergens.ts` 한 곳).
 */
export default function AllergenPicker({
  visible,
  selected,
  onToggle,
  onClear,
  onClose,
}: AllergenPickerProps) {
  const c = useColors();
  const styles = useMemo(() => createStyles(c), [c]);
  const selectedSet = useMemo(() => new Set(selected), [selected]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="알레르기 설정 닫기"
        />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={styles.headerText}>
              <Text style={styles.title} accessibilityRole="header">
                내 알레르기
              </Text>
              <Text style={styles.subtitle}>
                고른 번호가 든 메뉴에 ⚠️ 표시를 해요. 급식식단의 ①~⑲ 번호와 같아요.
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="닫기"
              hitSlop={touch.hitSlop}
              style={styles.close}
            >
              <Ionicons name="close" size={22} color={c.secondaryText} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.grid}
            showsVerticalScrollIndicator={false}
            style={styles.scroll}
          >
            {ALLERGENS.map((allergen) => {
              const no = String(allergen.no);
              const on = selectedSet.has(no);
              return (
                <Pressable
                  key={no}
                  onPress={() => onToggle(no)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`${allergen.no}번 ${allergen.name}`}
                  style={({ pressed }) => [
                    styles.item,
                    {
                      backgroundColor: on ? c.blue : c.inputFill,
                      borderColor: on ? c.blue : 'transparent',
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.itemNo, { color: on ? c.white : c.secondaryText }]}>
                    {allergen.no}
                  </Text>
                  <Text
                    style={[styles.itemName, { color: on ? c.white : c.text }]}
                    numberOfLines={1}
                  >
                    {allergen.name}
                  </Text>
                  {on ? <Ionicons name="checkmark" size={14} color={c.white} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={onClear}
              accessibilityRole="button"
              accessibilityLabel="알레르기 선택 초기화"
              style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
            >
              <Text style={[styles.clearText, { color: c.secondaryText }]}>선택 안 함</Text>
            </Pressable>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="저장하고 닫기"
              style={({ pressed }) => [styles.doneBtn, { backgroundColor: c.blue }, pressed && styles.pressed]}
            >
              <Text style={[styles.doneText, { color: c.white }]}>
                {selected.length > 0 ? `${selected.length}개 저장` : '저장'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function createStyles(c: Palette) {
  return StyleSheet.create({
    backdrop: {
      flex: 1,
      justifyContent: 'flex-end',
      backgroundColor: c.overlay,
    },
    sheet: {
      backgroundColor: c.card,
      borderTopLeftRadius: radius.xl,
      borderTopRightRadius: radius.xl,
      paddingHorizontal: spacing.gutter,
      paddingTop: spacing.sm,
      paddingBottom: spacing.s24,
      maxHeight: '88%',
    },
    handle: {
      alignSelf: 'center',
      width: 36,
      height: 5,
      borderRadius: radius.pill,
      backgroundColor: c.hairline,
      marginBottom: spacing.s12,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      marginBottom: spacing.s12,
    },
    headerText: {
      flex: 1,
      gap: 4,
    },
    title: {
      ...typography.title3,
      color: c.text,
    },
    subtitle: {
      ...typography.footnote,
      color: c.secondaryText,
      lineHeight: 18,
    },
    close: {
      width: touch.min,
      height: touch.min,
      alignItems: 'center',
      justifyContent: 'center',
      marginTop: -8,
      marginRight: -8,
    },
    scroll: {
      flexGrow: 0,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.sm,
      paddingBottom: spacing.sm,
    },
    item: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 44,
      flexGrow: 0,
      flexBasis: '31.5%',
      paddingHorizontal: spacing.sm,
      borderRadius: radius.sm,
      borderWidth: 1,
    },
    itemNo: {
      ...typography.captionBold,
      fontVariant: ['tabular-nums'],
    },
    itemName: {
      ...typography.footnote,
      fontWeight: '600',
      flexShrink: 1,
    },
    pressed: {
      opacity: 0.7,
    },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.sm,
    },
    clearBtn: {
      minHeight: touch.min,
      paddingHorizontal: spacing.s12,
      justifyContent: 'center',
    },
    clearText: {
      ...typography.subhead,
      fontWeight: '600',
    },
    doneBtn: {
      flex: 1,
      minHeight: touch.min,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    doneText: {
      ...typography.headline,
    },
  });
}
