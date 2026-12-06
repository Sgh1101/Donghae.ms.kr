/**
 * 로컬 저장 도우미 — 앱을 꺼도 남겨야 하는 작은 설정(알레르기 번호, 제출 체크)에 쓴다.
 *
 * - 웹(react-native-web)에서는 AsyncStorage가 localStorage로 동작한다.
 * - 저장 실패가 화면 동작을 막지 않도록 오류는 삼키고 기본값을 돌려준다.
 *   (서버 저장이 필요한 값은 여기 두지 않는다 — Supabase `submissions` 등이 담당)
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function writeJson(key: string, value: unknown): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장소를 쓸 수 없어도 이번 실행 동안은 화면 상태로 동작한다.
  }
}

export async function removeKey(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // 무시
  }
}
