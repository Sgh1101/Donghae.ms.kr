-- =============================================================================
-- 동해온 (Donghae On) — 0006 가정통신문 대상 학년 배열 · 동의/제출 · 제출 기록
-- =============================================================================
-- 요구(조사보고 P6): 가정통신문 제목에 `(1,2학년)`·`(3학년)`이 이미 적혀 있고, 내용이
--   **동의서·서류 제출**을 요구한다(금속탐지기 검사 동의, 고입 개인정보 동의). 학생·학부모가
--   "내 학년 것인지" 헤매고, 담임은 수합이 번거롭다.
--
-- 정리
--   · `newsletters.target_grades int[]` — 1·2학년처럼 **여러 학년**이 받는 통신문을 표현한다.
--     기존 `target_grade`(단일)는 그대로 둔다. 값이 있으면 앱이 `target_grades`를 우선한다.
--   · `newsletters.requires_response` — 동의서·제출이 필요한 통신문인지.
--   · `newsletters.response_kind` — '동의' | '제출'.
--   · `newsletters.response_deadline` — 회신 기한(날짜). 앱이 D-day 배지를 붙인다.
--   · `newsletter_submissions` — 학생이 "냈다"고 표시한 기록. 한 통신문·한 학생당 1행.
--
-- ⚠️ 이 마이그레이션을 적용하지 않아도 앱은 동작한다.
--    `select('*')`는 서버에 있는 컬럼만 돌려주고, 없는 테이블 조회는 앱이 빈 목록으로 처리해
--    **기기 저장만**으로 체크가 유지된다. 적용 후부터 서버에 기록되고 담임이 현황을 볼 수 있다.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. newsletters 열 추가
-- -----------------------------------------------------------------------------
alter table public.newsletters
  add column if not exists target_grades int[];

alter table public.newsletters
  add column if not exists requires_response boolean not null default false;

alter table public.newsletters
  add column if not exists response_kind text;

alter table public.newsletters
  add column if not exists response_deadline date;

comment on column public.newsletters.target_grades is
  '대상 학년 배열(1~3). 값이 있으면 target_grade보다 우선한다. 예: {1,2} = 1·2학년.';
comment on column public.newsletters.requires_response is
  '동의서·제출이 필요한 통신문이면 true. 학생 화면에 동의/제출 체크가 뜬다.';
comment on column public.newsletters.response_kind is
  '회신 종류: 동의 또는 제출. requires_response=true일 때만 쓴다.';
comment on column public.newsletters.response_deadline is
  '회신·제출 기한. 학생 화면의 D-day 배지가 이 값을 쓴다.';

alter table public.newsletters
  drop constraint if exists newsletters_target_grades_valid;

alter table public.newsletters
  add constraint newsletters_target_grades_valid
  check (
    target_grades is null
    or (
      array_length(target_grades, 1) between 1 and 3
      and target_grades <@ array[1, 2, 3]
    )
  );

alter table public.newsletters
  drop constraint if exists newsletters_response_kind_valid;

alter table public.newsletters
  add constraint newsletters_response_kind_valid
  check (response_kind is null or response_kind in ('동의', '제출'));

-- 동의/제출이 아닌 통신문에 회신 종류·기한만 붙는 것을 막는다 (값이 있어도 화면에 안 뜨지만, 데이터를 깨끗하게)
alter table public.newsletters
  drop constraint if exists newsletters_response_requires;

alter table public.newsletters
  add constraint newsletters_response_requires
  check (
    requires_response
    or (response_kind is null and response_deadline is null)
  );

create index if not exists newsletters_response_deadline_idx
  on public.newsletters (response_deadline)
  where requires_response;

-- -----------------------------------------------------------------------------
-- 2. 제출 기록 테이블
-- -----------------------------------------------------------------------------
create table if not exists public.newsletter_submissions (
  id              uuid primary key default gen_random_uuid(),
  newsletter_id   uuid not null references public.newsletters(id) on delete cascade,
  student_id      uuid not null references public.profiles(id) on delete cascade,
  kind            text not null default '동의' check (kind in ('동의', '제출')),
  acknowledged_at timestamptz not null default now(),
  unique (newsletter_id, student_id)
);

comment on table public.newsletter_submissions is
  '가정통신문 동의·제출 자기 기록. 학생이 앱에서 체크한 시각만 남긴다(서류 자체는 학교가 수합).';

create index if not exists newsletter_submissions_newsletter_idx
  on public.newsletter_submissions (newsletter_id);
create index if not exists newsletter_submissions_student_idx
  on public.newsletter_submissions (student_id);

alter table public.newsletter_submissions enable row level security;

-- 학생: 자기 행만 읽기·쓰기
drop policy if exists newsletter_submissions_select_own on public.newsletter_submissions;
create policy newsletter_submissions_select_own on public.newsletter_submissions
  for select using (student_id = auth.uid());

drop policy if exists newsletter_submissions_insert_own on public.newsletter_submissions;
create policy newsletter_submissions_insert_own on public.newsletter_submissions
  for insert with check (
    student_id = auth.uid()
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.role = 'student' and p.status = 'approved'
    )
  );

drop policy if exists newsletter_submissions_update_own on public.newsletter_submissions;
create policy newsletter_submissions_update_own on public.newsletter_submissions
  for update using (student_id = auth.uid())
  with check (student_id = auth.uid());

drop policy if exists newsletter_submissions_delete_own on public.newsletter_submissions;
create policy newsletter_submissions_delete_own on public.newsletter_submissions
  for delete using (student_id = auth.uid());

-- 교장·교감: 학교 전체 제출 현황 읽기 (수합 확인)
drop policy if exists newsletter_submissions_admin_read on public.newsletter_submissions;
create policy newsletter_submissions_admin_read on public.newsletter_submissions
  for select using (
    exists (
      select 1
      from public.newsletters n
      join public.profiles p on p.id = auth.uid()
      where n.id = newsletter_submissions.newsletter_id
        and p.school_id = n.school_id
        and p.role in ('principal', 'vice_principal')
        and p.status = 'approved'
    )
  );

-- 담임: 자기 반 학생의 제출 현황 읽기
drop policy if exists newsletter_submissions_homeroom_read on public.newsletter_submissions;
create policy newsletter_submissions_homeroom_read on public.newsletter_submissions
  for select using (
    exists (
      select 1
      from public.memberships m
      join public.classes c on c.id = m.class_id
      where m.profile_id = newsletter_submissions.student_id
        and m.status = 'approved'
        and c.homeroom_teacher_id = auth.uid()
    )
  );
