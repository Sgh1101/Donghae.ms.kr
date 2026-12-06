-- =============================================================================
-- 동해온 (Donghae On) — 0001 초기 스키마 · RLS
-- =============================================================================
-- 학생용 `동해온` 앱과 교사용 `동해온 교사용`(PC 웹 대시보드 + 모바일 관리자 모드)이
-- 같은 Supabase 프로젝트(Auth + Postgres + RLS + Realtime)를 공유한다.
--
-- 직급(role) 5종 — 아래 권한을 서버(RLS)가 강제한다. 앱을 믿지 않아도 되게.
--   principal         교장        : 학교 전체 관리 · 교사 추가/승인 · 전체 반 열람
--   vice_principal    교감        : 교장과 같은 범위(교사 승인 포함)
--   homeroom_teacher  담임 교사    : 담당 반 공지·수행평가·시험범위·시간표 변경·제출물·학생 가입 승인·반 톡 관리
--   subject_teacher   교과 교사    : 담당 반(배정된 반) 공지·수행평가·시험범위·시간표 변경·제출물·반 톡 관리
--   student           학생        : 승인 후 자기 반/학교 열람 · 제출 체크 · Q&A · 반 톡
--
-- 승인 상태: pending(대기) / approved(승인) / rejected(거절)
--   - 학생은 학번(학년·반·번호)·이름으로 가입 → pending. 담임/관리자 승인 전에는
--     자기 프로필·멤버십(대기 화면)만 조회할 수 있고 반 데이터는 한 줄도 보이지 않는다.
--   - 교사는 교장·교감이 계정을 추가하고 승인한다.
--
-- ⚠️ 실제 학생 개인정보(실명·학번·전화번호·주소)는 이 저장소에 넣지 않는다.
--    여기에는 스키마만 있고 데이터는 없다.
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- 0. 타입
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type where typname = 'app_role') then
    create type public.app_role as enum (
      'principal',
      'vice_principal',
      'homeroom_teacher',
      'subject_teacher',
      'student'
    );
  end if;
  if not exists (select 1 from pg_type where typname = 'approval_status') then
    create type public.approval_status as enum ('pending', 'approved', 'rejected');
  end if;
  if not exists (select 1 from pg_type where typname = 'notice_scope') then
    create type public.notice_scope as enum ('school', 'class');
  end if;
  if not exists (select 1 from pg_type where typname = 'timetable_change_kind') then
    create type public.timetable_change_kind as enum ('보강', '결강', '단축', '특별실');
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 1. 학교 · 반 · 사람 · 소속
-- -----------------------------------------------------------------------------
create table if not exists public.schools (
  id           uuid primary key default gen_random_uuid(),
  name         text not null,
  region       text,
  office_code  text,                       -- NEIS 시도교육청 코드
  school_code  text,                       -- NEIS 학교 코드
  created_at   timestamptz not null default now()
);
comment on table public.schools is '학교. NEIS schoolInfo의 officeCode·schoolCode를 보관한다.';

create table if not exists public.classes (
  id                   uuid primary key default gen_random_uuid(),
  school_id            uuid not null references public.schools(id) on delete cascade,
  academic_year        int  not null,
  semester             int  not null check (semester in (1, 2)),
  grade                int  not null check (grade between 1 and 3),
  class_no             int  not null check (class_no between 1 and 30),
  label                text,                -- '2학년 1반' 표시용 (선택)
  homeroom_teacher_id  uuid,                -- FK는 profiles 생성 후 아래에서 추가
  student_count        int  not null default 0,
  created_at           timestamptz not null default now(),
  unique (school_id, academic_year, semester, grade, class_no)
);
comment on table public.classes is '학년도·학기별 반. 학기가 바뀌어도 이전 학기 데이터는 그대로 남는다.';

create table if not exists public.profiles (
  id                 uuid primary key references auth.users(id) on delete cascade,
  school_id          uuid references public.schools(id) on delete set null,
  role               public.app_role not null default 'student',
  display_name       text not null,
  grade              int,                   -- 학생 학번의 학년
  class_no           int,                   -- 학생 학번의 반
  student_seq        int,                   -- 학생 학번의 번호
  subject            text,                  -- 교과 교사 담당 과목 (선택)
  requested_class_id uuid references public.classes(id) on delete set null,
  status             public.approval_status not null default 'pending',
  approved_by        uuid references public.profiles(id) on delete set null,
  approved_at        timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
comment on table public.profiles is 'auth.users 1:1 프로필. 학생은 학번(학년·반·번호)+이름으로 가입하고 승인 전에는 pending.';
comment on column public.profiles.requested_class_id is '학생이 가입할 때 고른 반. 담임이 다르면 승인하며 바로잡는다.';

alter table public.classes
  drop constraint if exists classes_homeroom_teacher_fk;
alter table public.classes
  add constraint classes_homeroom_teacher_fk
  foreign key (homeroom_teacher_id) references public.profiles(id) on delete set null;

create table if not exists public.memberships (
  id           uuid primary key default gen_random_uuid(),
  school_id    uuid not null references public.schools(id) on delete cascade,
  class_id     uuid references public.classes(id) on delete cascade, -- 교장·교감은 null
  profile_id   uuid not null references public.profiles(id) on delete cascade,
  role         public.app_role not null,
  status       public.approval_status not null default 'pending',
  approved_by  uuid references public.profiles(id) on delete set null,
  approved_at  timestamptz,
  created_at   timestamptz not null default now(),
  unique (class_id, profile_id)
);
comment on table public.memberships is '사람 ↔ 반 소속과 승인 상태. 학생 승인은 담임/관리자가, 교사 승인은 교장·교감이 한다.';

-- 교장·교감처럼 반이 없는 소속은 (school_id, profile_id)로 한 번만
create unique index if not exists memberships_school_admin_unique
  on public.memberships (school_id, profile_id)
  where class_id is null;

create index if not exists memberships_profile_idx on public.memberships (profile_id);
create index if not exists memberships_class_idx   on public.memberships (class_id);

-- -----------------------------------------------------------------------------
-- 2. 콘텐츠
-- -----------------------------------------------------------------------------
create table if not exists public.notices (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references public.schools(id) on delete cascade,
  class_id      uuid references public.classes(id) on delete cascade, -- 학교 공지는 null
  scope         public.notice_scope not null default 'class',
  category      text not null default '일반'
                check (category in ('학사', '행사', '안전', '일반', '보건', '진로', '방과후')),
  title         text not null check (char_length(title) between 1 and 200),
  body          text not null default '',
  attachments   jsonb not null default '[]'::jsonb,  -- [{ name, format: 'PDF'|'HWP', sizeLabel, path }]
  is_pinned     boolean not null default false,
  published_at  timestamptz,
  author_id     uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint notices_scope_target check (
    (scope = 'school' and class_id is null) or
    (scope = 'class'  and class_id is not null)
  )
);
comment on table public.notices is '공지. scope=school은 교장·교감이, scope=class는 담당 반 교사가 쓴다.';

create table if not exists public.newsletters (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references public.schools(id) on delete cascade,
  target_grade  int check (target_grade between 1 and 3),  -- null이면 전 학년
  title         text not null,
  body          text not null default '',
  attachments   jsonb not null default '[]'::jsonb,
  published_at  timestamptz,
  author_id     uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
comment on table public.newsletters is '가정통신문. 교장·교감이 올리고 학년 대상으로 거른다.';

create table if not exists public.assessments (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references public.classes(id) on delete cascade,
  subject      text not null,
  kind         text not null default '수행평가' check (kind in ('수행평가', '과제')),
  title        text not null,
  description  text not null default '',
  due_date     date,
  author_id    uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.exam_scopes (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references public.classes(id) on delete cascade,
  exam_name    text not null,
  subject      text not null,
  scope        text not null default '',
  exam_date    date,
  author_id    uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.timetable_overrides (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references public.classes(id) on delete cascade,
  date         date not null,
  period       int  not null check (period between 1 and 12),
  kind         public.timetable_change_kind not null,
  subject      text,
  teacher_name text,
  room         text,
  note         text,
  author_id    uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (class_id, date, period)
);
comment on table public.timetable_overrides is '보강·결강·단축·특별실. NEIS 정규 시간표 위에 덮어쓴다(관리자 수정 > NEIS).';

create table if not exists public.principal_messages (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references public.schools(id) on delete cascade,
  title         text not null,
  body          text not null default '',
  author_name   text not null default '교장 선생님',
  published_on  date not null default current_date,
  published_at  timestamptz,
  is_active     boolean not null default true,
  author_id     uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);
comment on table public.principal_messages is '교장 선생님 말씀. 등록된(활성) 글이 있을 때만 앱 홈에 카드가 뜨고, 없으면 섹션째 숨는다.';

create table if not exists public.school_events (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools(id) on delete cascade,
  title       text not null,
  starts_on   date not null,
  ends_on     date,
  kind        text not null default '기타' check (kind in ('시험', '행사', '방학', '기타')),
  created_at  timestamptz not null default now()
);
comment on table public.school_events is '학사일정. 교장·교감이 등록한다.';

create table if not exists public.submissions (
  id             uuid primary key default gen_random_uuid(),
  class_id       uuid not null references public.classes(id) on delete cascade,
  assessment_id  uuid not null references public.assessments(id) on delete cascade,
  student_id     uuid not null references public.profiles(id) on delete cascade,
  status         text not null default 'pending' check (status in ('pending', 'submitted', 'late')),
  note           text,
  submitted_at   timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (assessment_id, student_id)
);
comment on table public.submissions is '제출물 체크. 학생은 자기 것만 체크하고, 교사는 담당 반 전체를 관리한다.';

-- -----------------------------------------------------------------------------
-- 3. 반 톡 · 신고 · 차단
-- -----------------------------------------------------------------------------
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes(id) on delete cascade,
  author_id   uuid not null references public.profiles(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 2000),
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  deleted_by  uuid references public.profiles(id) on delete set null
);

create index if not exists messages_class_created_idx on public.messages (class_id, created_at desc);

create table if not exists public.message_reports (
  id           uuid primary key default gen_random_uuid(),
  message_id   uuid not null references public.messages(id) on delete cascade,
  reporter_id  uuid not null references public.profiles(id) on delete cascade,
  reason       text not null check (reason in ('욕설·비하', '성희롱', '개인정보 노출', '스팸·광고', '기타')),
  detail       text,
  status       text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  reviewed_by  uuid references public.profiles(id) on delete set null,
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now(),
  unique (message_id, reporter_id)
);

create table if not exists public.user_blocks (
  id          uuid primary key default gen_random_uuid(),
  blocker_id  uuid not null references public.profiles(id) on delete cascade,
  blocked_id  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (blocker_id, blocked_id),
  constraint user_blocks_not_self check (blocker_id <> blocked_id)
);

-- -----------------------------------------------------------------------------
-- 4. 권한 판정 함수 (security definer — RLS 재귀를 피한다)
-- -----------------------------------------------------------------------------
create or replace function public.my_profile()
returns public.profiles
language sql
stable
security definer
set search_path = public
as $$
  select * from public.profiles where id = auth.uid();
$$;

create or replace function public.is_approved()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and status = 'approved'
  );
$$;

create or replace function public.current_role()
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and status = 'approved';
$$;

-- 교장 · 교감 — 학교 전체 관리, 교사 추가·승인, 전체 반 열람
create or replace function public.is_school_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and status = 'approved'
      and role in ('principal', 'vice_principal')
  );
$$;

create or replace function public.is_teacher()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and status = 'approved'
      and role in ('homeroom_teacher', 'subject_teacher')
  );
$$;

create or replace function public.my_school_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select school_id from public.profiles where id = auth.uid() and status = 'approved';
$$;

-- 이 반을 맡은 담임 교사인가 (학생 가입 승인은 담임 몫)
create or replace function public.is_homeroom_of(target_class uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.profile_id = auth.uid()
      and m.class_id = target_class
      and m.status = 'approved'
      and m.role = 'homeroom_teacher'
  );
$$;

-- 이 반을 가르치는 교사인가 (담임·교과 모두)
create or replace function public.teaches_class(target_class uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.memberships m
    where m.profile_id = auth.uid()
      and m.class_id = target_class
      and m.status = 'approved'
      and m.role in ('homeroom_teacher', 'subject_teacher')
  );
$$;

-- 승인된 학생이 속한 반 (한 명 = 한 반)
create or replace function public.my_class_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select m.class_id
  from public.memberships m
  where m.profile_id = auth.uid()
    and m.status = 'approved'
    and m.class_id is not null
  limit 1;
$$;

-- 반 데이터 읽기: 관리자(전체) · 담당 교사 · 그 반 학생
create or replace function public.can_read_class(target_class uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_school_admin()
      or public.teaches_class(target_class)
      or public.my_class_id() = target_class;
$$;

-- 반 데이터 쓰기: 관리자 · 담당 반 교사
create or replace function public.can_write_class(target_class uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_school_admin() or public.teaches_class(target_class);
$$;

-- 차단: 내가 차단한 사람인가 (반 톡에서 글을 숨길 때)
create or replace function public.is_blocked_by_me(target_profile uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_blocks
    where blocker_id = auth.uid() and blocked_id = target_profile
  );
$$;

-- -----------------------------------------------------------------------------
-- 5. updated_at 자동 갱신
-- -----------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'notices', 'newsletters', 'assessments',
    'exam_scopes', 'timetable_overrides', 'submissions'
  ]
  loop
    execute format('drop trigger if exists set_updated_at on public.%I', t);
    execute format(
      'create trigger set_updated_at before update on public.%I
         for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- 프로필의 권한 관련 열은 관리자만 바꿀 수 있다 (학생이 스스로 role/status를 올리는 것 방지)
create or replace function public.guard_profile_privileges()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_school_admin() then
    return new;
  end if;

  if new.role is distinct from old.role
     or new.status is distinct from old.status
     or new.school_id is distinct from old.school_id
     or new.approved_by is distinct from old.approved_by
     or new.approved_at is distinct from old.approved_at
  then
    raise exception '권한·승인 상태는 교장·교감만 바꿀 수 있습니다.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists guard_profile_privileges on public.profiles;
create trigger guard_profile_privileges
  before update on public.profiles
  for each row execute function public.guard_profile_privileges();

-- -----------------------------------------------------------------------------
-- 6. RLS 켜기
-- -----------------------------------------------------------------------------
alter table public.schools              enable row level security;
alter table public.classes              enable row level security;
alter table public.profiles             enable row level security;
alter table public.memberships          enable row level security;
alter table public.notices              enable row level security;
alter table public.newsletters          enable row level security;
alter table public.assessments          enable row level security;
alter table public.exam_scopes          enable row level security;
alter table public.timetable_overrides  enable row level security;
alter table public.principal_messages   enable row level security;
alter table public.school_events        enable row level security;
alter table public.submissions          enable row level security;
alter table public.messages             enable row level security;
alter table public.message_reports      enable row level security;
alter table public.user_blocks          enable row level security;

-- 대화 중 drop&recreate가 안전하도록 정책을 먼저 지운다 (재실행 가능)
do $$
declare
  r record;
begin
  for r in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
  loop
    execute format('drop policy if exists %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

-- schools: 승인된 사용자는 자기 학교를, 관리자는 전체
create policy schools_select on public.schools
  for select to authenticated
  using (public.is_school_admin() or id = public.my_school_id());

create policy schools_admin_write on public.schools
  for all to authenticated
  using (public.is_school_admin())
  with check (public.is_school_admin());

-- classes: 반 목록은 가입 화면에서도 필요하므로 읽기는 넓게,
-- 교사 개인정보는 profiles RLS가 막는다.
create policy classes_select on public.classes
  for select to authenticated
  using (
    public.is_school_admin()
    or school_id = public.my_school_id()
    or exists (
      -- 승인 전 학생도 가입 화면에서 반을 고를 수 있게
      select 1 from public.profiles p where p.id = auth.uid()
    )
  );

create policy classes_admin_write on public.classes
  for insert to authenticated
  with check (public.is_school_admin());

create policy classes_admin_update on public.classes
  for update to authenticated
  using (public.is_school_admin() or public.is_homeroom_of(id))
  with check (public.is_school_admin() or public.is_homeroom_of(id));

create policy classes_admin_delete on public.classes
  for delete to authenticated
  using (public.is_school_admin());

-- profiles
--  · 본인: 승인 전에도 자기 프로필 1행은 볼 수 있다 (대기 화면)
--  · 관리자: 전체
--  · 교사: 자기 반 학생 프로필
create policy profiles_select_self on public.profiles
  for select to authenticated
  using (id = auth.uid());

create policy profiles_select_admin on public.profiles
  for select to authenticated
  using (public.is_school_admin());

create policy profiles_select_teacher on public.profiles
  for select to authenticated
  using (
    public.is_teacher()
    and exists (
      select 1
      from public.memberships m
      join public.memberships t
        on t.class_id = m.class_id
       and t.profile_id = auth.uid()
       and t.status = 'approved'
       and t.role in ('homeroom_teacher', 'subject_teacher')
      where m.profile_id = public.profiles.id
    )
  );

-- 학생 셀프 가입: student · pending 으로만 만들 수 있다
create policy profiles_insert_self on public.profiles
  for insert to authenticated
  with check (
    id = auth.uid()
    and role = 'student'
    and status = 'pending'
    and approved_by is null
  );

-- 교사 계정 추가: 교장·교감
create policy profiles_insert_admin on public.profiles
  for insert to authenticated
  with check (public.is_school_admin());

-- 본인 정보 수정(이름·학번 정정 요청 등) — role/status는 트리거가 막는다
create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy profiles_update_admin on public.profiles
  for update to authenticated
  using (public.is_school_admin())
  with check (public.is_school_admin());

create policy profiles_delete_admin on public.profiles
  for delete to authenticated
  using (public.is_school_admin());

-- memberships
create policy memberships_select_self on public.memberships
  for select to authenticated
  using (profile_id = auth.uid());   -- 승인 전 학생도 자기 대기 상태는 본다

create policy memberships_select_admin on public.memberships
  for select to authenticated
  using (public.is_school_admin());

create policy memberships_select_teacher on public.memberships
  for select to authenticated
  using (class_id is not null and public.teaches_class(class_id));

-- 학생 본인 소속 신청(pending)
create policy memberships_insert_self on public.memberships
  for insert to authenticated
  with check (
    profile_id = auth.uid()
    and role = 'student'
    and status = 'pending'
  );

-- 교사는 담임 반의 학생 소속을 승인/거절, 학교 관리자는 교사 소속까지
create policy memberships_insert_admin on public.memberships
  for insert to authenticated
  with check (public.is_school_admin());

create policy memberships_update_homeroom on public.memberships
  for update to authenticated
  using (
    class_id is not null
    and role = 'student'
    and public.is_homeroom_of(class_id)
  )
  with check (
    class_id is not null
    and role = 'student'
    and public.is_homeroom_of(class_id)
  );

create policy memberships_update_admin on public.memberships
  for update to authenticated
  using (public.is_school_admin())
  with check (public.is_school_admin());

create policy memberships_delete_admin on public.memberships
  for delete to authenticated
  using (public.is_school_admin());

-- notices: 학교 공지 = 승인된 전교생, 반 공지 = 그 반
create policy notices_select on public.notices
  for select to authenticated
  using (
    case
      when scope = 'school' then public.is_approved()
      else public.can_read_class(class_id)
    end
  );

create policy notices_insert on public.notices
  for insert to authenticated
  with check (
    case
      when scope = 'school' then public.is_school_admin()
      else public.can_write_class(class_id)
    end
    and author_id = auth.uid()
  );

create policy notices_update on public.notices
  for update to authenticated
  using (
    case
      when scope = 'school' then public.is_school_admin()
      else public.can_write_class(class_id)
    end
  )
  with check (
    case
      when scope = 'school' then public.is_school_admin()
      else public.can_write_class(class_id)
    end
  );

create policy notices_delete on public.notices
  for delete to authenticated
  using (
    case
      when scope = 'school' then public.is_school_admin()
      else public.can_write_class(class_id)
    end
  );

-- newsletters: 전교생 읽기(학년 대상이면 그 학년만), 쓰기는 교장·교감
create policy newsletters_select on public.newsletters
  for select to authenticated
  using (
    public.is_approved()
    and (
      target_grade is null
      or target_grade = (select grade from public.profiles where id = auth.uid())
      or public.is_school_admin()
    )
  );

create policy newsletters_admin_write on public.newsletters
  for all to authenticated
  using (public.is_school_admin())
  with check (public.is_school_admin());

-- assessments · exam_scopes · timetable_overrides: 반 단위 읽기/교사 쓰기
create policy assessments_select on public.assessments
  for select to authenticated
  using (public.can_read_class(class_id));
create policy assessments_write on public.assessments
  for all to authenticated
  using (public.can_write_class(class_id))
  with check (public.can_write_class(class_id));

create policy exam_scopes_select on public.exam_scopes
  for select to authenticated
  using (public.can_read_class(class_id));
create policy exam_scopes_write on public.exam_scopes
  for all to authenticated
  using (public.can_write_class(class_id))
  with check (public.can_write_class(class_id));

create policy timetable_overrides_select on public.timetable_overrides
  for select to authenticated
  using (public.can_read_class(class_id));
create policy timetable_overrides_write on public.timetable_overrides
  for all to authenticated
  using (public.can_write_class(class_id))
  with check (public.can_write_class(class_id));

-- principal_messages: 승인된 전교생 읽기, 교장·교감 쓰기
create policy principal_messages_select on public.principal_messages
  for select to authenticated
  using (public.is_approved() and is_active);

create policy principal_messages_admin_write on public.principal_messages
  for all to authenticated
  using (public.is_school_admin())
  with check (public.is_school_admin() and author_id = auth.uid());

-- school_events: 승인된 전교생 읽기, 교장·교감 쓰기
create policy school_events_select on public.school_events
  for select to authenticated
  using (public.is_approved());

create policy school_events_admin_write on public.school_events
  for all to authenticated
  using (public.is_school_admin())
  with check (public.is_school_admin());

-- submissions: 학생은 자기 것만, 교사는 담당 반 전체
create policy submissions_select on public.submissions
  for select to authenticated
  using (student_id = auth.uid() or public.can_read_class(class_id));

create policy submissions_insert_student on public.submissions
  for insert to authenticated
  with check (student_id = auth.uid() and public.can_read_class(class_id));

create policy submissions_update_student on public.submissions
  for update to authenticated
  using (student_id = auth.uid())
  with check (student_id = auth.uid());

create policy submissions_teacher_write on public.submissions
  for all to authenticated
  using (public.can_write_class(class_id))
  with check (public.can_write_class(class_id));

-- messages: 승인된 그 반 학생·담당 교사. 내가 차단한 사람 글은 안 보인다.
create policy messages_select on public.messages
  for select to authenticated
  using (
    public.is_approved()
    and public.can_read_class(class_id)
    and deleted_at is null
    and not public.is_blocked_by_me(author_id)
  );

create policy messages_insert on public.messages
  for insert to authenticated
  with check (
    public.is_approved()
    and public.can_read_class(class_id)
    and author_id = auth.uid()
  );

create policy messages_update_own on public.messages
  for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid());

create policy messages_delete_teacher on public.messages
  for delete to authenticated
  using (public.can_write_class(class_id));

-- message_reports: 신고자 본인 + 담당 교사·관리자
create policy message_reports_select on public.message_reports
  for select to authenticated
  using (
    reporter_id = auth.uid()
    or public.is_school_admin()
    or exists (
      select 1 from public.messages m
      where m.id = message_reports.message_id
        and public.teaches_class(m.class_id)
    )
  );

create policy message_reports_insert on public.message_reports
  for insert to authenticated
  with check (
    reporter_id = auth.uid()
    and exists (
      select 1 from public.messages m
      where m.id = message_reports.message_id
        and public.can_read_class(m.class_id)
    )
  );

create policy message_reports_review on public.message_reports
  for update to authenticated
  using (
    public.is_school_admin()
    or exists (
      select 1 from public.messages m
      where m.id = message_reports.message_id
        and public.teaches_class(m.class_id)
    )
  )
  with check (
    public.is_school_admin()
    or exists (
      select 1 from public.messages m
      where m.id = message_reports.message_id
        and public.teaches_class(m.class_id)
    )
  );

-- user_blocks: 내 차단 목록만
create policy user_blocks_select on public.user_blocks
  for select to authenticated
  using (blocker_id = auth.uid());

create policy user_blocks_insert on public.user_blocks
  for insert to authenticated
  with check (blocker_id = auth.uid());

create policy user_blocks_delete on public.user_blocks
  for delete to authenticated
  using (blocker_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 7. 권한(GRANT) — anon은 아무것도 못 본다
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon;
grant usage on schema public to anon, authenticated;

grant select, insert, update, delete on
  public.schools, public.classes, public.profiles, public.memberships,
  public.notices, public.newsletters, public.assessments, public.exam_scopes,
  public.timetable_overrides, public.principal_messages, public.school_events,
  public.submissions, public.messages, public.message_reports, public.user_blocks
to authenticated;

-- -----------------------------------------------------------------------------
-- 8. Realtime — 반 톡·공지·수행평가·시간표 변경은 즉시 반영
-- -----------------------------------------------------------------------------
do $$
begin
  begin
    alter publication supabase_realtime add table public.messages;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.notices;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.assessments;
  exception when others then null;
  end;
  begin
    alter publication supabase_realtime add table public.timetable_overrides;
  exception when others then null;
  end;
end $$;
