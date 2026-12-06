-- =============================================================================
-- 동해온 (Donghae On) — 0013 공지 Q&A
-- =============================================================================
-- 지금까지 `우리 반`의 공지 질문은 앱 메모리(`QaContext`)에만 있었다.
-- 로그인해도 샘플 질문이 그 반 글처럼 보였고, 신고는 알림만 띄웠다.
--
-- 이 파일은 질문을 반 단위로 서버에 둔다.
--   · 읽기: 승인된 사용자 중 그 반을 읽을 수 있는 사람. 숨긴 글과 내가 차단한 작성자는 제외.
--   · 쓰기: 그 반을 읽을 수 있는 본인만. 작성자·반·학교는 넣을 때 고정.
--   · 본문 수정·자기 글 숨김: 작성자. 숨긴 글은 되돌리지 못한다.
--   · 답변·교사 숨김: 담당 교사·학교 관리자. 답변 칸은 앱 화면은 아직 쓰지 않고, 표만 연다.
--   · 신고: message_reports 와 같은 사유. 차단은 기존 user_blocks 를 다시 쓴다.
--
-- 권한은 0009·0011과 같다.
--   새 표는 GRANT를 같이 넣는다. anon 은 권한이 없다.
--   authenticated 의 UPDATE 는 허용한 칸만. 반·작성자 변경은 권한과 트리거가 둘 다 거절한다.
-- 이 파일은 저장소에만 있다. 실DB 적용은 이 마이그레이션을 실행하기 전이다.
-- 2026-12-07(PR #43 리뷰): 실DB에 아직 적용하지 않은 상태라 같은 파일에서 고쳤다.
--   ① 트리거가 담당 교사의 질문 본문 수정을 막는다(답변·숨김만).
--   ② 답변이 달린 질문은 작성자가 본문을 고칠 수 없다.
--   ③ service_role·psql처럼 auth.uid()가 없는 실행은 트리거가 통과시킨다(운영 정리용).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 표
-- -----------------------------------------------------------------------------
create table if not exists public.notice_questions (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references public.schools(id) on delete cascade,
  class_id      uuid not null references public.classes(id) on delete cascade,
  author_id     uuid not null references public.profiles(id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 400),
  answer        text check (answer is null or char_length(answer) between 1 and 2000),
  answered_by   uuid references public.profiles(id) on delete set null,
  answered_at   timestamptz,
  created_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  deleted_by    uuid references public.profiles(id) on delete set null,
  constraint notice_questions_answer_pair check (
    (answer is null and answered_by is null and answered_at is null)
    or (answer is not null and answered_by is not null and answered_at is not null)
  )
);

create index if not exists notice_questions_class_created_idx
  on public.notice_questions (class_id, created_at desc);

comment on table public.notice_questions is
  '우리 반 공지 Q&A. 작성자는 본문과 자기 숨김만, 답변과 교사 숨김은 담당 교사·학교 관리자만.';

create table if not exists public.notice_question_reports (
  id           uuid primary key default gen_random_uuid(),
  question_id  uuid not null references public.notice_questions(id) on delete cascade,
  reporter_id  uuid not null references public.profiles(id) on delete cascade,
  reason       text not null check (reason in ('욕설·비하', '성희롱', '개인정보 노출', '스팸·광고', '기타')),
  detail       text,
  status       text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  reviewed_by  uuid references public.profiles(id) on delete set null,
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now(),
  unique (question_id, reporter_id)
);

comment on table public.notice_question_reports is
  '공지 Q&A 신고. 사유 문자열은 message_reports 와 같다.';

-- -----------------------------------------------------------------------------
-- 2. 권한 — 기본 권한이 넓게 붙어도 여기서 좁힌다
-- -----------------------------------------------------------------------------
revoke all on table public.notice_questions from public, anon, authenticated;
revoke all on table public.notice_question_reports from public, anon, authenticated;

grant select on table public.notice_questions to authenticated;
grant insert (school_id, class_id, author_id, body)
  on table public.notice_questions to authenticated;
grant update (body, answer, answered_by, answered_at, deleted_at, deleted_by)
  on table public.notice_questions to authenticated;

grant select on table public.notice_question_reports to authenticated;
grant insert (question_id, reporter_id, reason, detail)
  on table public.notice_question_reports to authenticated;
grant update (status, reviewed_by, reviewed_at)
  on table public.notice_question_reports to authenticated;

grant all on table public.notice_questions to service_role;
grant all on table public.notice_question_reports to service_role;

-- -----------------------------------------------------------------------------
-- 3. RLS
-- -----------------------------------------------------------------------------
alter table public.notice_questions enable row level security;
alter table public.notice_question_reports enable row level security;

drop policy if exists notice_questions_select on public.notice_questions;
create policy notice_questions_select on public.notice_questions
  for select to authenticated
  using (
    public.is_approved()
    and public.can_read_class(class_id)
    and deleted_at is null
    and not public.is_blocked_by_me(author_id)
  );

drop policy if exists notice_questions_insert on public.notice_questions;
create policy notice_questions_insert on public.notice_questions
  for insert to authenticated
  with check (
    public.is_approved()
    and author_id = auth.uid()
    and public.can_read_class(class_id)
    and school_id = (select c.school_id from public.classes c where c.id = class_id)
    and deleted_at is null
    and answer is null
  );

drop policy if exists notice_questions_update_own on public.notice_questions;
create policy notice_questions_update_own on public.notice_questions
  for update to authenticated
  using (author_id = auth.uid() and deleted_at is null)
  with check (
    author_id = auth.uid()
    and (deleted_at is null or deleted_by = auth.uid())
  );

drop policy if exists notice_questions_update_teacher on public.notice_questions;
create policy notice_questions_update_teacher on public.notice_questions
  for update to authenticated
  using (public.can_write_class(class_id))
  with check (public.can_write_class(class_id));

comment on policy notice_questions_update_own on public.notice_questions is
  '작성자는 숨겨지지 않은 자기 질문의 본문만 고치거나, 본인 기록으로 숨긴다. 복구와 답변은 불가.';

comment on policy notice_questions_update_teacher on public.notice_questions is
  '담당 교사·학교 관리자는 그 반 질문을 답하거나 숨긴다. 다른 반으로 옮기지 못한다.';

drop policy if exists notice_question_reports_select on public.notice_question_reports;
create policy notice_question_reports_select on public.notice_question_reports
  for select to authenticated
  using (
    reporter_id = auth.uid()
    or public.is_school_admin()
    or exists (
      select 1 from public.notice_questions q
      where q.id = notice_question_reports.question_id
        and public.can_write_class(q.class_id)
    )
  );

drop policy if exists notice_question_reports_insert on public.notice_question_reports;
create policy notice_question_reports_insert on public.notice_question_reports
  for insert to authenticated
  with check (
    reporter_id = auth.uid()
    and public.is_approved()
    and exists (
      select 1 from public.notice_questions q
      where q.id = notice_question_reports.question_id
        and public.can_read_class(q.class_id)
        and q.deleted_at is null
    )
  );

drop policy if exists notice_question_reports_review on public.notice_question_reports;
create policy notice_question_reports_review on public.notice_question_reports
  for update to authenticated
  using (
    public.is_school_admin()
    or exists (
      select 1 from public.notice_questions q
      where q.id = notice_question_reports.question_id
        and public.can_write_class(q.class_id)
    )
  )
  with check (
    public.is_school_admin()
    or exists (
      select 1 from public.notice_questions q
      where q.id = notice_question_reports.question_id
        and public.can_write_class(q.class_id)
    )
  );

-- -----------------------------------------------------------------------------
-- 4. 트리거 — 컬럼 권한을 다시 넓혀도 반·작성자·답변 주체는 고정
-- -----------------------------------------------------------------------------
create or replace function public.guard_notice_question_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  moderator boolean;
begin
  if new.id is distinct from old.id
     or new.school_id is distinct from old.school_id
     or new.class_id is distinct from old.class_id
     or new.author_id is distinct from old.author_id
     or new.created_at is distinct from old.created_at
  then
    raise exception '질문의 반·작성자는 바꿀 수 없습니다.'
      using errcode = '42501';
  end if;

  if old.deleted_at is not null and new.deleted_at is null then
    raise exception '숨긴 질문은 되돌릴 수 없습니다.'
      using errcode = '42501';
  end if;

  -- service_role·psql(마이그레이션·운영 정리)에는 JWT가 없어 auth.uid()가 null이다.
  -- RLS가 이미 이런 실행을 통과시키므로 트리거도 같은 기준으로 통과시킨다.
  if auth.uid() is null then
    return new;
  end if;

  moderator := public.can_write_class(old.class_id);

  if moderator then
    -- 답변·숨김만 허용한다. 학생이 쓴 질문 문장을 선생님이 고쳐 놓으면
    -- 누가 쓴 말인지 남지 않으므로 본문은 작성자만 바꾼다.
    if old.author_id is distinct from auth.uid()
       and new.body is distinct from old.body
    then
      raise exception '다른 사람이 쓴 질문의 본문은 고칠 수 없습니다.'
        using errcode = '42501';
    end if;

    if new.deleted_at is not null
       and old.deleted_at is null
       and new.deleted_by is distinct from auth.uid()
    then
      raise exception '질문 숨김 기록은 본인만 남길 수 있습니다.'
        using errcode = '42501';
    end if;

    if new.answer is not null and new.answered_by is distinct from auth.uid() then
      raise exception '답변 작성자는 본인이어야 합니다.'
        using errcode = '42501';
    end if;

    return new;
  end if;

  if old.author_id is distinct from auth.uid() then
    raise exception '다른 사람의 질문은 수정할 수 없습니다.'
      using errcode = '42501';
  end if;

  if new.answer is distinct from old.answer
     or new.answered_by is distinct from old.answered_by
     or new.answered_at is distinct from old.answered_at
  then
    raise exception '답변은 담당 선생님만 달 수 있습니다.'
      using errcode = '42501';
  end if;

  if old.answer is not null and new.body is distinct from old.body then
    raise exception '답변이 달린 질문은 본문을 고칠 수 없습니다.'
      using errcode = '42501';
  end if;

  if new.deleted_at is null then
    if new.deleted_by is distinct from old.deleted_by then
      raise exception '질문 숨김 기록은 바꿀 수 없습니다.'
        using errcode = '42501';
    end if;
    return new;
  end if;

  if new.deleted_by is distinct from auth.uid() then
    raise exception '질문 숨김 기록은 본인만 남길 수 있습니다.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function public.guard_notice_question_update() is
  '공지 Q&A UPDATE 에서 반·작성자 변경, 남의 본문 수정, 작성자의 답변 수정, 숨김 복구, 답변 뒤 본문 수정을 거절한다. auth.uid()가 없으면(service_role·psql) 통과.';

revoke all on function public.guard_notice_question_update() from public, anon, authenticated;

drop trigger if exists guard_notice_question_update on public.notice_questions;
create trigger guard_notice_question_update
  before update on public.notice_questions
  for each row execute function public.guard_notice_question_update();
