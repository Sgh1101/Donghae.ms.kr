-- =============================================================================
-- 동해온 (Donghae On) — 0005 공지의 대상 학년 · 신청 마감
-- =============================================================================
-- 요구(조사보고 P4): 학교 게시판에는 **마감일 필드가 없어** 프로그램·공모전·캠프 공지의
--   신청 마감이 본문 문장 속에만 있었고, 대상 학년도 제목의 `(1,2학년)` 표기에 흩어져 있었다.
--   앱은 이 두 값을 목록에서 바로 보여 주고 D-day·학년 필터로 걸러 낸다.
--
-- 정리
--   · `notices.target_grades int[]` — 비어 있거나 null이면 전 학년 대상. 값이 있으면 그 학년만.
--   · `notices.apply_deadline date` — 신청·접수의 마감일. 없으면 마감 없는 안내문이다.
--   · `notices.apply_method text` — '학교 홈페이지에서 신청' 같은 제출·신청 방법 한 줄.
--   · RLS는 손대지 않는다. 0001의 `notices_select`·`notices_insert` 등이 그대로 적용된다.
--
-- ⚠️ 이 마이그레이션을 적용하지 않아도 앱은 동작한다.
--    `select('*')`는 서버에 있는 컬럼만 돌려주므로, 없으면 학년·마감 값이 null로 읽혀
--    기존처럼 "전 학년 · 마감 없는 공지"로 보인다. 적용 후 새로 등록하는 공지부터 값이 붙는다.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 열 추가
-- -----------------------------------------------------------------------------
alter table public.notices
  add column if not exists target_grades int[];

alter table public.notices
  add column if not exists apply_deadline date;

alter table public.notices
  add column if not exists apply_method text;

comment on column public.notices.target_grades is
  '대상 학년 배열(1~3). null 또는 빈 배열이면 전 학년 대상. 예: {1,2} = 1·2학년.';
comment on column public.notices.apply_deadline is
  '신청·접수 마감일. 학생 앱 목록·상세의 D-day 배지와 우리 학교 홈의 신청·접수 섹션이 이 값을 쓴다.';
comment on column public.notices.apply_method is
  '신청·제출 방법 한 줄 (예: 학교 홈페이지에서 신청, 담임 선생님께 신청서 제출).';

-- -----------------------------------------------------------------------------
-- 2. 값 검사 — 학년은 1~3만, 배열은 1~3개
-- -----------------------------------------------------------------------------
alter table public.notices
  drop constraint if exists notices_target_grades_valid;

alter table public.notices
  add constraint notices_target_grades_valid
  check (
    target_grades is null
    or (
      array_length(target_grades, 1) between 1 and 3
      and target_grades <@ array[1, 2, 3]
    )
  );

alter table public.notices
  drop constraint if exists notices_apply_method_length;

alter table public.notices
  add constraint notices_apply_method_length
  check (apply_method is null or char_length(apply_method) <= 120);

-- -----------------------------------------------------------------------------
-- 3. 대상 학년 필터·마감 정렬을 위한 인덱스 (행 수가 적어도 목록 쿼리에 쓰인다)
-- -----------------------------------------------------------------------------
create index if not exists notices_apply_deadline_idx
  on public.notices (apply_deadline)
  where apply_deadline is not null;

create index if not exists notices_target_grades_idx
  on public.notices using gin (target_grades);
