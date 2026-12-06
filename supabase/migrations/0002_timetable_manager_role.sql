-- =============================================================================
-- 동해온 (Donghae On) — 0002 시간표 관리자 권한 (can_manage_timetable)
-- =============================================================================
-- 요구(회장님): "특정 선생님에게 전교 시간표 관리 권한을 줘야 한다"
--
-- 정리
--   · 직급(role)은 그대로 두고, **사람 단위**로 시간표 관리 권한을 하나 더 준다.
--     (교장·교감은 항상 갖고, 담임·교과 선생님은 교장·교감이 위임했을 때만 갖는다)
--   · 0001의 `can_write_class()`는 "담당 반만" 쓸 수 있다. 위임받은 선생님은
--     담임 반이 아니어도 전교 `timetable_overrides`를 등록·수정·삭제할 수 있어야 하므로
--     `manages_timetable_of()`를 새로 만들고 RLS 정책을 하나 더 얹는다.
--     (Postgres의 permissive 정책은 OR로 합쳐지므로 0001 정책은 그대로 둔다)
--   · 학생·학부모가 스스로 권한을 올리지 못하도록 `guard_profile_privileges()` 트리거에
--     `can_manage_timetable` 변경 차단을 추가한다.
--   · 켜고 끄는 일은 **함수 하나**(`set_timetable_manager`)로만 하게 해
--     앱(PC 웹·모바일)이 같은 경로를 쓰고 감사(audit)를 붙이기 쉽게 한다.
--
-- 대상 테이블: `profiles` (memberships가 아니라 profiles)
--   - 위임은 "이 사람이 전교 시간표를 관리한다"는 사람 속성이라 반 소속(memberships)과 무관하다.
--   - RLS 헬퍼(`current_role()`, `is_school_admin()`)도 이미 profiles를 읽는다.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 열 추가
-- -----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists can_manage_timetable boolean not null default false;

comment on column public.profiles.can_manage_timetable is
  '시간표 관리자 권한. 교장·교감이 위임하면 담임 반이 아니어도 전교 timetable_overrides를 등록·수정·삭제할 수 있다.';

-- 위임받은 교사를 학교 단위로 빠르게 찾기 위한 부분 인덱스
create index if not exists profiles_timetable_manager_idx
  on public.profiles (school_id)
  where can_manage_timetable;

-- -----------------------------------------------------------------------------
-- 2. 권한 판정 함수 (security definer — RLS 재귀를 피한다)
-- -----------------------------------------------------------------------------

-- 내가 시간표 관리자인가 (승인된 담임·교과 교사 중 can_manage_timetable = true)
create or replace function public.can_manage_timetable()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.status = 'approved'
      and p.can_manage_timetable
      and p.role in ('homeroom_teacher', 'subject_teacher')
  );
$$;
comment on function public.can_manage_timetable() is
  '현재 사용자가 위임받은 시간표 관리자인지. 학생·교장·교감은 이 함수로는 false(교장·교감은 is_school_admin으로 이미 허용).';

-- 위임받은 교사가 이 반의 시간표를 관리할 수 있는가 — 같은 학교의 반만
create or replace function public.manages_timetable_of(target_class uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    join public.classes c on c.id = target_class
    where p.id = auth.uid()
      and p.status = 'approved'
      and p.can_manage_timetable
      and p.role in ('homeroom_teacher', 'subject_teacher')
      and p.school_id = c.school_id
  );
$$;
comment on function public.manages_timetable_of(uuid) is
  '위임받은 시간표 관리자가 같은 학교의 그 반 시간표를 관리할 수 있는지. 다른 학교 반은 false.';

-- -----------------------------------------------------------------------------
-- 3. 교장·교감이 특정 교사에게 켜고 끄는 함수
-- -----------------------------------------------------------------------------
create or replace function public.set_timetable_manager(target_profile uuid, enabled boolean)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  updated public.profiles;
begin
  if not public.is_school_admin() then
    raise exception '시간표 관리자 권한은 교장·교감만 바꿀 수 있습니다.'
      using errcode = '42501';
  end if;

  update public.profiles p
     set can_manage_timetable = enabled
   where p.id = target_profile
     and p.role in ('homeroom_teacher', 'subject_teacher')
     and p.school_id = public.my_school_id()
  returning * into updated;

  if not found then
    raise exception '대상 교사를 찾을 수 없습니다. 같은 학교의 담임·교과 교사만 지정할 수 있습니다.'
      using errcode = 'P0002';
  end if;

  return updated;
end;
$$;
comment on function public.set_timetable_manager(uuid, boolean) is
  '교장·교감이 특정 담임·교과 교사의 시간표 관리 권한을 켜고 끈다. 같은 학교 교사만 대상.';

-- -----------------------------------------------------------------------------
-- 4. 권한 관련 열 보호 — 본인·학생이 스스로 권한을 올리지 못하게
--    (0001의 트리거 함수에 can_manage_timetable 조건을 더한다)
-- -----------------------------------------------------------------------------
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
     or new.can_manage_timetable is distinct from old.can_manage_timetable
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
-- 5. RLS — 위임받은 교사는 같은 학교 모든 반의 시간표 변경을 읽고 쓴다
--    (0001의 timetable_overrides_select / _write 정책은 담당 반만 허용한다)
-- -----------------------------------------------------------------------------
drop policy if exists timetable_overrides_manager_select on public.timetable_overrides;
create policy timetable_overrides_manager_select on public.timetable_overrides
  for select to authenticated
  using (public.manages_timetable_of(class_id));

drop policy if exists timetable_overrides_manager_write on public.timetable_overrides;
create policy timetable_overrides_manager_write on public.timetable_overrides
  for all to authenticated
  using (public.manages_timetable_of(class_id))
  with check (public.manages_timetable_of(class_id));

-- -----------------------------------------------------------------------------
-- 6. 함수 실행 권한 — 로그인한 사용자만
-- -----------------------------------------------------------------------------
revoke all on function public.can_manage_timetable() from public;
revoke all on function public.manages_timetable_of(uuid) from public;
revoke all on function public.set_timetable_manager(uuid, boolean) from public;

grant execute on function public.can_manage_timetable() to authenticated;
grant execute on function public.manages_timetable_of(uuid) to authenticated;
grant execute on function public.set_timetable_manager(uuid, boolean) to authenticated;
