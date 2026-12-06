/**
 * Supabase 클라이언트 (동해온 · 학생용/교사용 공용)
 *
 * - `EXPO_PUBLIC_SUPABASE_URL` · `EXPO_PUBLIC_SUPABASE_ANON_KEY`가 있으면 실제 서버 모드.
 *   (anon = public 키만 쓴다. service_role 키는 절대 번들에 넣지 않는다.)
 * - 없으면 `supabase === null` · `isSupabaseConfigured === false`가 되고,
 *   화면은 기존 미리보기(샘플) 데이터로 안전하게 동작한다.
 * - 세션 저장: 웹은 localStorage, 앱은 AsyncStorage. (앱을 꺼도 로그인 유지)
 */

import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';
import { Platform } from 'react-native';

const RAW_URL = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim();
const RAW_ANON_KEY = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();

/** 가입 시 학번 → 내부 이메일로 바꿀 때 쓰는 학교 코드 (예: donghae) */
export const SCHOOL_CODE = (process.env.EXPO_PUBLIC_SCHOOL_CODE ?? 'donghae').trim() || 'donghae';
/** 화면에 보여 줄 학교 이름 (서버 `schools.name`이 있으면 그 값을 우선한다) */
export const SCHOOL_NAME = (process.env.EXPO_PUBLIC_SCHOOL_NAME ?? '동해중학교').trim() || '동해중학교';
/**
 * 학교 UUID를 미리 알고 있을 때 (선택). 비어 있으면 가입 시 `register_student` RPC가
 * 학교 코드로 학교·반을 찾아 프로필과 소속을 만든다. (자세한 실행 방법은 PROGRESS.md)
 */
export const SCHOOL_ID = (process.env.EXPO_PUBLIC_SCHOOL_ID ?? '').trim();

/** 학번 기반 내부 이메일 도메인 — 실제 메일을 보내지 않는 가입 전용 주소 */
export const INTERNAL_EMAIL_DOMAIN = 'donghaeon.local';

function isPlaceholder(value: string): boolean {
  return (
    !value ||
    value.includes('your-') ||
    value.includes('example.supabase.co') ||
    value === 'YOUR_ANON_KEY' ||
    value.startsWith('<')
  );
}

export const SUPABASE_URL = RAW_URL;
export const isSupabaseConfigured: boolean =
  /^https?:\/\//.test(RAW_URL) && RAW_ANON_KEY.length > 40 && !isPlaceholder(RAW_URL) && !isPlaceholder(RAW_ANON_KEY);

/** SSR·프리렌더처럼 저장소가 없는 환경에서도 터지지 않게 하는 메모리 저장소 */
function createMemoryStorage(): SupportedStorage {
  const memory = new Map<string, string>();
  return {
    getItem: (key) => Promise.resolve(memory.get(key) ?? null),
    setItem: (key, value) => {
      memory.set(key, value);
      return Promise.resolve();
    },
    removeItem: (key) => {
      memory.delete(key);
      return Promise.resolve();
    },
  };
}

function createSessionStorage(): SupportedStorage {
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined' || !window.localStorage) return createMemoryStorage();
    return {
      getItem: (key) => Promise.resolve(window.localStorage.getItem(key)),
      setItem: (key, value) => {
        window.localStorage.setItem(key, value);
        return Promise.resolve();
      },
      removeItem: (key) => {
        window.localStorage.removeItem(key);
        return Promise.resolve();
      },
    };
  }
  return AsyncStorage;
}

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(RAW_URL, RAW_ANON_KEY, {
      auth: {
        storage: createSessionStorage(),
        persistSession: true,
        autoRefreshToken: true,
        // 이메일 확인 링크로 돌아왔을 때 세션을 잡는다 (웹). 앱은 딥링크 대신 로그인 화면을 쓴다.
        detectSessionInUrl: Platform.OS === 'web',
        flowType: 'pkce',
      },
      realtime: {
        params: { eventsPerSecond: 8 },
      },
    })
  : null;

export const supabaseUnavailableMessage =
  'Supabase 환경변수(EXPO_PUBLIC_SUPABASE_URL · EXPO_PUBLIC_SUPABASE_ANON_KEY)가 없어 미리보기로 동작합니다.';

export function requireSupabase(): SupabaseClient {
  if (!supabase) throw new Error(supabaseUnavailableMessage);
  return supabase;
}

/* ------------------------------------------------------------------ *
 * 학번 ↔ 내부 이메일
 * ------------------------------------------------------------------ */

export interface StudentNumber {
  grade: number;
  classNo: number;
  studentSeq: number;
}

/** `2-1-15`, `20115`, `2 1 15` → { grade: 2, classNo: 1, studentSeq: 15 } */
export function parseStudentNumber(raw: string): StudentNumber | null {
  const digits = raw.replace(/\D/g, '');
  if (digits.length !== 5) return null;
  const grade = Number(digits.slice(0, 1));
  const classNo = Number(digits.slice(1, 3));
  const studentSeq = Number(digits.slice(3, 5));
  if (grade < 1 || grade > 3) return null;
  if (classNo < 1 || classNo > 30) return null;
  if (studentSeq < 1 || studentSeq > 99) return null;
  return { grade, classNo, studentSeq };
}

/** {2,1,15} → '2-1-15' (화면 표시용) */
export function formatStudentNumber(value: StudentNumber): string {
  return `${value.grade}-${value.classNo}-${String(value.studentSeq).padStart(2, '0')}`;
}

/** 학번 → `{schoolCode}_{grade}_{class}_{number}@donghaeon.local` */
export function studentNumberToEmail(value: StudentNumber, schoolCode: string = SCHOOL_CODE): string {
  return `${schoolCode}_${value.grade}_${value.classNo}_${value.studentSeq}@${INTERNAL_EMAIL_DOMAIN}`;
}

export function internalEmailToStudentNumber(email: string): StudentNumber | null {
  const match = /^[^_]+_(\d{1,2})_(\d{1,2})_(\d{1,2})@/i.exec(email);
  if (!match) return null;
  return { grade: Number(match[1]), classNo: Number(match[2]), studentSeq: Number(match[3]) };
}

/* ------------------------------------------------------------------ *
 * 오류 → 한국어 안내
 * ------------------------------------------------------------------ */

interface ErrorLike {
  name?: string;
  message?: string;
  code?: string;
  status?: number;
  error_description?: string;
}

export function describeSupabaseError(error: unknown): string {
  if (!error) return '알 수 없는 오류가 발생했어요.';
  const e = error as ErrorLike;
  const code = e.code ?? '';
  const message = (e.message ?? e.error_description ?? String(error)).toLowerCase();

  if (message.includes('invalid login credentials')) return '학번(또는 이메일)과 비밀번호가 맞지 않아요.';
  if (message.includes('email not confirmed')) {
    return '이메일 확인이 아직 안 됐어요. 받은 메일의 확인 링크를 누른 뒤 다시 로그인해 주세요.';
  }
  if (message.includes('user already registered') || message.includes('already been registered')) {
    return '이미 가입된 계정이에요. 로그인해 주세요.';
  }
  if (message.includes('password should be at least')) return '비밀번호는 8자 이상이어야 해요.';
  if (message.includes('rate limit') || message.includes('too many requests')) {
    return '요청이 너무 많아요. 잠시 뒤에 다시 시도해 주세요.';
  }
  // 우리가 SQL 트리거에서 한국어로 올린 공지 Q&A 거절 사유는 그대로 보여 준다.
  // 42501로 내려오므로, 아래 일반 RLS 문장보다 먼저 돌려줘야 한다.
  // '질문'만 보면 '답변 작성자는 본인이어야 합니다.'가 일반 안내로 바뀐다.
  const rawMessage = e.message ?? '';
  if ((rawMessage.includes('질문') || rawMessage.includes('답변')) && /[가-힣]/.test(rawMessage)) {
    return rawMessage;
  }
  if (message.includes('failed to fetch') || message.includes('network request failed')) {
    return '서버에 연결하지 못했어요. 인터넷 연결을 확인해 주세요.';
  }
  if (code === 'PGRST202' || message.includes('could not find the function')) {
    return '서버 함수가 아직 없어요. Supabase에서 마이그레이션 0002·0003을 실행해 주세요.';
  }
  if (e.name === 'MissingTableError' && e.message) return e.message;
  if (code === 'PGRST205' || code === '42P01') {
    return '필요한 표가 아직 서버에 없어요. 마이그레이션 적용 여부를 확인해 주세요.';
  }
  if (code === '42501' || message.includes('row-level security') || message.includes('permission denied')) {
    return '이 작업을 할 권한이 없어요. (서버 RLS) 승인 상태와 소속 반을 확인해 주세요.';
  }
  if (code === 'P0002' || message.includes('찾을 수 없습니다')) {
    return '대상 학교·반 정보를 찾지 못했어요. 학교 데이터(seed)가 등록됐는지 확인해 주세요.';
  }
  if (code === '23505' || message.includes('duplicate key')) return '이미 등록된 항목이에요.';
  if (message.includes('email address') && message.includes('invalid')) return '이메일 형식이 올바르지 않아요.';
  return e.message ?? '요청을 처리하지 못했어요. 잠시 뒤에 다시 시도해 주세요.';
}
