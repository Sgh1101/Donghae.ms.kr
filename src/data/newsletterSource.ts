/**
 * 가정통신문 '공식 홈 원문·인쇄' 링크
 *
 * 왜 따로 두는가
 *  - 정식 자리는 `newsletters.source_url` 컬럼이다(`supabase/migrations/0004_newsletter_source_url.sql`).
 *  - 그런데 0004를 아직 적용하지 않은 Supabase 프로젝트에서도 기능이 죽으면 안 되므로,
 *    같은 주소를 `attachments` jsonb에 `{ kind: 'source_link', label, url }` 한 칸으로도 남긴다.
 *    (`name` 키가 없어서 첨부파일 목록에는 뜨지 않는다 — `supabaseRepo`의 `toAttachments` 참고)
 *  - 읽을 때는 `source_url` → `attachments` 순서로 본다. 0004 전후 모두 같은 주소가 나온다.
 *
 * 주소 규칙
 *  - `http://` · `https://` 만 저장한다. `javascript:` 같은 다른 스킴은 받지 않는다.
 *  - 선생님이 스킴을 빼고 `school.busanedu.net/...`처럼 넣으면 `https://`를 붙여 준다.
 */

/** `attachments` jsonb에서 원문 링크를 구분하는 표식 */
export const SOURCE_LINK_KIND = 'source_link';

/** 학생 화면 버튼에 쓰는 이름 */
export const SOURCE_LINK_LABEL = '공식 홈 원문';

/** 형식이 틀렸을 때 보여 주는 안내 — 폼과 저장이 같은 문구를 쓴다 */
export const SOURCE_URL_INVALID_MESSAGE =
  '공식 홈 원문 링크는 http:// 또는 https://로 시작하는 주소만 넣을 수 있어요.';

const HTTP_URL_PATTERN = /^https?:\/\/[^\s<>"'`]+$/i;
const HAS_SCHEME_PATTERN = /^[a-z][a-z0-9+.-]*:/i;

/** 스킴까지 포함한 http/https 주소인지 */
export function isHttpUrl(value: string): boolean {
  return HTTP_URL_PATTERN.test(value.trim());
}

/**
 * 입력값을 저장할 수 있는 주소로 정리한다.
 * - 빈 값 → `null` (링크 없이 등록)
 * - 스킴이 없으면 `https://`를 붙인다
 * - http/https가 아니거나 호스트가 없으면 `Error`(한국어 안내)를 던진다
 */
export function normalizeSourceUrl(raw?: string | null): string | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  const withScheme = HAS_SCHEME_PATTERN.test(trimmed) ? trimmed : `https://${trimmed}`;
  if (!isHttpUrl(withScheme)) throw new Error(SOURCE_URL_INVALID_MESSAGE);
  const host = withScheme.replace(/^https?:\/\//i, '').split(/[/?#]/)[0];
  if (host.length < 3 || !host.includes('.') || /\s/.test(host)) {
    throw new Error(SOURCE_URL_INVALID_MESSAGE);
  }
  return withScheme;
}

/** 읽기용 — 형식이 틀린 값이 서버에 있어도 목록 전체를 깨뜨리지 않도록 조용히 `null` */
export function safeSourceUrl(raw?: string | null): string | null {
  try {
    return normalizeSourceUrl(raw);
  } catch {
    return null;
  }
}

/** `attachments` jsonb에 넣는 한 칸 (첨부파일로 보이지 않게 `name`은 넣지 않는다) */
export function sourceLinkPayload(url: string): { kind: string; label: string; url: string } {
  return { kind: SOURCE_LINK_KIND, label: SOURCE_LINK_LABEL, url };
}

/** `attachments` jsonb에서 원문 주소를 꺼낸다. 없거나 형식이 틀리면 `null` */
export function readSourceLinkUrl(attachments: unknown): string | null {
  if (!Array.isArray(attachments)) return null;
  for (const item of attachments) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    if (record.kind !== SOURCE_LINK_KIND) continue;
    const url = typeof record.url === 'string' ? record.url.trim() : '';
    if (isHttpUrl(url)) return url;
  }
  return null;
}

/** 버튼에 함께 보여 줄 호스트 (예: `school.busanedu.net`) — 주소가 이상하면 원문 그대로 */
export function sourceUrlHost(url: string): string {
  const match = /^https?:\/\/([^/?#]+)/i.exec(url.trim());
  return match ? match[1] : url;
}
