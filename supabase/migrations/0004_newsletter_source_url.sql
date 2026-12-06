-- =============================================================================
-- 동해온 (Donghae On) — 0004 가정통신문 공식 홈 원문·인쇄 링크 (source_url)
-- =============================================================================
-- 요구(회장님): 가정통신문 상세에서 **"🖨️ 인쇄하기 / 공식 원문 다운로드"** 버튼을 눌러
--              학교 공식 홈페이지의 원문(다운로드 창)으로 바로 가게 해 달라.
--
-- 정리
--   · `newsletters`에 `source_url text` 한 칸을 더한다. 첨부 파일(`attachments`)은
--     PDF·HWP 파일 목록이라 원문 '링크'와 섞으면 학생 화면 첨부 목록에 주소가 파일처럼 뜬다.
--   · 값은 `http://` · `https://` 주소만 허용한다(CHECK). 앱도 같은 규칙으로 검사하지만,
--     서버가 마지막으로 막아 두어야 다른 경로로 들어온 값도 안전하다.
--   · 컬럼은 nullable이다 — 링크가 없는 가정통신문은 지금처럼 그대로 등록된다.
--   · RLS는 손대지 않는다. 0001의 `newsletters_select`(학년 대상) ·
--     `newsletters_admin_write`(교장·교감만 쓰기)가 이 컬럼에도 그대로 적용된다.
--
-- ⚠️ 이 마이그레이션을 적용하지 않아도 앱은 동작한다.
--    클라이언트는 0004가 없으면 같은 주소를 `attachments` jsonb의
--    `{ "kind": "source_link", "label": "공식 홈 원문", "url": "..." }` 한 칸에 넣고,
--    읽을 때는 `source_url` → `attachments` 순서로 본다 (`src/data/newsletterSource.ts`).
--    적용 후에는 새로 등록하는 글부터 `source_url`에 저장된다.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 열 추가
-- -----------------------------------------------------------------------------
alter table public.newsletters
  add column if not exists source_url text;

comment on column public.newsletters.source_url is
  '학교 공식 홈페이지의 가정통신문 원문·인쇄 다운로드 주소. http/https만. 학생 화면의 인쇄하기 버튼이 이 주소를 연다.';

-- -----------------------------------------------------------------------------
-- 2. 주소 형식 검사 (http:// · https:// 만)
-- -----------------------------------------------------------------------------
alter table public.newsletters
  drop constraint if exists newsletters_source_url_http;

alter table public.newsletters
  add constraint newsletters_source_url_http
  check (
    source_url is null
    or source_url ~* '^https?://[^[:space:]]+$'
  );

-- -----------------------------------------------------------------------------
-- 3. (선택) 0004 이전에 attachments jsonb로 저장된 원문 링크를 정식 컬럼으로 옮긴다
--    — attachments에 `kind = 'source_link'` 칸이 있는 글만 대상이라 기존 글은 그대로다.
-- -----------------------------------------------------------------------------
update public.newsletters n
set source_url = link.url
from (
  select
    nl.id,
    min(item ->> 'url') as url
  from public.newsletters nl
  cross join lateral jsonb_array_elements(
    case when jsonb_typeof(nl.attachments) = 'array' then nl.attachments else '[]'::jsonb end
  ) as item
  where item ->> 'kind' = 'source_link'
    and item ->> 'url' ~* '^https?://[^[:space:]]+$'
    and nl.source_url is null
  group by nl.id
) as link
where n.id = link.id;
