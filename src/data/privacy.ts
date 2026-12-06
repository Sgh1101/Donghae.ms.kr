/**
 * 개인정보처리방침 · 계정 탈퇴 · 만 14세 미만 보호자 동의
 *
 * Play 스토어 출시(데이터 안전 양식)에 필요한 내용을 앱 안 `/privacy` 화면으로 제공한다.
 * 실제 학교가 운영할 때는 개인정보 보호책임자(학교 담당 선생님)와 문의처를 학교가
 * 확인해 이 파일의 값만 바꾸면 된다. (화면 코드는 그대로)
 *
 * ⚠️ 공개 저장소이므로 실제 학생·교사 개인정보는 쓰지 않는다. 문의처는 학교 대표 창구만.
 */

import { readJson, writeJson, removeKey } from '../lib/localStore';

/** 시행일 — 내용을 바꾸면 이 날짜도 함께 올린다 */
export const PRIVACY_EFFECTIVE_DATE = '2026-12-06';
export const PRIVACY_VERSION = 'v1.0';

export interface PrivacyCollectionRow {
  purpose: string;
  items: string;
  retention: string;
}

/** 수집 항목 — 목적별로 묶는다 (Play 데이터 안전 양식과 같은 기준) */
export const PRIVACY_COLLECTION: PrivacyCollectionRow[] = [
  {
    purpose: '회원 가입·승인',
    items: '이름, 학년·반·번호(학생), 자녀 학년·반(학부모), 이메일, 비밀번호(암호화 저장)',
    retention: '회원 탈퇴 시까지',
  },
  {
    purpose: '학교 생활 안내',
    items: '시간표·공지·급식·수행평가 열람 기록, 가정통신문 동의/제출 여부',
    retention: '학년도 종료 후 1년',
  },
  {
    purpose: '반 톡·개인톡',
    items: '작성한 메시지, 작성 시각, 신고·차단 기록',
    retention: '작성일로부터 1년 (신고 기록 3년)',
  },
  {
    purpose: '서비스 운영·보안',
    items: '접속 기기 정보(OS·앱 버전), 오류 기록',
    retention: '3개월',
  },
];

/** 보관·파기 절차 */
export const PRIVACY_RETENTION_NOTES = [
  '회원 탈퇴를 요청하면 7일 안에 계정과 프로필을 삭제해요. 법령에서 보관을 요구하는 기록(신고·민원)은 해당 기간만 분리 보관 후 파기해요.',
  '학년도가 끝나면 졸업·전학생의 반 자료 접근 권한을 회수하고, 다음 학년도 반 배정 정보는 새로 받아요.',
  '종이 제출물(동의서 등)은 학교가 직접 보관·파기하며, 앱에는 동의/제출 여부만 남겨요.',
  '파기 방법: 전자 파일은 복구할 수 없게 삭제하고, 출력물은 분쇄해요.',
];

export const PRIVACY_CONTACT = {
  officer: '개인정보 보호책임자 — 학교장 (교무부 담당)',
  channel: '앱 설정 → 학교 생활 안내의 교무실·행정실 대표번호, 또는 담임 선생님',
  response: '문의는 7일 안에 답변해요.',
};

/** 만 14세 미만 학생 안내 (개인정보 보호법 제22조의2) */
export const MINOR_CONSENT_NOTICE = [
  '만 14세 미만 학생은 보호자(법정대리인)의 동의를 받아야 가입할 수 있어요.',
  '가입 화면에서 보호자 동의 여부를 확인하고, 담임 선생님이 승인할 때 보호자 동의서(가정통신문)로 한 번 더 확인해요.',
  '보호자는 언제든지 자녀의 개인정보 열람·정정·삭제를 요청할 수 있어요.',
];

/** 계정 탈퇴 안내 */
export const DELETION_NOTICE = [
  '탈퇴하면 계정·프로필·반 소속이 삭제되고, 다시 가입하려면 담임 선생님 승인을 새로 받아야 해요.',
  '내가 쓴 반 톡 메시지는 대화 흐름을 위해 작성자 표시만 지우고 남을 수 있어요.',
  '가정통신문 동의/제출 기록과 제출물 체크는 학교 확인을 위해 학년도 말까지 보관될 수 있어요.',
  '탈퇴 요청은 7일 안에 처리되고, 처리 결과는 가입한 이메일로 알려 드려요.',
];

/* ------------------------------------------------------------------ *
 * 탈퇴 요청 접수 (기기 저장 → 서버 연결 시 접수 테이블로)
 * ------------------------------------------------------------------ */

const DELETION_KEY = 'donghaeon.deletionRequest.v1';

export interface DeletionRequest {
  /** 확인 문구로 입력한 값 ('탈퇴') */
  confirmText: string;
  /** 요청 계정 (로그인 전이면 비어 있을 수 있음) */
  email: string | null;
  requestedAt: string;
}

export async function saveDeletionRequest(request: DeletionRequest): Promise<void> {
  await writeJson(DELETION_KEY, request);
}

export async function loadDeletionRequest(): Promise<DeletionRequest | null> {
  return readJson<DeletionRequest | null>(DELETION_KEY, null);
}

export async function clearDeletionRequest(): Promise<void> {
  await removeKey(DELETION_KEY);
}
