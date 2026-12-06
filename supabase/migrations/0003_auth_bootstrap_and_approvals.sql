-- =============================================================================
-- 동해온 (Donghae On) — 0003 가입 부트스트랩 · 승인 · 반 친구 프로필
-- =============================================================================
-- 0001·0002를 적용한 뒤 이 파일을 Supabase SQL Editor에서 실행하세요.
--
-- 왜 필요한가
--  1) 학생은 학번만 가지고 가입하는데, 프로필을 만들기 전에는 `classes`를 읽을 수 없어
--     (classes_select가 "profiles 행이 있는 사람"을 요구) school_id·class_id를 스스로 찾을 수 없다.
--     → `register_student()`가 학교 코드·학년·반으로 학교와 반을 찾아 프로필·소속을 원자적으로 만든다.
--     (EXPO_PUBLIC_SCHOOL_ID를 주면 앱이 0001 RLS 그대로 직접 insert할 수도 있다)
--  2) 담임 교사는 memberships는 승인할 수 있지만(0001 정책), profiles.status는 교장·교감만
--     바꿀 수 있어(guard_profile_privileges) 승인된 학생이 `is_approved()`를 통과하지 못한다.
--     → `approve_student_membership()`이 소속과 프로필 상태를 함께 바꾸고,
--       트리거는 "담임이 자기 반 학생을 승인하는 경우"만 통과시킨다.
--  3) 반 톡·Q&A에서 같은 반 학생의 이름을 보여 주려면 프로필 읽기 정책이 필요하다
--     (0001은 본인·관리자·교사만 허용).
--
-- 보안
--  · 모든 함수는 security definer이며 `auth.uid()` 기준으로만 동작한다.
--  · 학생은 pending(student)으로만 만들어지고, 교사는 pending(subject_teacher)으로만 만들어진다.
--    승인은 반드시 교장·교감(교사) / 담임·관리자(학생)가 한다.
--  · anon에게는 아무 권한도 주지 않는다 (0001의 revoke 유지).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. 같은 반 학생 프로필 읽기 (반 톡 작성자 이름·Q&A 표시)
-- -----------------------------------------------------------------------------
drop policy if exists profiles_select_classmate on public.profiles;
create policy profiles_select_classmate on public.profiles
  for select to authenticated
  using (
    public.is_approved()
    and exists (
      select 1
      from public.memberships me
      join public.memberships them on them.class_id = me.class_id
      where me.profile_id = auth.uid()
        and me.status = 'approved'
        and me.class_id is not null
        and them.profile_id = public.profiles.id
    )
  );
comment on policy profiles_select_classmate on public.profiles is
  '승인된 학생이 같은 반 친구의 프로필(이름)을 읽을 수 있다. 반 톡 작성자 표시용.';

-- 0001의 messages_update_own은 작성자만 수정할 수 있다. 교사·관리자의 '삭제'(deleted_at)도
-- UPDATE이므로 담당 반 교사에게 수정 정책을 하나 더 준다 (삭제 버튼이 RLS에 막히지 않게).
drop policy if exists messages_update_teacher on public.messages;
create policy messages_update_teacher on public.messages
  for update to authenticated
  using (public.can_write_class(class_id))
  with check (public.can_write_class(class_id));
comment on policy messages_update_teacher on public.messages is
  '담당 반 교사·관리자가 메시지를 숨김(deleted_at) 처리할 수 있다.';

-- -----------------------------------------------------------------------------
-- 1. 권한 트리거 — 담임의 학생 승인만 예외로 허용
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

  -- 담임이 자기 반 학생을 승인/거절하는 경우 (approve_student_membership 경유)
  --  · 직급·학교·시간표 권한은 그대로, status/approved_by/approved_at만 바뀐다.
  if old.role = 'student'
     and new.role = 'student'
     and new.school_id is not distinct from old.school_id
     and new.can_manage_timetable is not distinct from old.can_manage_timetable
     and new.status in ('approved', 'rejected')
     and exists (
       select 1
       from public.memberships m
       where m.profile_id = new.id
         and m.class_id is not null
         and public.is_homeroom_of(m.class_id)
     )
  then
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
-- 2. 학교 찾기 헬퍼 (코드가 없으면 첫 학교 — 단일 학교 배포 기준)
-- -----------------------------------------------------------------------------
create or replace function public.find_school_for_signup(p_school_code text)
returns public.schools
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_school public.schools;
begin
  if p_school_code is null or length(trim(p_school_code)) = 0 then
    select * into v_school from public.schools order by created_at asc limit 1;
  else
    select * into v_school
    from public.schools
    where school_code = p_school_code
       or lower(replace(name, ' ', '')) = lower(replace(p_school_code, ' ', ''))
    order by created_at asc
    limit 1;
  end if;
  return v_school;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. 학생 가입 — auth.signUp() 직후 호출
-- -----------------------------------------------------------------------------
create or replace function public.register_student(
  p_school_code text default null,
  p_grade int default null,
  p_class_no int default null,
  p_student_seq int default null,
  p_display_name text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_school public.schools;
  v_class public.classes;
  v_profile public.profiles;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;
  if p_display_name is null or length(trim(p_display_name)) = 0 then
    raise exception '이름을 입력해 주세요.' using errcode = '22023';
  end if;
  if p_grade is null or p_grade not between 1 and 3
     or p_class_no is null or p_class_no not between 1 and 30
     or p_student_seq is null or p_student_seq not between 1 and 99 then
    raise exception '학번(학년·반·번호)이 올바르지 않습니다.' using errcode = '22023';
  end if;

  -- 이미 등록된 경우(재시도·이메일 확인 후 첫 로그인)는 그대로 돌려준다.
  select * into v_profile from public.profiles where id = auth.uid();
  if found then
    return v_profile;
  end if;

  v_school := public.find_school_for_signup(p_school_code);
  if v_school is null then
    raise exception '학교 정보를 찾을 수 없습니다. supabase/seed_donghae.sql을 먼저 실행해 주세요.'
      using errcode = 'P0002';
  end if;

  select * into v_class
  from public.classes
  where school_id = v_school.id
    and grade = p_grade
    and class_no = p_class_no
  order by academic_year desc, semester desc
  limit 1;
  if v_class is null then
    raise exception '해당 학년·반을 찾을 수 없습니다. 반 설정(seed)을 확인해 주세요.'
      using errcode = 'P0002';
  end if;

  insert into public.profiles (
    id, school_id, role, status, display_name,
    grade, class_no, student_seq, requested_class_id
  )
  values (
    auth.uid(), v_school.id, 'student', 'pending', trim(p_display_name),
    p_grade, p_class_no, p_student_seq, v_class.id
  )
  returning * into v_profile;

  insert into public.memberships (school_id, class_id, profile_id, role, status)
  values (v_school.id, v_class.id, auth.uid(), 'student', 'pending')
  on conflict (class_id, profile_id) do nothing;

  return v_profile;
end;
$$;

comment on function public.register_student(text, int, int, int, text) is
  '학생 자가 가입: 학교 코드·학번·이름으로 profiles + memberships(pending)를 원자적으로 만든다.';

-- -----------------------------------------------------------------------------
-- 4. 교사 자가 가입 — pending 교과 교사 (승인은 교장·교감)
-- -----------------------------------------------------------------------------
create or replace function public.register_teacher(
  p_school_code text default null,
  p_display_name text default null,
  p_subject text default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public
as $$
declare
  v_school public.schools;
  v_profile public.profiles;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;
  if p_display_name is null or length(trim(p_display_name)) = 0 then
    raise exception '이름을 입력해 주세요.' using errcode = '22023';
  end if;

  select * into v_profile from public.profiles where id = auth.uid();
  if found then
    if v_profile.role = 'student' then
      raise exception '학생 계정으로는 교사 가입을 할 수 없습니다.' using errcode = '42501';
    end if;
    return v_profile;
  end if;

  v_school := public.find_school_for_signup(p_school_code);
  if v_school is null then
    raise exception '학교 정보를 찾을 수 없습니다. supabase/seed_donghae.sql을 먼저 실행해 주세요.'
      using errcode = 'P0002';
  end if;

  insert into public.profiles (
    id, school_id, role, status, display_name, subject
  )
  values (
    auth.uid(), v_school.id, 'subject_teacher', 'pending', trim(p_display_name),
    nullif(trim(coalesce(p_subject, '')), '')
  )
  returning * into v_profile;

  return v_profile;
end;
$$;

comment on function public.register_teacher(text, text, text) is
  '교사 자가 가입: pending 교과 교사 프로필을 만든다. 교장·교감 승인 전에는 아무 반도 관리할 수 없다.';

-- -----------------------------------------------------------------------------
-- 5. 학생 승인 — 소속과 프로필 상태를 함께 바꾼다 (담임·교장·교감)
-- -----------------------------------------------------------------------------
create or replace function public.approve_student_membership(
  p_membership_id uuid,
  p_approve boolean
)
returns public.memberships
language plpgsql
security definer
set search_path = public
as $$
declare
  v_membership public.memberships;
  v_status public.approval_status;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;

  select * into v_membership
  from public.memberships
  where id = p_membership_id
  for update;

  if not found then
    raise exception '승인 대기 항목을 찾을 수 없습니다.' using errcode = 'P0002';
  end if;

  if not (public.is_school_admin() or public.is_homeroom_of(v_membership.class_id)) then
    raise exception '학생 승인은 담임 또는 교장·교감만 할 수 있습니다.' using errcode = '42501';
  end if;

  if v_membership.role <> 'student' then
    raise exception '학생 소속만 승인할 수 있습니다.' using errcode = '22023';
  end if;

  v_status := case when p_approve then 'approved'::public.approval_status else 'rejected'::public.approval_status end;

  update public.memberships
     set status = v_status,
         approved_by = auth.uid(),
         approved_at = now()
   where id = v_membership.id
  returning * into v_membership;

  update public.profiles
     set status = v_status,
         approved_by = auth.uid(),
         approved_at = now()
   where id = v_membership.profile_id;

  return v_membership;
end;
$$;

comment on function public.approve_student_membership(uuid, boolean) is
  '담임·교장·교감이 학생 소속과 프로필 승인 상태를 함께 바꾼다.';

-- -----------------------------------------------------------------------------
-- 6. 실행 권한
-- -----------------------------------------------------------------------------
revoke all on function public.find_school_for_signup(text) from public;
revoke all on function public.register_student(text, int, int, int, text) from public;
revoke all on function public.register_teacher(text, text, text) from public;
revoke all on function public.approve_student_membership(uuid, boolean) from public;

grant execute on function public.find_school_for_signup(text) to authenticated;
grant execute on function public.register_student(text, int, int, int, text) to authenticated;
grant execute on function public.register_teacher(text, text, text) to authenticated;
grant execute on function public.approve_student_membership(uuid, boolean) to authenticated;
