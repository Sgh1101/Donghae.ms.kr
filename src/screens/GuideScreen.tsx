import React, { useMemo } from 'react';
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import Card from '../components/Card';
import Pill from '../components/Pill';
import Screen from '../components/Screen';
import SectionHeader from '../components/SectionHeader';
import {
  campusBuildings,
  counselingGuide,
  departmentGuides,
  guideSourceNote,
  pointPolicy,
  schoolAddress,
  schoolContacts,
  volunteerHours,
} from '../data/schoolGuide';
import type { RootStackParamList } from '../navigation/types';
import { iconSize, radius, spacing, touch, typography, useColors, type Palette } from '../theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Guide'>;

const CONTACT_ICON = {
  call: 'call-outline',
  business: 'business-outline',
  restaurant: 'restaurant-outline',
} as const;

/** 대표번호로 전화를 건다. 웹·시뮬레이터처럼 전화 앱이 없으면 번호를 보여 준다. */
async function callNumber(phone: string, name: string) {
  const digits = phone.replace(/[^0-9+]/g, '');
  try {
    await Linking.openURL(`tel:${digits}`);
  } catch {
    Alert.alert(`${name}에 전화를 걸 수 없어요`, `번호를 복사해 직접 걸어 주세요.\n${phone}`, [
      { text: '확인' },
    ]);
  }
}

/**
 * 학교 생활 안내 — `/guide`
 *
 * 조사보고 P7: 부서 연락처(교무실·행정실·급식실), 교실 배치도, 상·벌점 기준이 모두 공개돼 있는데
 * 앱에는 없었다. "출결은 어디에 물어보지?" · "보건실 어디?" · "몇 점이면 선도위원회?"를 앱에서 끝낸다.
 *
 * ⚠️ 교사·직원 개인 이름과 개인 번호는 넣지 않는다 — 학교 대표번호와 부서명만.
 */
export default function GuideScreen({ navigation }: Props) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <Screen
      title="학교 생활 안내"
      subtitle="문의처 · 교내 공간 · 상벌점"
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
      {/* 대표 연락처 — 누르면 전화 앱 */}
      <Card padded={false} style={s.listCard}>
        {schoolContacts.map((contact, index) => (
          <Pressable
            key={contact.id}
            onPress={() => void callNumber(contact.phone, contact.name)}
            accessibilityRole="link"
            accessibilityLabel={`${contact.name}에 전화 걸기, ${contact.display}`}
            accessibilityHint="기기의 전화 앱으로 연결해요"
            style={({ pressed }) => [
              s.contactRow,
              index < schoolContacts.length - 1 && s.divider,
              pressed && s.pressed,
            ]}
          >
            <View style={s.contactIcon}>
              <Ionicons name={CONTACT_ICON[contact.icon]} size={iconSize.body} color={c.blue} />
            </View>
            <View style={s.contactText}>
              <View style={s.contactTitleRow}>
                <Text style={s.contactName}>{contact.name}</Text>
                <Text style={s.contactNumber}>{contact.display}</Text>
              </View>
              <Text style={s.contactPurpose}>{contact.purpose}</Text>
            </View>
            <Ionicons name="call" size={iconSize.footnote} color={c.blue} />
          </Pressable>
        ))}
      </Card>
      <Text style={s.addressText}>
        {schoolAddress.address} · FAX {schoolAddress.fax}
      </Text>

      {/* 부서별 문의 */}
      <SectionHeader title="어디에 물어보지?" caption="교무분장 기준" />
      <Card padded={false} style={s.listCard}>
        {departmentGuides.map((guide, index) => (
          <View
            key={`${guide.topic}-${guide.department}`}
            style={[s.departmentRow, index < departmentGuides.length - 1 && s.divider]}
          >
            <Text style={s.departmentTopic}>{guide.topic}</Text>
            <Text style={s.departmentName}>{guide.department}</Text>
          </View>
        ))}
      </Card>
      <Text style={s.captionNote}>부서로 직접 찾아가기 어려우면 교무실(051-555-4456)로 물어보세요.</Text>

      {/* 교내 공간 */}
      <SectionHeader title="교내 공간" caption="교실 배치도 기준" />
      {campusBuildings.map((building) => (
        <Card key={building.id} style={s.buildingCard}>
          <View style={s.buildingHeader}>
            <View style={s.buildingIcon}>
              <Ionicons name="business-outline" size={iconSize.footnote} color={c.purpleOnSoft} />
            </View>
            <View style={s.buildingTitleBlock}>
              <Text style={s.buildingName}>{building.name}</Text>
              <Text style={s.buildingHint}>{building.hint}</Text>
            </View>
          </View>
          <View style={s.floorList}>
            {building.floors.map((floor) => (
              <View key={floor.floor} style={s.floorRow}>
                <Text style={s.floorLabel}>{floor.floor}</Text>
                <Text style={s.floorSpaces}>{floor.spaces.join(' · ')}</Text>
              </View>
            ))}
          </View>
        </Card>
      ))}

      {/* 상담 */}
      <SectionHeader title="상담 · Wee Class" caption={counselingGuide.booking} />
      <Card>
        <View style={s.infoRow}>
          <Ionicons name="location-outline" size={iconSize.footnote} color={c.secondaryText} />
          <Text style={s.infoLabel}>위치</Text>
          <Text style={s.infoValue}>{counselingGuide.place}</Text>
        </View>
        <View style={s.infoRow}>
          <Ionicons name="time-outline" size={iconSize.footnote} color={c.secondaryText} />
          <Text style={s.infoLabel}>상담 시간</Text>
          <Text style={s.infoValue}>{counselingGuide.hours}</Text>
        </View>
        <View style={s.stepRow}>
          {counselingGuide.steps.map((step, index) => (
            <View key={step} style={s.step}>
              <View style={s.stepNumber}>
                <Text style={s.stepNumberText}>{index + 1}</Text>
              </View>
              <Text style={s.stepText}>{step}</Text>
            </View>
          ))}
        </View>
        <Text style={s.noteText}>{counselingGuide.note}</Text>
      </Card>

      {/* 상·벌점 */}
      <SectionHeader title="상·벌점" caption="학교생활규정 기준" />
      <Card>
        <View style={s.lateBox}>
          <View style={s.lateHeader}>
            <Ionicons name="alarm-outline" size={iconSize.footnote} color={c.orangeOnSoft} />
            <Text style={s.lateTitle}>지각 기준 {pointPolicy.lateWindow}</Text>
          </View>
          <Text style={s.lateNote}>{pointPolicy.lateNote}</Text>
        </View>

        {pointPolicy.deductions.map((group) => (
          <View key={group.points} style={s.pointGroup}>
            <Pill label={`벌점 ${group.points}점`} tone={group.points === 1 ? 'orange' : 'red'} />
            <View style={s.pointItems}>
              {group.items.map((item) => (
                <Text key={item} style={s.pointItem}>
                  · {item}
                </Text>
              ))}
            </View>
          </View>
        ))}

        <View style={s.rewardRow}>
          <Pill label="상점" tone="green" />
          <Text style={s.rewardText}>{pointPolicy.rewards}</Text>
        </View>

        <View style={s.thresholdList}>
          {pointPolicy.thresholds.map((threshold) => (
            <View key={threshold.points} style={s.thresholdRow}>
              <Text style={[s.thresholdPoints, { color: threshold.tone === 'red' ? c.redOnSoft : c.orangeOnSoft }]}>
                {threshold.points}점
              </Text>
              <Text style={s.thresholdAction}>{threshold.action}</Text>
            </View>
          ))}
        </View>

        <View style={s.offsetBox}>
          <Text style={s.offsetTitle}>벌점 상쇄 프로그램</Text>
          {pointPolicy.offsets.map((offset) => (
            <View key={offset.activity} style={s.offsetRow}>
              <Text style={s.offsetActivity}>{offset.activity}</Text>
              <Text style={s.offsetPoints}>{offset.points}</Text>
            </View>
          ))}
        </View>
      </Card>

      {/* 봉사 인정 시수 */}
      <SectionHeader title="봉사 인정 시수" caption="교내 봉사" />
      <Card padded={false} style={s.listCard}>
        {volunteerHours.map((row, index) => (
          <View key={row.activity} style={[s.departmentRow, index < volunteerHours.length - 1 && s.divider]}>
            <Text style={s.volunteerActivity}>{row.activity}</Text>
            <Text style={s.volunteerHours}>{row.hours}</Text>
          </View>
        ))}
      </Card>

      <Card>
        <View style={s.sourceRow}>
          <Ionicons name="information-circle-outline" size={iconSize.footnote} color={c.blue} />
          <Text style={s.sourceText}>{guideSourceNote}</Text>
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
    listCard: { overflow: 'hidden' },
    divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.separator },
    contactRow: {
      minHeight: touch.min + spacing.md,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.s12,
    },
    contactIcon: {
      width: touch.min - spacing.xs,
      height: touch.min - spacing.xs,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.sm,
      backgroundColor: c.blueSoft,
    },
    contactText: { flex: 1, minWidth: 0, gap: 2 },
    contactTitleRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
    contactName: { ...typography.headline, color: c.text },
    contactNumber: { ...typography.subhead, fontWeight: '600', color: c.blue },
    contactPurpose: { ...typography.caption, color: c.secondaryText },
    addressText: { ...typography.caption, color: c.secondaryText, marginTop: spacing.sm, textAlign: 'center' },
    departmentRow: {
      minHeight: touch.min,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.s12,
    },
    departmentTopic: { ...typography.footnote, color: c.text, flex: 1 },
    departmentName: { ...typography.footnote, fontWeight: '600', color: c.secondaryText },
    captionNote: { ...typography.caption, color: c.secondaryText, marginTop: spacing.sm, lineHeight: 16 },
    buildingCard: { marginBottom: spacing.sm },
    buildingHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm },
    buildingIcon: {
      width: 28,
      height: 28,
      borderRadius: radius.sm,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.purpleSoft,
    },
    buildingTitleBlock: { flex: 1, gap: 1 },
    buildingName: { ...typography.subhead, fontWeight: '700', color: c.text },
    buildingHint: { ...typography.caption, color: c.secondaryText },
    floorList: { gap: spacing.xs },
    floorRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    floorLabel: { ...typography.caption, fontWeight: '600', color: c.secondaryText, width: 28 },
    floorSpaces: { ...typography.caption, color: c.text, flex: 1, lineHeight: 17 },
    infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.xs },
    infoLabel: { ...typography.footnote, color: c.secondaryText, width: 60 },
    infoValue: { ...typography.footnote, fontWeight: '600', color: c.text, flex: 1 },
    stepRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.sm },
    step: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xxs,
      backgroundColor: c.surface,
      borderRadius: radius.pill,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
    },
    stepNumber: {
      width: 16,
      height: 16,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: c.blue,
    },
    stepNumberText: { ...typography.caption2, fontWeight: '700', color: c.white },
    stepText: { ...typography.caption, color: c.text },
    noteText: { ...typography.caption, color: c.secondaryText, marginTop: spacing.sm, lineHeight: 17 },
    lateBox: {
      backgroundColor: c.orangeSoft,
      borderRadius: radius.sm,
      padding: spacing.s12,
      marginBottom: spacing.md,
      gap: 2,
    },
    lateHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    lateTitle: { ...typography.subhead, fontWeight: '700', color: c.orangeOnSoft },
    lateNote: { ...typography.caption, color: c.orangeOnSoft, lineHeight: 16 },
    pointGroup: { marginBottom: spacing.md, gap: spacing.xs },
    pointItems: { gap: 2 },
    pointItem: { ...typography.footnote, color: c.text, lineHeight: 19 },
    rewardRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md },
    rewardText: { ...typography.footnote, color: c.text, flex: 1 },
    thresholdList: { gap: spacing.xs, marginBottom: spacing.md },
    thresholdRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    thresholdPoints: { ...typography.headline, width: 48 },
    thresholdAction: { ...typography.footnote, fontWeight: '600', color: c.text, flex: 1 },
    offsetBox: {
      backgroundColor: c.surface,
      borderRadius: radius.sm,
      padding: spacing.s12,
      gap: spacing.xs,
    },
    offsetTitle: { ...typography.captionBold, color: c.secondaryText },
    offsetRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    offsetActivity: { ...typography.caption, color: c.text, flex: 1 },
    offsetPoints: { ...typography.caption, fontWeight: '700', color: c.greenOnSoft },
    volunteerActivity: { ...typography.footnote, color: c.text, flex: 1 },
    volunteerHours: { ...typography.footnote, fontWeight: '600', color: c.secondaryText },
    sourceRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
    sourceText: { ...typography.caption, color: c.secondaryText, flex: 1, lineHeight: 17 },
  });
}
