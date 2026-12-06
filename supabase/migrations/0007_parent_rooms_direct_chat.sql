-- =============================================================================
-- 0007 — 학부모 역할 · 다중 단톡방 · 선생님 1:1 개인톡 · 상담 시간
-- =============================================================================
-- 회장님 지시(2026-12-06)
--   1) 학부모(student와 구분되는 parent) 가입·승인, 학부모는 반 톡 대신
--      학교 공지·가정통신문(동의/제출)·급식·시험 D-day를 본다.
--   2) 반 톡 / 교사 단톡방 / 학교 임원방 / 동아리·자율 방 / 선생님 1:1 개인톡
--   3) 선생님 개인톡 상담 가능 시간(기본 08:30~16:30), 근무시간 외 자동 안내
--
-- 적용 전에도 앱은 동작한다.
--   · 학부모 가입: Auth 계정만 만들어지고 "0007 적용 후 다시 로그인" 안내
--   · 다중 방·개인톡: 화면 미리보기 데이터로 보여 준다
--
-- 보안 원칙(0001과 동일)
--   · 모든 함수는 security definer, auth.uid() 기준
--   · anon 권한 없음, 승인(approved)된 사용자만 읽고 쓴다
--   · 개인톡은 보낸 사람·받는 사람만 읽는다 (교사도 남의 개인톡을 읽지 않는다)
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. 역할 enum에 parent 추가
-- -----------------------------------------------------------------------------
alter type public.app_role add value if not exists 'parent';

-- -----------------------------------------------------------------------------
-- 1. 학부모–자녀 연결 (학생과 학부모 계정을 잇는다)
--    가입 직후에는 반(membership)으로만 연결되고, 담임이 승인할 때 학생을 지정한다.
-- -----------------------------------------------------------------------------
create table if not exists public.parent_links (
  id            uuid primary key default gen_random_uuid(),
  parent_id     uuid not null references public.profiles(id) on delete cascade,
  student_id    uuid not null references public.profiles(id) on delete cascade,
  relationship  text not null default '보호자' check (char_length(relationship) between 1 and 20),
  status        public.approval_status not null default 'pending',
  approved_by   uuid references public.profiles(id) on delete set null,
  approved_at   timestamptz,
  created_at    timestamptz not null default now(),
  unique (parent_id, student_id)
);
comment on table public.parent_links is '학부모 계정–자녀 학생 연결. 담임·관리자가 승인한다.';

-- -----------------------------------------------------------------------------
-- 2. 선생님 개인톡 상담 시간
-- -----------------------------------------------------------------------------
create table if not exists public.teacher_office_hours (
  teacher_id          uuid primary key references public.profiles(id) on delete cascade,
  school_id           uuid not null references public.schools(id) on delete cascade,
  start_time          time not null default '08:30',
  end_time            time not null default '16:30',
  auto_reply_enabled  boolean not null default true,
  updated_at          timestamptz not null default now(),
  constraint teacher_office_hours_range check (start_time <> end_time)
);
comment on table public.teacher_office_hours is
  '선생님 개인톡 상담 가능 시간. 근무시간 외 메시지에는 자동 안내 문구를 보여 준다.';

-- -----------------------------------------------------------------------------
-- 3. 다중 단톡방
--    kind: class(반 톡) · teachers(교사 단톡) · leadership(임원방) · club(동아리·자율) · custom
-- -----------------------------------------------------------------------------
create table if not exists public.chat_rooms (
  id          uuid primary key default gen_random_uuid(),
  school_id   uuid not null references public.schools(id) on delete cascade,
  class_id    uuid references public.classes(id) on delete cascade,
  kind        text not null default 'custom'
              check (kind in ('class', 'teachers', 'leadership', 'club', 'custom')),
  name        text not null check (char_length(name) between 1 and 40),
  created_by  uuid references public.profiles(id) on delete set null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint chat_rooms_class_kind check (kind <> 'class' or class_id is not null)
);
comment on table public.chat_rooms is
  '반 톡 외 단톡방. 반 톡은 반마다 하나(unique), 임원방·동아리는 선생님이 개설·초대한다.';

create unique index if not exists chat_rooms_class_unique
  on public.chat_rooms (class_id)
  where kind = 'class' and is_active;

create table if not exists public.chat_room_members (
  room_id     uuid not null references public.chat_rooms(id) on delete cascade,
  profile_id  uuid not null references public.profiles(id) on delete cascade,
  role        text not null default 'member'
              check (role in ('member', 'owner', 'teacher', 'read_only')),
  status      public.approval_status not null default 'approved',
  joined_at   timestamptz not null default now(),
  primary key (room_id, profile_id)
);
comment on table public.chat_room_members is '단톡방 참여자. 교사가 초대하고, 학생은 승인 후 자동 입장한다.';

-- -----------------------------------------------------------------------------
-- 4. 권한 도우미
-- -----------------------------------------------------------------------------
create or replace function public.is_room_member(target_room uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.chat_room_members m
    where m.room_id = target_room
      and m.profile_id = auth.uid()
      and m.status = 'approved'
  );
$$;

create or replace function public.can_manage_room(target_room uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_school_admin()
      or exists (
        select 1
        from public.chat_room_members m
        where m.room_id = target_room
          and m.profile_id = auth.uid()
          and m.status = 'approved'
          and m.role = 'owner'
      )
      or exists (
        select 1
        from public.chat_rooms r
        where r.id = target_room
          and r.class_id is not null
          and public.teaches_class(r.class_id)
      );
$$;

-- 학부모도 승인되면 자녀 반 자료를 읽는다 — my_class_id()가 memberships(class_id)를
-- 그대로 쓰므로, parent 소속도 같은 반을 읽을 수 있다. (0001 can_read_class 유지)

-- -----------------------------------------------------------------------------
-- 5. RLS — parent_links
-- -----------------------------------------------------------------------------
alter table public.parent_links enable row level security;

drop policy if exists parent_links_select_own on public.parent_links;
create policy parent_links_select_own on public.parent_links
  for select to authenticated
  using (
    parent_id = auth.uid()
    or student_id = auth.uid()
    or public.is_school_admin()
    or exists (
      select 1 from public.memberships m
      join public.profiles s on s.id = public.parent_links.student_id
      where m.profile_id = auth.uid()
        and m.status = 'approved'
        and m.class_id is not null
        and m.class_id = s.requested_class_id
        and m.role = 'homeroom_teacher'
    )
  );

drop policy if exists parent_links_insert_teacher on public.parent_links;
create policy parent_links_insert_teacher on public.parent_links
  for insert to authenticated
  with check (public.is_school_admin() or public.is_teacher());

drop policy if exists parent_links_update_teacher on public.parent_links;
create policy parent_links_update_teacher on public.parent_links
  for update to authenticated
  using (public.is_school_admin() or public.is_teacher())
  with check (public.is_school_admin() or public.is_teacher());

-- -----------------------------------------------------------------------------
-- 6. RLS — teacher_office_hours
-- -----------------------------------------------------------------------------
alter table public.teacher_office_hours enable row level security;

drop policy if exists office_hours_select_school on public.teacher_office_hours;
create policy office_hours_select_school on public.teacher_office_hours
  for select to authenticated
  using (school_id = public.my_school_id() or teacher_id = auth.uid());

drop policy if exists office_hours_write_self on public.teacher_office_hours;
create policy office_hours_write_self on public.teacher_office_hours
  for insert to authenticated
  with check (teacher_id = auth.uid() and school_id = public.my_school_id());

drop policy if exists office_hours_update_self on public.teacher_office_hours;
create policy office_hours_update_self on public.teacher_office_hours
  for update to authenticated
  using (teacher_id = auth.uid())
  with check (teacher_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 7. RLS — chat_rooms / chat_room_members
-- -----------------------------------------------------------------------------
alter table public.chat_rooms enable row level security;

drop policy if exists chat_rooms_select on public.chat_rooms;
create policy chat_rooms_select on public.chat_rooms
  for select to authenticated
  using (
    public.is_room_member(id)
    or public.is_school_admin()
    or (class_id is not null and public.can_read_class(class_id))
  );

drop policy if exists chat_rooms_insert on public.chat_rooms;
create policy chat_rooms_insert on public.chat_rooms
  for insert to authenticated
  with check (
    school_id = public.my_school_id()
    and (public.is_school_admin() or public.is_teacher())
  );

drop policy if exists chat_rooms_update on public.chat_rooms;
create policy chat_rooms_update on public.chat_rooms
  for update to authenticated
  using (public.can_manage_room(id))
  with check (public.can_manage_room(id));

alter table public.chat_room_members enable row level security;

drop policy if exists room_members_select on public.chat_room_members;
create policy room_members_select on public.chat_room_members
  for select to authenticated
  using (
    profile_id = auth.uid()
    or public.is_room_member(room_id)
    or public.is_school_admin()
    or public.can_manage_room(room_id)
  );

drop policy if exists room_members_insert on public.chat_room_members;
create policy room_members_insert on public.chat_room_members
  for insert to authenticated
  with check (public.can_manage_room(room_id));

drop policy if exists room_members_delete on public.chat_room_members;
create policy room_members_delete on public.chat_room_members
  for delete to authenticated
  using (public.can_manage_room(room_id) or profile_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 8. messages — 방(chat_rooms) 메시지 지원
--    기존 반 톡(class_id) 정책은 그대로 두고, room_id가 있는 메시지만 방 참여자에게 허용
-- -----------------------------------------------------------------------------
alter table public.messages add column if not exists room_id uuid
  references public.chat_rooms(id) on delete cascade;

create index if not exists messages_room_created_idx
  on public.messages (room_id, created_at desc);

-- 학교 전체 방(임원방)은 반이 없으므로 class_id를 비울 수 있어야 한다.
alter table public.messages alter column class_id drop not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'messages_target_check'
  ) then
    alter table public.messages
      add constraint messages_target_check
      check (class_id is not null or room_id is not null);
  end if;
end $$;

drop policy if exists messages_select_room on public.messages;
create policy messages_select_room on public.messages
  for select to authenticated
  using (room_id is not null and public.is_room_member(room_id));

drop policy if exists messages_insert_room on public.messages;
create policy messages_insert_room on public.messages
  for insert to authenticated
  with check (
    room_id is not null
    and author_id = auth.uid()
    and public.is_room_member(room_id)
  );

-- -----------------------------------------------------------------------------
-- 9. 선생님 1:1 개인톡
--    보낸 사람·받는 사람만 읽는다. 교사·관리자도 남의 개인톡은 열람하지 않는다.
-- -----------------------------------------------------------------------------
create table if not exists public.direct_messages (
  id            uuid primary key default gen_random_uuid(),
  school_id     uuid not null references public.schools(id) on delete cascade,
  sender_id     uuid not null references public.profiles(id) on delete cascade,
  recipient_id  uuid not null references public.profiles(id) on delete cascade,
  body          text not null check (char_length(body) between 1 and 2000),
  created_at    timestamptz not null default now(),
  read_at       timestamptz,
  deleted_at    timestamptz,
  constraint direct_messages_not_self check (sender_id <> recipient_id)
);
comment on table public.direct_messages is
  '선생님 1:1 개인톡. 당사자만 읽고, 근무시간 외 자동 안내는 앱이 표시한다.';

create index if not exists direct_messages_pair_idx
  on public.direct_messages (sender_id, recipient_id, created_at desc);
create index if not exists direct_messages_recipient_idx
  on public.direct_messages (recipient_id, created_at desc);

alter table public.direct_messages enable row level security;

drop policy if exists direct_messages_select_participant on public.direct_messages;
create policy direct_messages_select_participant on public.direct_messages
  for select to authenticated
  using (sender_id = auth.uid() or recipient_id = auth.uid());

drop policy if exists direct_messages_insert_participant on public.direct_messages;
create policy direct_messages_insert_participant on public.direct_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and school_id = public.my_school_id()
    and exists (
      select 1 from public.profiles p
      where p.id = recipient_id
        and p.school_id = public.my_school_id()
        and p.status = 'approved'
    )
  );

drop policy if exists direct_messages_update_recipient on public.direct_messages;
create policy direct_messages_update_recipient on public.direct_messages
  for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

-- -----------------------------------------------------------------------------
-- 10. 학부모 자가 가입 — pending 학부모 + 자녀 반 소속(pending)
-- -----------------------------------------------------------------------------
create or replace function public.register_parent(
  p_school_code text default null,
  p_child_grade int default null,
  p_child_class_no int default null,
  p_display_name text default null,
  p_relationship text default '보호자'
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
    raise exception '보호자 이름을 입력해 주세요.' using errcode = '22023';
  end if;
  if p_child_grade is null or p_child_grade not between 1 and 3
     or p_child_class_no is null or p_child_class_no not between 1 and 30 then
    raise exception '자녀 학년·반이 올바르지 않습니다.' using errcode = '22023';
  end if;

  -- 재시도·이메일 확인 후 첫 로그인은 그대로 돌려준다.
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
    and grade = p_child_grade
    and class_no = p_child_class_no
  order by academic_year desc, semester desc
  limit 1;
  if v_class is null then
    raise exception '해당 학년·반을 찾을 수 없습니다. 반 설정(seed)을 확인해 주세요.'
      using errcode = 'P0002';
  end if;

  insert into public.profiles (
    id, school_id, role, status, display_name, requested_class_id
  )
  values (
    auth.uid(), v_school.id, 'parent', 'pending', trim(p_display_name), v_class.id
  )
  returning * into v_profile;

  insert into public.memberships (school_id, class_id, profile_id, role, status)
  values (v_school.id, v_class.id, auth.uid(), 'parent', 'pending')
  on conflict (class_id, profile_id) do nothing;

  return v_profile;
end;
$$;

comment on function public.register_parent(text, int, int, text, text) is
  '학부모 자가 가입: 자녀 학년·반으로 profiles(role=parent) + memberships(pending)를 만든다. 승인은 담임·관리자.';

-- -----------------------------------------------------------------------------
-- 11. 반 톡 방 자동 생성 (approve_student_membership과 같은 시점)
--     담임이 학생을 승인하면 그 반의 chat_rooms(kind=class)가 없을 때 만든다.
-- -----------------------------------------------------------------------------
create or replace function public.ensure_class_chat_room(target_class uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room uuid;
  v_class public.classes;
begin
  select * into v_class from public.classes where id = target_class;
  if v_class is null then
    return null;
  end if;

  select id into v_room
  from public.chat_rooms
  where class_id = target_class and kind = 'class' and is_active
  limit 1;

  if v_room is null then
    insert into public.chat_rooms (school_id, class_id, kind, name)
    values (v_class.school_id, target_class, 'class',
            coalesce(v_class.label, v_class.grade || '학년 ' || v_class.class_no || '반') || ' 반 톡')
    returning id into v_room;
  end if;

  return v_room;
end;
$$;

comment on function public.ensure_class_chat_room(uuid) is
  '반 톡 방을 반마다 하나 만든다. 승인 흐름에서 호출할 수 있다.';
