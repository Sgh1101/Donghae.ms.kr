/**
 * 이메일 확인(Confirm email)이 켜져 있을 때, 가입 직후에는 세션이 없어
 * 프로필·소속을 만들 수 없다. 입력한 가입 정보를 이 기기에만 저장해 두었다가
 * 첫 로그인 때 자동으로 등록한다. (StudentNumber 외 개인정보는 저장하지 않는다)
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import type { StudentNumber } from '../lib/supabase';

const KEY = 'donghaeon.pendingSignup.v1';

export interface PendingStudentRegistration {
  kind: 'student';
  name: string;
  email: string;
  studentNumber: StudentNumber;
  createdAt: string;
}

export interface PendingTeacherRegistration {
  kind: 'teacher';
  name: string;
  email: string;
  subject: string;
  createdAt: string;
}

export interface PendingParentRegistration {
  kind: 'parent';
  name: string;
  email: string;
  /** 자녀 학년·반 — 학부모 계정은 자녀의 반 자료를 읽는다 */
  childGrade: number;
  childClassNo: number;
  /** 보호자 관계 (예: '보호자', '모', '부') */
  relationship: string;
  createdAt: string;
}

export type PendingRegistration =
  | PendingStudentRegistration
  | PendingTeacherRegistration
  | PendingParentRegistration;

export async function savePendingRegistration(pending: PendingRegistration): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(pending));
  } catch {
    // 저장 실패는 치명적이지 않다 — 같은 기기에서 첫 로그인 때 다시 입력하면 된다.
  }
}

export async function loadPendingRegistration(): Promise<PendingRegistration | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingRegistration;
    if (parsed.kind !== 'student' && parsed.kind !== 'teacher' && parsed.kind !== 'parent') return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function clearPendingRegistration(): Promise<void> {
  try {
    await AsyncStorage.removeItem(KEY);
  } catch {
    // 무시
  }
}
