import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import type { ComponentProps } from 'react';

import Card from './Card';
import Pill from './Pill';
import {
  attachmentExtension,
  formatBytes,
  MAX_ATTACHMENT_BYTES,
  parsePickedAttachment,
  serializePickedAttachment,
} from '../data/attachments';
import {
  CAPABILITY_ROWS,
  capabilitiesFor,
  TEACHER_ROLE_META,
  teacherRoster,
  type CapabilityRow,
  type TeacherCapabilities,
  type TeacherFormDef,
  type TeacherFormField,
  type TeacherRole,
  type TeacherRosterEntry,
} from '../data/teacher';
import { radius, spacing, touch, typography, useColors, type Palette } from '../theme';
import { useAuth } from '../state/AuthProvider';

type IconName = ComponentProps<typeof Ionicons>['name'];

/* ------------------------------------------------------------------ *
 * 직급 배지
 * ------------------------------------------------------------------ */

export function RoleBadge({ role, compact = false }: { role: TeacherRole; compact?: boolean }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const meta = TEACHER_ROLE_META[role];

  return (
    <View style={s.badgeRow}>
      <Pill label={`${meta.label} 권한`} tone={meta.tone} solid />
      {!compact ? <Text style={s.badgeScope}>{meta.scope}</Text> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * 직급 미리보기 전환 (교장·교감·담임·교과)
 * ------------------------------------------------------------------ */

export function RoleSwitcher({
  value,
  onChange,
  roles,
}: {
  value: TeacherRole;
  onChange: (role: TeacherRole) => void;
  roles: TeacherRole[];
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <View style={s.switcher} accessibilityRole="tablist" accessibilityLabel="직급 미리보기">
      {roles.map((role) => {
        const meta = TEACHER_ROLE_META[role];
        const active = role === value;
        return (
          <Pressable
            key={role}
            onPress={() => onChange(role)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${meta.label} 권한으로 보기`}
            style={({ pressed }) => [s.switchChip, active && s.switchChipActive, pressed && s.pressed]}
          >
            <Text style={[s.switchText, active && s.switchTextActive]}>{meta.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * 미리보기 안내
 * ------------------------------------------------------------------ */

export function PreviewBanner({ note }: { note?: string }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const auth = useAuth();

  if (auth.serverMode) {
    return (
      <View style={[s.notice, s.noticeLive]} accessibilityRole="summary">
        <Ionicons name="cloud-done-outline" size={18} color={c.greenOnSoft} />
        <Text style={[s.noticeText, s.noticeTextLive]}>
          실서버 연결됨 · 저장·승인이 Supabase에 바로 반영돼요.
        </Text>
      </View>
    );
  }

  return (
    <View style={s.notice} accessibilityRole="summary">
      <Ionicons name="information-circle-outline" size={18} color={c.blueOnSoft} />
      <Text style={s.noticeText}>
        {note ?? '화면 미리보기 · Supabase에 연결되기 전이라 저장·승인 처리되지 않아요.'}
      </Text>
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * 요약 숫자 카드
 * ------------------------------------------------------------------ */

export function StatCard({ label, value, caption }: { label: string; value: string | number; caption?: string }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <View style={s.stat}>
      <Text style={s.statLabel}>{label}</Text>
      <Text style={s.statValue}>{value}</Text>
      {caption ? <Text style={s.statCaption}>{caption}</Text> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * 직급별 권한 목록
 * ------------------------------------------------------------------ */

export function PermissionList({ caps, rows = CAPABILITY_ROWS }: { caps: TeacherCapabilities; rows?: CapabilityRow[] }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <View style={s.permissionList}>
      {rows.map((row) => {
        const allowed = caps[row.key];
        return (
          <View key={row.key} style={s.permissionRow} accessible accessibilityLabel={`${row.label}, ${allowed ? '가능' : '불가'}`}>
            <Ionicons
              name={allowed ? 'checkmark-circle' : 'close-circle-outline'}
              size={18}
              color={allowed ? c.greenOnSoft : c.tertiaryText}
            />
            <Text style={[s.permissionText, !allowed && s.permissionTextOff]} numberOfLines={2}>
              {row.label}
            </Text>
            {allowed && row.note ? <Pill label={row.note} tone="gray" /> : null}
            {!allowed && row.noteWhenOff ? (
              <Text style={s.permissionHint} numberOfLines={1}>
                {row.noteWhenOff}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * 시간표 관리자 권한 — 교장·교감이 특정 선생님에게 켜고 끈다
 * ------------------------------------------------------------------ */

/**
 * `profiles.can_manage_timetable` 배지 목록 (미리보기)
 *
 * - 실제 권한은 서버(RLS)가 강제한다. 여기서 켜고 끄는 값은 화면 상태일 뿐 저장되지 않는다.
 * - 켤 수 있는 사람은 교장·교감(`canGrant`)뿐이다. 담임·교과는 배지만 확인한다.
 */
export function TimetableManagerList({
  canGrant,
  compact = false,
  entries,
  onToggle,
}: {
  canGrant: boolean;
  compact?: boolean;
  /** 서버에서 읽은 선생님 목록 (없으면 미리보기 명단) */
  entries?: TeacherRosterEntry[];
  /** 실제 저장 — 없으면 미리보기 */
  onToggle?: (profileId: string, enabled: boolean) => Promise<void>;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const [roster, setRoster] = useState<TeacherRosterEntry[]>(() => (entries ?? teacherRoster).map((item) => ({ ...item })));
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (entries) setRoster(entries.map((item) => ({ ...item })));
  }, [entries]);

  const managerCount = roster.filter((item) => item.canManageTimetable).length;

  const toggle = async (entry: TeacherRosterEntry) => {
    if (!canGrant) {
      setMessage('교장·교감만 시간표 관리자 권한을 켜고 끌 수 있어요.');
      return;
    }
    const nextEnabled = !entry.canManageTimetable;
    if (onToggle) {
      try {
        await onToggle(entry.id, nextEnabled);
        setRoster((previous) =>
          previous.map((item) => (item.id === entry.id ? { ...item, canManageTimetable: nextEnabled } : item)),
        );
        setMessage(`${entry.name} 선생님의 시간표 관리자 권한을 ${nextEnabled ? '켰' : '껐'}어요. (서버 저장됨)`);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : '권한을 바꾸지 못했어요.');
      }
      return;
    }
    setRoster((previous) =>
      previous.map((item) =>
        item.id === entry.id ? { ...item, canManageTimetable: nextEnabled } : item,
      ),
    );
    setMessage(
      `미리보기 · ${entry.name} 선생님의 시간표 관리자 권한을 ${
        nextEnabled ? '켰' : '껐'
      }어요. 실제 저장은 Supabase 연결 후 set_timetable_manager()가 처리해요.`,
    );
  };

  return (
    <View style={s.managerWrap}>
      <View style={s.groupHeader}>
        <View style={s.managerTitleWrap}>
          <Text style={s.groupTitle}>시간표 관리자 권한</Text>
          <Text style={s.groupCaption}>
            특정 선생님에게 전교 시간표(보강·결강·단축·특별실)를 등록할 수 있는 권한을 줘요.
            교장·교감만 켜고 끌 수 있어요.
          </Text>
        </View>
        <Pill label={`${managerCount}명 위임`} tone={managerCount > 0 ? 'purple' : 'gray'} />
      </View>

      <View style={s.managerList}>
        {roster.map((entry, index) => (
          <View
            key={entry.id}
            style={[s.managerRow, index === roster.length - 1 && s.managerRowLast]}
          >
            <View style={s.managerAvatar}>
              <Text style={s.managerAvatarText}>{entry.name.slice(0, 1)}</Text>
            </View>
            <View style={s.managerText}>
              <View style={s.managerNameRow}>
                <Text style={s.approvalTitle}>{entry.name} 선생님</Text>
                {entry.canManageTimetable ? (
                  <Pill label="시간표 관리자" tone="purple" solid />
                ) : null}
              </View>
              <Text style={s.approvalSubtitle}>
                {entry.subject} · {entry.homeroomClass ? `담임 ${entry.homeroomClass}` : '교과 전담'}
              </Text>
            </View>
            {canGrant ? (
              <Pressable
                onPress={() => toggle(entry)}
                accessibilityRole="switch"
                accessibilityState={{ checked: entry.canManageTimetable }}
                accessibilityLabel={`${entry.name} 선생님 시간표 관리자 권한`}
                style={({ pressed }) => [
                  s.managerToggle,
                  entry.canManageTimetable ? s.managerToggleOn : null,
                  pressed && s.pressed,
                ]}
              >
                <Text
                  style={[
                    s.managerToggleText,
                    entry.canManageTimetable ? s.managerToggleTextOn : null,
                  ]}
                >
                  {entry.canManageTimetable ? '권한 끄기' : '권한 켜기'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ))}
      </View>

      {!canGrant ? (
        <View style={s.managerHint}>
          <Ionicons name="lock-closed" size={13} color={c.secondaryText} />
          <Text style={s.managerFootnote}>
            권한은 교장·교감만 바꿀 수 있어요. 직급을 교장·교감으로 바꾸면 이 화면에서 켜고 끌 수 있어요.
          </Text>
        </View>
      ) : null}

      {!compact ? (
        <Text style={s.managerFootnote}>
          위임받은 선생님은 담당 반이 아니어도 전교 시간표 변경을 등록할 수 있어요 (서버 RLS: manages_timetable_of).
        </Text>
      ) : null}

      {message ? (
        <Text accessibilityRole="alert" style={s.formMessage}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * 상단 세그먼트 탭
 * ------------------------------------------------------------------ */

export interface TabItem<T extends string> {
  key: T;
  label: string;
  icon?: IconName;
}

export function SegmentedTabs<T extends string>({
  items,
  value,
  onChange,
}: {
  items: TabItem<T>[];
  value: T;
  onChange: (key: T) => void;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <View style={s.tabs} accessibilityRole="tablist">
      {items.map((item) => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [s.tab, active && s.tabActive, pressed && s.pressed]}
          >
            {item.icon ? (
              <Ionicons name={item.icon} size={15} color={active ? c.blueOnSoft : c.secondaryText} />
            ) : null}
            <Text style={[s.tabText, active && s.tabTextActive]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * 등록 폼 미리보기 — 입력은 되지만 저장되지 않는다
 * ------------------------------------------------------------------ */

export function FormPreview({
  def,
  role,
  scopeLabel,
  onClose,
  showHeader = true,
  onSubmit,
  choiceSets,
}: {
  def: TeacherFormDef;
  role: TeacherRole;
  scopeLabel: string;
  onClose?: () => void;
  /** PC 패널처럼 바깥에 제목이 이미 있을 때는 끈다 */
  showHeader?: boolean;
  /** 실제 저장 — 없으면 미리보기. 성공하면 폼을 비운다. */
  onSubmit?: (values: Record<string, string>) => Promise<void>;
  /**
   * 필드 key → 실제 선택지. 로그인한 서버 모드에서 반 이름('target'·'class')을
   * 실제 `classes` 목록으로 바꿀 때 쓴다. 없는 key는 폼 정의의 샘플 선택지를 쓴다.
   */
  choiceSets?: Record<string, string[]>;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const caps = capabilitiesFor(role);

  /** '학교 전체'·'전체 학년'은 교장·교감만 고를 수 있다 (RLS와 같은 기준)
   *  — 대상 학년 다중 선택('multi')의 '전체 학년'은 범위 제한이 아니라 "학년 제한 없음"이라 그대로 둔다. */
  const choicesFor = (field: TeacherFormField): string[] =>
    (choiceSets?.[field.key] ?? field.choices ?? []).filter(
      (choice) =>
        field.kind === 'multi' ||
        caps.schoolWideWrite ||
        (choice !== '학교 전체' && choice !== '전체 학년'),
    );

  const setField = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setMessage('');
  };

  const previewSave = async () => {
    const missing = def.fields.filter(
      (field) => !field.optional && !(values[field.key] ?? '').trim(),
    );
    if (missing.length > 0) {
      setMessage(`입력하지 않은 항목이 있어요: ${missing.map((field) => field.label).join(', ')}`);
      return;
    }
    if (onSubmit) {
      setBusy(true);
      try {
        await onSubmit(values);
        setValues({});
        setMessage(`${def.title} 등록 완료 · 서버에 저장했어요.`);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : '저장하지 못했어요.');
      } finally {
        setBusy(false);
      }
      return;
    }
    // 서버 연결 전이므로 입력값을 보관하지 않는다.
    setValues({});
    setMessage(`미리보기 완료 · ${def.title}는 Supabase 연결 후 실제로 저장됩니다. 입력값은 전송되지 않았어요.`);
  };

  return (
    <View style={s.formWrap}>
      {showHeader ? (
      <View style={s.formHeader}>
        <View style={s.formIcon}>
          <Ionicons name={def.icon as IconName} size={18} color={c.blueOnSoft} />
        </View>
        <View style={s.formHeaderText}>
          <Text style={s.formTitle}>{def.title}</Text>
          <Text style={s.formDescription}>{def.description}</Text>
        </View>
        {onClose ? (
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel="작성 목록으로 돌아가기"
            hitSlop={touch.hitSlop}
            style={({ pressed }) => [s.closeButton, pressed && s.pressed]}
          >
            <Ionicons name="close" size={18} color={c.secondaryText} />
          </Pressable>
        ) : null}
      </View>
      ) : null}

      <View style={s.scopeRow}>
        <Ionicons name="shield-checkmark-outline" size={14} color={c.secondaryText} />
        <Text style={s.scopeText}>{`등록 범위 · ${scopeLabel}`}</Text>
        <Pill label={TEACHER_ROLE_META[role].label} tone={TEACHER_ROLE_META[role].tone} />
      </View>

      {def.fields.map((field) => (
        <FieldPreview
          key={field.key}
          field={field}
          value={values[field.key] ?? ''}
          choices={choicesFor(field)}
          onChange={(value) => setField(field.key, value)}
          emptyChoicesNote={
            choiceSets?.[field.key] !== undefined
              ? '담당 반이 아직 없어요. 승인 뒤 담당 반을 배정받으면 여기서 고를 수 있어요.'
              : undefined
          }
        />
      ))}

      {message ? (
        <Text accessibilityRole="alert" style={s.formMessage}>
          {message}
        </Text>
      ) : null}

      <Pressable
        onPress={() => void previewSave()}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={def.saveLabel}
        style={({ pressed }) => [s.primaryButton, pressed && s.pressed, busy && s.pressed]}
      >
        <Ionicons name="cloud-upload-outline" size={17} color={c.white} />
        <Text style={s.primaryButtonText}>{busy ? '저장 중…' : def.saveLabel}</Text>
      </Pressable>
      <Text style={s.formFootnote}>
        {onSubmit
          ? '서버에 저장돼요 · 권한(담당 반·직급)은 서버 RLS가 확인합니다.'
          : '지금은 저장되지 않아요 · 연결 후 담당 반·과목 권한이 서버에서 확인됩니다.'}
      </Text>
    </View>
  );
}

function FileField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const picked = parsePickedAttachment(value);

  const pick = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      multiple: false,
      type: ['application/pdf', 'application/x-hwp', 'application/vnd.hancom.hwp', 'application/vnd.hancom.hwpx', '*/*'],
    });
    if (result.canceled || result.assets.length === 0) return;
    const asset = result.assets[0];
    const name = asset.name || 'file';
    if (!attachmentExtension(name)) {
      Alert.alert('파일을 올릴 수 없어요', 'PDF, HWP, HWPX 파일만 골라 주세요.');
      return;
    }
    const size = typeof asset.size === 'number' ? asset.size : 0;
    if (size > MAX_ATTACHMENT_BYTES) {
      Alert.alert('파일을 올릴 수 없어요', '파일은 20MB 이하여야 해요.');
      return;
    }
    onChange(serializePickedAttachment({
      uri: asset.uri,
      name,
      size,
      mime: asset.mimeType ?? '',
    }));
  };

  return (
    <View style={s.fileRow}>
      <Pressable
        onPress={() => void pick()}
        accessibilityRole="button"
        accessibilityLabel={`${label} 파일 고르기`}
        style={({ pressed }) => [s.choiceChip, pressed && s.pressed]}
      >
        <Text style={s.choiceText}>{picked ? '다른 파일' : '파일 고르기'}</Text>
      </Pressable>
      {picked ? (
        <>
          <Text style={s.fileName} numberOfLines={1}>
            {picked.name}{picked.size > 0 ? ` · ${formatBytes(picked.size)}` : ''}
          </Text>
          <Pressable
            onPress={() => onChange('')}
            accessibilityRole="button"
            accessibilityLabel="첨부 지우기"
            style={({ pressed }) => [s.choiceChip, pressed && s.pressed]}
          >
            <Text style={s.choiceText}>지우기</Text>
          </Pressable>
        </>
      ) : (
        <Text style={s.fieldNote}>아직 고른 파일이 없어요.</Text>
      )}
    </View>
  );
}

function FieldPreview({
  field,
  value,
  choices,
  onChange,
  emptyChoicesNote,
}: {
  field: TeacherFormField;
  value: string;
  /** 직급 권한으로 걸러진 선택지 */
  choices: string[];
  onChange: (value: string) => void;
  /** 서버 모드에서 실제 선택지가 비었을 때 보여 줄 안내 */
  emptyChoicesNote?: string;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  if ((field.kind === 'choice' || field.kind === 'multi') && choices.length === 0) {
    return (
      <View style={s.field}>
        <Text style={s.fieldLabel}>{field.label}</Text>
        <Text style={s.fieldNote}>{emptyChoicesNote ?? '고를 수 있는 값이 아직 없어요.'}</Text>
      </View>
    );
  }

  return (
    <View style={s.field}>
      <Text style={s.fieldLabel}>{field.label}</Text>
      {field.kind === 'multi' ? (
        <View style={s.choiceRow}>
          {choices.map((choice) => {
            const selected = value.split(',').map((item) => item.trim()).filter(Boolean);
            const active = selected.includes(choice);
            const toggle = () => {
              // '전체'를 고른다는 나머지 선택을 지운다 (전체 + 1학년 같은 모순을 막음)
              if (field.allChoice && choice === field.allChoice) {
                onChange(active ? '' : choice);
                return;
              }
              const withoutAll = selected.filter((item) => item !== field.allChoice);
              const next = withoutAll.includes(choice)
                ? withoutAll.filter((item) => item !== choice)
                : [...withoutAll, choice];
              onChange(next.join(','));
            };
            return (
              <Pressable
                key={choice}
                onPress={toggle}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: active }}
                accessibilityLabel={`${field.label} ${choice}`}
                style={({ pressed }) => [s.choiceChip, active && s.choiceChipActive, pressed && s.pressed]}
              >
                {active ? (
                  <Ionicons name="checkmark" size={13} color={c.blueOnSoft} />
                ) : null}
                <Text style={[s.choiceText, active && s.choiceTextActive]}>{choice}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : field.kind === 'file' ? (
        <FileField label={field.label} value={value} onChange={onChange} />
      ) : field.kind === 'choice' ? (
        <View style={s.choiceRow}>
          {choices.map((choice) => {
            const active = value === choice;
            return (
              <Pressable
                key={choice}
                onPress={() => onChange(choice)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${field.label} ${choice}`}
                style={({ pressed }) => [s.choiceChip, active && s.choiceChipActive, pressed && s.pressed]}
              >
                <Text style={[s.choiceText, active && s.choiceTextActive]}>{choice}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : (
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={field.placeholder}
          placeholderTextColor={c.secondaryText}
          accessibilityLabel={field.label}
          keyboardType={field.keyboardType ?? 'default'}
          autoCapitalize={field.keyboardType === 'url' ? 'none' : 'sentences'}
          autoCorrect={field.keyboardType !== 'url'}
          multiline={field.kind === 'multiline'}
          textAlignVertical={field.kind === 'multiline' ? 'top' : 'center'}
          style={[s.input, field.kind === 'multiline' && s.inputMultiline]}
        />
      )}
      {field.helper ? <Text style={s.fieldHelper}>{field.helper}</Text> : null}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * 승인 대기 목록 — 승인/보류는 미리보기
 * ------------------------------------------------------------------ */

export interface ApprovalItem {
  id: string;
  title: string;
  subtitle: string;
  meta?: string;
}

export function ApprovalGroup({
  title,
  caption,
  items,
  locked = false,
  lockedNote,
  onDecide,
  emptyText,
}: {
  title: string;
  caption: string;
  items: ApprovalItem[];
  locked?: boolean;
  lockedNote?: string;
  /** 실제 승인 처리 — 없으면 미리보기 */
  onDecide?: (id: string, approve: boolean) => Promise<void>;
  emptyText?: string;
}) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);
  const [handled, setHandled] = useState<Record<string, 'approved' | 'held'>>({});
  const [message, setMessage] = useState('');

  const handle = async (id: string, state: 'approved' | 'held') => {
    if (onDecide) {
      try {
        await onDecide(id, state === 'approved');
        setHandled((prev) => ({ ...prev, [id]: state }));
        setMessage(state === 'approved' ? '승인했어요. 서버에 저장됐어요.' : '보류했어요. 서버에 저장됐어요.');
      } catch (error) {
        setMessage(error instanceof Error ? error.message : '승인 처리에 실패했어요.');
      }
      return;
    }
    setHandled((prev) => ({ ...prev, [id]: state }));
    setMessage('미리보기 · 실제 승인 처리와 알림은 Supabase 연결 후 동작합니다.');
  };

  return (
    <View style={s.approvalGroup}>
      <View style={s.groupHeader}>
        <Text style={s.groupTitle}>{title}</Text>
        <Pill label={`${items.length}명 대기`} tone={locked ? 'gray' : 'orange'} />
      </View>
      <Text style={s.groupCaption}>{caption}</Text>

      {locked ? (
        <View style={s.lockedBox}>
          <Ionicons name="lock-closed-outline" size={16} color={c.secondaryText} />
          <Text style={s.lockedText}>{lockedNote ?? '이 직급은 승인 권한이 없어요.'}</Text>
        </View>
      ) : (
        <>
          {items.length === 0 ? (
            <Text style={s.groupCaption}>{emptyText ?? '대기 중인 신청이 없어요.'}</Text>
          ) : null}
          {items.map((item, index) => {
            const state = handled[item.id];
            return (
              <View
                key={item.id}
                style={[s.approvalRow, index === items.length - 1 && s.approvalRowLast]}
              >
                <View style={s.approvalText}>
                  <Text style={s.approvalTitle}>{item.title}</Text>
                  <Text style={s.approvalSubtitle}>{item.subtitle}</Text>
                  {item.meta ? <Text style={s.approvalMeta}>{item.meta}</Text> : null}
                </View>
                {state ? (
                  <Pill
                    label={
                      onDecide
                        ? state === 'approved'
                          ? '승인됨'
                          : '보류'
                        : state === 'approved'
                          ? '승인 미리보기'
                          : '보류 미리보기'
                    }
                    tone={state === 'approved' ? 'green' : 'gray'}
                  />
                ) : (
                  <View style={s.approvalActions}>
                    <Pressable
                      onPress={() => void handle(item.id, 'approved')}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.title} 승인`}
                      style={({ pressed }) => [s.miniButton, pressed && s.pressed]}
                    >
                      <Text style={s.miniButtonText}>승인</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void handle(item.id, 'held')}
                      accessibilityRole="button"
                      accessibilityLabel={`${item.title} 보류`}
                      style={({ pressed }) => [s.miniButtonGhost, pressed && s.pressed]}
                    >
                      <Text style={s.miniButtonGhostText}>보류</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            );
          })}
        </>
      )}
      {message ? (
        <Text accessibilityRole="alert" style={s.formMessage}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * 잠긴 메뉴 카드 (권한 없음)
 * ------------------------------------------------------------------ */

export function LockedCard({ title, note }: { title: string; note: string }) {
  const c = useColors();
  const s = useMemo(() => createStyles(c), [c]);

  return (
    <View style={s.lockedCard}>
      <Ionicons name="lock-closed-outline" size={18} color={c.secondaryText} />
      <View style={s.lockedCardText}>
        <Text style={s.lockedCardTitle}>{title}</Text>
        <Text style={s.lockedCardNote}>{note}</Text>
      </View>
      <Pill label="권한 없음" tone="gray" />
    </View>
  );
}

/* ------------------------------------------------------------------ *
 * 공통 스타일
 * ------------------------------------------------------------------ */

export function createStyles(c: Palette) {
  return StyleSheet.create({
    /* 배지 */
    badgeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
    badgeScope: { ...typography.caption, color: c.secondaryText },

    /* 직급 전환 */
    switcher: { flexDirection: 'row', gap: spacing.xs, backgroundColor: c.inputFill, borderRadius: radius.pill, padding: 3 },
    switchChip: { flex: 1, minHeight: 34, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.sm },
    switchChipActive: { backgroundColor: c.card },
    switchText: { ...typography.footnote, fontWeight: '600', color: c.secondaryText },
    switchTextActive: { color: c.text },
    pressed: { opacity: 0.7 },

    /* 미리보기 안내 */
    notice: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      padding: spacing.s12,
      borderRadius: radius.md,
      backgroundColor: c.blueSoft,
    },
    noticeText: { ...typography.footnote, color: c.blueOnSoft, flex: 1, lineHeight: 18 },
    noticeLive: { backgroundColor: c.greenSoft },
    noticeTextLive: { color: c.greenOnSoft },

    /* 숫자 카드 */
    stat: { flex: 1, minWidth: 84, gap: 2, padding: spacing.s12, borderRadius: radius.md, backgroundColor: c.inputFill },
    statLabel: { ...typography.caption, color: c.secondaryText },
    statValue: { ...typography.title2, color: c.text },
    statCaption: { ...typography.caption2, color: c.secondaryText },

    /* 권한 목록 */
    permissionList: { gap: spacing.sm },
    permissionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 26 },
    permissionText: { ...typography.subhead, color: c.text, flex: 1 },
    permissionTextOff: { color: c.tertiaryText, textDecorationLine: 'line-through' },
    permissionHint: { ...typography.caption2, color: c.secondaryText, maxWidth: 130 },

    /* 시간표 관리자 권한 */
    managerWrap: { gap: spacing.sm },
    managerTitleWrap: { flex: 1, gap: 2 },
    managerList: {
      borderRadius: radius.md,
      backgroundColor: c.inputFill,
      paddingHorizontal: spacing.s12,
    },
    managerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 58,
      paddingVertical: spacing.sm,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    managerRowLast: { borderBottomWidth: 0 },
    managerAvatar: {
      width: 30,
      height: 30,
      borderRadius: radius.pill,
      backgroundColor: c.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    managerAvatarText: { ...typography.footnote, fontWeight: '700', color: c.secondaryText },
    managerText: { flex: 1, minWidth: 0, gap: 2 },
    managerNameRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
    managerToggle: {
      minHeight: 34,
      paddingHorizontal: spacing.s12,
      borderRadius: radius.pill,
      backgroundColor: c.card,
      alignItems: 'center',
      justifyContent: 'center',
    },
    managerToggleOn: { backgroundColor: c.purpleSoft },
    managerToggleText: { ...typography.captionBold, color: c.secondaryText },
    managerToggleTextOn: { color: c.purpleOnSoft },
    managerHint: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
    managerFootnote: { ...typography.caption, color: c.secondaryText, lineHeight: 16, flex: 1 },

    /* 세그먼트 탭 */
    tabs: { flexDirection: 'row', gap: spacing.xs, backgroundColor: c.inputFill, borderRadius: radius.md, padding: 4 },
    tab: { flex: 1, minHeight: touch.min - 6, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
    tabActive: { backgroundColor: c.card },
    tabText: { ...typography.footnote, fontWeight: '600', color: c.secondaryText },
    tabTextActive: { color: c.blueOnSoft },

    /* 폼 */
    formWrap: { gap: spacing.s12 },
    formHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.s12 },
    formIcon: { width: 36, height: 36, borderRadius: radius.sm, backgroundColor: c.blueSoft, alignItems: 'center', justifyContent: 'center' },
    formHeaderText: { flex: 1, gap: 2 },
    formTitle: { ...typography.headline, color: c.text },
    formDescription: { ...typography.footnote, color: c.secondaryText, lineHeight: 18 },
    closeButton: { width: 32, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: c.inputFill },
    scopeRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
    scopeText: { ...typography.caption, color: c.secondaryText, flexShrink: 1 },
    field: { gap: spacing.xs },
    fieldLabel: { ...typography.footnote, fontWeight: '600', color: c.text },
    choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    choiceChip: { minHeight: 34, paddingHorizontal: spacing.s12, borderRadius: radius.pill, backgroundColor: c.inputFill, alignItems: 'center', justifyContent: 'center' },
    choiceChipActive: { backgroundColor: c.blueSoft },
    choiceText: { ...typography.footnote, color: c.secondaryText, fontWeight: '500' },
    choiceTextActive: { color: c.blueOnSoft, fontWeight: '600' },
    input: {
      minHeight: touch.min,
      borderRadius: radius.md,
      backgroundColor: c.inputFill,
      paddingHorizontal: spacing.s12,
      paddingVertical: 10,
      ...typography.subhead,
      color: c.text,
    },
    inputMultiline: { minHeight: 96 },
    fileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexWrap: 'wrap' },
    fileName: { ...typography.footnote, color: c.text, flexShrink: 1 },
    fieldHelper: { ...typography.caption, color: c.secondaryText, lineHeight: 16 },
    fieldNote: { ...typography.footnote, color: c.secondaryText, lineHeight: 19, paddingVertical: 6 },
    formMessage: { ...typography.footnote, color: c.orangeOnSoft, lineHeight: 19 },
    primaryButton: {
      minHeight: touch.min,
      borderRadius: radius.md,
      backgroundColor: c.blueSolid,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      marginTop: spacing.xs,
    },
    primaryButtonText: { ...typography.subhead, color: c.white, fontWeight: '600' },
    formFootnote: { ...typography.caption, color: c.secondaryText, textAlign: 'center', lineHeight: 16 },

    /* 승인 목록 */
    approvalGroup: { gap: spacing.xs },
    groupHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    groupTitle: { ...typography.headline, color: c.text },
    groupCaption: { ...typography.caption, color: c.secondaryText, lineHeight: 16 },
    approvalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.s12,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: c.separator,
    },
    approvalRowLast: { borderBottomWidth: 0 },
    approvalText: { flex: 1, gap: 2 },
    approvalTitle: { ...typography.subhead, fontWeight: '600', color: c.text },
    approvalSubtitle: { ...typography.footnote, color: c.secondaryText },
    approvalMeta: { ...typography.caption, color: c.tertiaryText },
    approvalActions: { flexDirection: 'row', gap: spacing.xs },
    miniButton: { minHeight: 34, paddingHorizontal: spacing.s12, borderRadius: radius.pill, backgroundColor: c.blueSolid, alignItems: 'center', justifyContent: 'center' },
    miniButtonText: { ...typography.captionBold, color: c.white },
    miniButtonGhost: { minHeight: 34, paddingHorizontal: spacing.s12, borderRadius: radius.pill, backgroundColor: c.inputFill, alignItems: 'center', justifyContent: 'center' },
    miniButtonGhostText: { ...typography.captionBold, color: c.secondaryText },
    lockedBox: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.s12, borderRadius: radius.md, backgroundColor: c.inputFill },
    lockedText: { ...typography.footnote, color: c.secondaryText, flex: 1 },

    /* 잠긴 카드 */
    lockedCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.s12, padding: spacing.s12, borderRadius: radius.md, backgroundColor: c.inputFill },
    lockedCardText: { flex: 1, gap: 2 },
    lockedCardTitle: { ...typography.subhead, fontWeight: '600', color: c.text },
    lockedCardNote: { ...typography.caption, color: c.secondaryText },
  });
}
