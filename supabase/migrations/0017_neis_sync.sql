-- =============================================================================
-- 0017 — NEIS 동기화 표 (학사일정·급식·시간표)
-- =============================================================================
-- 0013~0016과 독립이다. 실DB에는 적용하지 않는다.
-- 키는 이 파일에 넣지 않는다. 호출은 Edge Function neis-sync (서버 환경변수)만 한다.
-- 앱 역할은 아래 표를 읽기만 한다. insert·update·delete 는 주지 않는다.
-- =============================================================================

alter table public.school_events
  add column if not exists source text not null default 'manual';

alter table public.school_events
  add column if not exists external_key text;

do $$
begin
  alter table public.school_events
    add constraint school_events_source_check
    check (source in ('manual', 'neis'));
exception
  when duplicate_object then null;
end $$;

create unique index if not exists school_events_neis_key
  on public.school_events (school_id, external_key)
  where external_key is not null;

create table if not exists public.neis_meals (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools(id) on delete cascade,
  served_on   date not null,
  meal_type   text not null default '중식',
  lines       jsonb not null default '[]'::jsonb,
  calorie     text not null default '',
  note        text,
  synced_at   timestamptz not null default now(),
  unique (school_id, served_on, meal_type)
);

comment on table public.neis_meals is
  'NEIS 급식. 앱은 읽고, 쓰기는 neis-sync 함수(service_role)만.';

create table if not exists public.neis_timetable_slots (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools(id) on delete cascade,
  grade       int not null check (grade between 1 and 3),
  class_no    int not null check (class_no between 1 and 30),
  weekday     text not null check (weekday in ('mon', 'tue', 'wed', 'thu', 'fri')),
  period      int not null check (period between 1 and 12),
  subject     text not null,
  room        text,
  synced_at   timestamptz not null default now(),
  unique (school_id, grade, class_no, weekday, period)
);

comment on table public.neis_timetable_slots is
  'NEIS 주간 정규 시간표. 학년·반·요일·교시. 교사 이름은 저장하지 않는다.';

create table if not exists public.neis_sync_state (
  school_id        uuid primary key references public.schools(id) on delete cascade,
  meals_from       date,
  meals_to         date,
  timetable_from   date,
  timetable_to     date,
  events_from      date,
  events_to        date,
  synced_at        timestamptz not null default now()
);

comment on table public.neis_sync_state is
  '마지막 성공 동기화 구간. 이 행이 없으면 앱은 스냅샷·빈 시간표를 유지한다.';

alter table public.neis_meals enable row level security;
alter table public.neis_timetable_slots enable row level security;
alter table public.neis_sync_state enable row level security;

drop policy if exists neis_meals_select on public.neis_meals;
create policy neis_meals_select on public.neis_meals
  for select to authenticated
  using (public.is_approved() and school_id = public.my_school_id());

drop policy if exists neis_timetable_slots_select on public.neis_timetable_slots;
create policy neis_timetable_slots_select on public.neis_timetable_slots
  for select to authenticated
  using (public.is_approved() and school_id = public.my_school_id());

drop policy if exists neis_sync_state_select on public.neis_sync_state;
create policy neis_sync_state_select on public.neis_sync_state
  for select to authenticated
  using (public.is_approved() and school_id = public.my_school_id());

revoke all on public.neis_meals from public, anon, authenticated;
revoke all on public.neis_timetable_slots from public, anon, authenticated;
revoke all on public.neis_sync_state from public, anon, authenticated;

grant select on public.neis_meals to authenticated;
grant select on public.neis_timetable_slots to authenticated;
grant select on public.neis_sync_state to authenticated;
