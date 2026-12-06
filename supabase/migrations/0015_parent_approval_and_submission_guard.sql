-- =============================================================================
-- 0015 — 학부모 승인·자녀 연결, 제출물 신원 고정
-- =============================================================================
-- 0013(공지 Q&A)·0014(채팅·학년)와 독립이다. 0001~0007 다음이면 적용할 수 있다.
-- 실DB에는 적용하지 않는다.
--
-- 학부모
--   register_parent(0007)는 profiles(role=parent, pending)와 memberships만 만든다.
--   parent_links는 넣지 않고, 승인 목록은 학생 소속만 본다.
--   guard_profile_privileges(0003)는 담임이 학생 status만 바꿀 수 있어,
--   담임이 학부모 profiles.status를 직접 바꾸면 42501이 난다.
--   이 파일에서 트리거에 학부모 가지를 넣고, approve_parent_link로
--   프로필·소속·자녀 연결을 한 번에 처리한다.
--
-- 제출물
--   submissions_update_student는 student_id = auth.uid()만 본다.
--   학생은 자기 행의 class_id·assessment_id를 다른 반·다른 평가로 바꿀 수 있다.
--   student_id 자체는 WITH CHECK로 이미 못 바꾼다.
--   UPDATE 권한을 status·note·submitted_at으로 줄이고, 트리거가 신원 칸을 고정한다.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 프로필 트리거 — 담임이 자기 반 학부모 승인/거절만 추가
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

  -- 담임이 자기 반에 신청한 학부모를 승인/거절하는 경우 (approve_parent_link 경유)
  if old.role = 'parent'
     and new.role = 'parent'
     and new.school_id is not distinct from old.school_id
     and new.can_manage_timetable is not distinct from old.can_manage_timetable
     and new.status in ('approved', 'rejected')
     and (
       exists (
         select 1
         from public.memberships m
         where m.profile_id = new.id
           and m.class_id is not null
           and public.is_homeroom_of(m.class_id)
       )
       or (
         old.requested_class_id is not null
         and public.is_homeroom_of(old.requested_class_id)
       )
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

comment on function public.guard_profile_privileges() is
  '직급·승인·학교는 교장·교감만. 담임은 자기 반 학생과, 그 반에 신청한 학부모의 승인/거절만.';

revoke all on function public.guard_profile_privileges() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. 학부모 승인 + 자녀 연결
--    신청 반(requested_class_id)의 담임 또는 교장·교감만.
--    승인: 그 반의 승인된 학생만 자녀로 연결. 다른 반 학생은 거절.
--    거절: 프로필과 대기 소속만 rejected. parent_links는 만들지 않는다.
-- -----------------------------------------------------------------------------
create or replace function public.approve_parent_link(
  p_parent_id uuid,
  p_student_id uuid default null,
  p_approve boolean default false,
  p_relationship text default '보호자'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_parent public.profiles;
  v_class uuid;
  v_class_school uuid;
  v_relationship text;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;

  select * into v_parent from public.profiles where id = p_parent_id;
  if not found or v_parent.role <> 'parent' then
    raise exception '학부모 계정을 찾을 수 없습니다.' using errcode = '42501';
  end if;
  if v_parent.status is distinct from 'pending' then
    raise exception '이미 처리된 학부모 계정입니다.' using errcode = '42501';
  end if;

  v_class := v_parent.requested_class_id;
  if v_class is null then
    raise exception '신청 반이 없어 승인할 수 없습니다.' using errcode = '42501';
  end if;

  select c.school_id into v_class_school from public.classes c where c.id = v_class;
  if v_class_school is null or v_class_school is distinct from v_parent.school_id then
    raise exception '신청 반의 학교가 계정과 다릅니다.' using errcode = '42501';
  end if;

  if not (public.is_school_admin() or public.is_homeroom_of(v_class)) then
    raise exception '이 반의 담임이나 교장·교감만 학부모를 승인할 수 있습니다.'
      using errcode = '42501';
  end if;

  if p_approve then
    if p_student_id is null or p_student_id = p_parent_id then
      raise exception '연결할 자녀를 골라 주세요.' using errcode = '42501';
    end if;
    if not exists (
      select 1
      from public.profiles s
      join public.memberships m on m.profile_id = s.id
      where s.id = p_student_id
        and s.role = 'student'
        and s.status = 'approved'
        and s.school_id = v_parent.school_id
        and m.class_id = v_class
        and m.role = 'student'
        and m.status = 'approved'
    ) then
      raise exception '그 반의 승인된 학생만 자녀로 연결할 수 있습니다.'
        using errcode = '42501';
    end if;

    v_relationship := coalesce(nullif(trim(p_relationship), ''), '보호자');
    if char_length(v_relationship) > 20 then
      raise exception '관계는 20자 이내로 입력해 주세요.' using errcode = '22023';
    end if;

    update public.profiles
      set status = 'approved',
          approved_by = auth.uid(),
          approved_at = now()
      where id = p_parent_id;

    update public.memberships
      set status = 'approved',
          approved_by = auth.uid(),
          approved_at = now()
      where profile_id = p_parent_id
        and class_id = v_class
        and role = 'parent';

    if not found then
      insert into public.memberships (school_id, class_id, profile_id, role, status, approved_by, approved_at)
      values (v_parent.school_id, v_class, p_parent_id, 'parent', 'approved', auth.uid(), now())
      on conflict (class_id, profile_id) do update
        set role = 'parent',
            status = 'approved',
            approved_by = auth.uid(),
            approved_at = now();
    end if;

    insert into public.parent_links (
      parent_id, student_id, relationship, status, approved_by, approved_at
    )
    values (p_parent_id, p_student_id, v_relationship, 'approved', auth.uid(), now())
    on conflict (parent_id, student_id) do update
      set relationship = excluded.relationship,
          status = 'approved',
          approved_by = auth.uid(),
          approved_at = now();
  else
    update public.profiles
      set status = 'rejected',
          approved_by = auth.uid(),
          approved_at = now()
      where id = p_parent_id;

    update public.memberships
      set status = 'rejected',
          approved_by = auth.uid(),
          approved_at = now()
      where profile_id = p_parent_id
        and role = 'parent'
        and status = 'pending';
  end if;
end;
$$;

comment on function public.approve_parent_link(uuid, uuid, boolean, text) is
  '학부모 승인 시 신청 반의 승인된 학생 한 명과 parent_links를 만든다. 거절은 연결을 만들지 않는다.';

revoke all on function public.approve_parent_link(uuid, uuid, boolean, text) from public, anon;
grant execute on function public.approve_parent_link(uuid, uuid, boolean, text) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. 제출물 — 반·평가·학생은 고정. 상태·메모·제출 시각만 수정
-- -----------------------------------------------------------------------------
revoke update on table public.submissions from authenticated;

grant update (status, note, submitted_at)
  on table public.submissions
  to authenticated;

create or replace function public.guard_submission_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.class_id is distinct from old.class_id
     or new.assessment_id is distinct from old.assessment_id
     or new.student_id is distinct from old.student_id
     or new.created_at is distinct from old.created_at
  then
    raise exception '제출물의 반·평가·학생은 바꿀 수 없습니다.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function public.guard_submission_update() is
  '제출물 UPDATE에서 id·class_id·assessment_id·student_id·created_at을 거절한다.';

revoke all on function public.guard_submission_update() from public, anon, authenticated;

drop trigger if exists guard_submission_update on public.submissions;
create trigger guard_submission_update
  before update on public.submissions
  for each row execute function public.guard_submission_update();
