-- =============================================================================
-- 동해온 (Donghae On) — 0014 개인톡·단톡방·학년 열람
-- =============================================================================
-- 이 파일은 저장소에만 있다. 실DB(cvkugxeetvllepddvlqi)에는 적용하지 않았다.
-- 공지 Q&A(`notice_questions`)는 열린 PR의 0013이다. 이 파일은 그 표가 없어도
-- 0001~0012 다음으로 적용할 수 있게 0014로 둔다.
--
-- 막는 구멍
--   1. 개인톡 받은 사람이 UPDATE로 본문·보낸 사람을 바꿀 수 있다.
--      0009가 direct_messages UPDATE를 통째로 줬고, 0007 정책은 recipient_id만 본다.
--   2. 학교 공지(notices_select)는 승인만 보면 학년을 안 가른다.
--      가정통신문은 target_grade만 보고, target_grades만 있으면 전교가 읽는다.
--      학부모 profiles.grade는 null이라 자녀 학년을 못 쓴다.
--   3. 반 톡 INSERT(messages_insert)가 room_id를 안 본다.
--      그 반을 읽을 수 있으면 다른 방 id를 끼워 넣을 수 있다.
--   4. 방 메시지(class_id null)는 교사가 숨기지 못하고, 신고 정책이
--      can_read_class(class_id)라 방 글 신고가 거절된다.
--      방 목록도 숨긴 글·내가 차단한 사람을 정책에서 안 거른다.
--   5. 같은 반·담임 프로필 정책이 memberships를 인라인으로 읽어
--      학생은 담임 프로필을 못 보고, 1:1 보내기가 42501이 된다.
--      학교의 승인된 프로필 전체로 넓히지는 않는다.
--   6. 단톡방 관리자가 chat_rooms의 school_id·class_id·kind를 바꿀 수 있다.
--      can_manage_room(id)가 옛 행만 보기 때문이다.
--
-- 하지 않는 것
--   · 학부모 승인·자녀 연결 화면은 없다. 승인된 parent_links만 학년에 넣는다.
--   · 개인톡 신고 표는 만들지 않는다.
--   · 0010의 newsletters_select_teacher(교사 전체 읽기)는 그대로 둔다.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 학년 — 내 학년 · 승인된 반 학년 · 승인된 자녀의 반·프로필 학년
-- -----------------------------------------------------------------------------
create or replace function public.my_audience_grades()
returns integer[]
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(array_agg(distinct g), '{}'::integer[])
  from (
    select p.grade as g
    from public.profiles p
    where p.id = auth.uid()
      and p.status = 'approved'
      and p.grade is not null
    union
    select c.grade
    from public.memberships m
    join public.classes c on c.id = m.class_id
    where m.profile_id = auth.uid()
      and m.status = 'approved'
      and c.grade is not null
    union
    select c.grade
    from public.parent_links pl
    join public.memberships sm
      on sm.profile_id = pl.student_id
     and sm.status = 'approved'
    join public.classes c on c.id = sm.class_id
    where pl.parent_id = auth.uid()
      and pl.status = 'approved'
      and c.grade is not null
    union
    select child.grade
    from public.parent_links pl
    join public.profiles child on child.id = pl.student_id
    where pl.parent_id = auth.uid()
      and pl.status = 'approved'
      and child.status = 'approved'
      and child.grade is not null
  ) grades
  where g is not null;
$$;

comment on function public.my_audience_grades() is
  '이 사람이 볼 학년. 본인 학년, 승인된 소속 반, 승인된 자녀의 반·프로필 학년.';

-- 학년 목록이 있으면 겹침, 단일 학년만 있으면 그 값, 둘 다 없으면 전체.
-- 교장·교감·담임·교과는 학년과 상관없이 본다. 연결 없는 학부모는 빈 학년이라
-- 학년 지정 글을 못 본다.
create or replace function public.audience_grades_visible(single integer, grade_list integer[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_school_admin()
      or public.is_teacher()
      or case
           when grade_list is not null and cardinality(grade_list) > 0 then
             grade_list && public.my_audience_grades()
           when single is not null then
             single = any (public.my_audience_grades())
           else
             true
         end;
$$;

comment on function public.audience_grades_visible(integer, integer[]) is
  '학교 공지·가정통신문 학년 대상. 목록이 있으면 목록이 단일 학년보다 우선한다.';

-- 같은 반(둘 다 승인)이거나, 내 반의 담임이거나, 내가 그 학생의 담임인 경우.
-- 학교의 승인된 사람 전체는 아니다. 대기 중인 같은 반은 아니다.
create or replace function public.shares_approved_class(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select target is not null
     and target <> auth.uid()
     and public.is_approved()
     and exists (
       select 1
       from public.profiles p
       where p.id = target
         and p.status = 'approved'
         and p.school_id = public.my_school_id()
     )
     and (
       exists (
         select 1
         from public.memberships me
         join public.memberships them on them.class_id = me.class_id
         where me.profile_id = auth.uid()
           and me.status = 'approved'
           and me.class_id is not null
           and them.profile_id = target
           and them.status = 'approved'
       )
       or exists (
         select 1
         from public.memberships me
         join public.classes c on c.id = me.class_id
         where me.profile_id = auth.uid()
           and me.status = 'approved'
           and c.homeroom_teacher_id = target
       )
       or exists (
         select 1
         from public.classes c
         join public.memberships them on them.class_id = c.id
         where c.homeroom_teacher_id = auth.uid()
           and them.profile_id = target
           and them.status = 'approved'
       )
     );
$$;

comment on function public.shares_approved_class(uuid) is
  '승인된 같은 반이거나 그 반의 담임. 대기 소속과 다른 학교 프로필은 제외.';

create or replace function public.can_direct_message(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.shares_approved_class(target);
$$;

comment on function public.can_direct_message(uuid) is
  '1:1은 같은 반·담임에게만. 학교의 승인된 프로필 전체로는 보내지 않는다.';

-- 담임·교과가 담당 반 프로필을 읽는다. 승인 대기 학생도 포함한다.
-- (가입 승인 목록이 학생 이름을 잃으면 안 된다. 학생끼리의 대기 프로필은
--  shares_approved_class가 숨긴다.)
create or replace function public.teaches_member_profile(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_teacher()
     and target is not null
     and exists (
       select 1
       from public.memberships m
       where m.profile_id = target
         and m.class_id is not null
         and public.teaches_class(m.class_id)
     );
$$;

comment on function public.teaches_member_profile(uuid) is
  '담당 반 소속(대기 포함) 프로필. 학생 승인 목록용. memberships RLS를 타지 않는다.';

create or replace function public.can_report_message(target_message uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_approved()
     and exists (
       select 1
       from public.messages m
       where m.id = target_message
         and m.deleted_at is null
         and (
           (m.class_id is not null and public.can_read_class(m.class_id))
           or (m.room_id is not null and public.is_room_member(m.room_id))
         )
     );
$$;

comment on function public.can_report_message(uuid) is
  '숨겨지지 않은 반 글 또는 내가 속한 방 글을 신고할 수 있다.';

create or replace function public.can_review_message(target_message uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.messages m
    where m.id = target_message
      and (
        public.is_school_admin()
        or (m.class_id is not null and public.teaches_class(m.class_id))
        or (m.room_id is not null and public.can_manage_room(m.room_id))
      )
  );
$$;

comment on function public.can_review_message(uuid) is
  '학교 관리자, 그 반 교사, 그 방 관리자가 신고를 본다.';

revoke all on function public.my_audience_grades() from public;
revoke all on function public.audience_grades_visible(integer, integer[]) from public;
revoke all on function public.shares_approved_class(uuid) from public;
revoke all on function public.can_direct_message(uuid) from public;
revoke all on function public.teaches_member_profile(uuid) from public;
revoke all on function public.can_report_message(uuid) from public;
revoke all on function public.can_review_message(uuid) from public;

grant execute on function public.my_audience_grades() to authenticated;
grant execute on function public.audience_grades_visible(integer, integer[]) to authenticated;
grant execute on function public.shares_approved_class(uuid) to authenticated;
grant execute on function public.can_direct_message(uuid) to authenticated;
grant execute on function public.teaches_member_profile(uuid) to authenticated;
grant execute on function public.can_report_message(uuid) to authenticated;
grant execute on function public.can_review_message(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. 학교 공지 · 가정통신문 학년
--    반 공지(scope=class)는 학년 도우미를 쓰지 않고 can_read_class만 본다.
--    정책은 OR이라 기존 정책을 지우고 다시 만든다.
-- -----------------------------------------------------------------------------
drop policy if exists notices_select on public.notices;
create policy notices_select on public.notices
  for select to authenticated
  using (
    case
      when scope = 'school' then
        public.is_approved()
        and public.audience_grades_visible(null::integer, target_grades)
      else
        public.can_read_class(class_id)
    end
  );

comment on policy notices_select on public.notices is
  '학교 공지는 내 학년(자녀 학년 포함)·교사·관리자. 학년을 비우면 승인된 전원. 반 공지는 그 반만.';

drop policy if exists newsletters_select on public.newsletters;
create policy newsletters_select on public.newsletters
  for select to authenticated
  using (
    public.is_approved()
    and public.audience_grades_visible(target_grade, target_grades)
  );

comment on policy newsletters_select on public.newsletters is
  '가정통신문 학년. target_grades가 있으면 target_grade보다 우선. 0010 교사 정책은 그대로 OR.';

-- -----------------------------------------------------------------------------
-- 3. 메시지 — 반은 반만, 방은 방만. 방 숨김·신고.
-- -----------------------------------------------------------------------------
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
  for insert to authenticated
  with check (
    public.is_approved()
    and public.can_read_class(class_id)
    and author_id = auth.uid()
    and room_id is null
  );

comment on policy messages_insert on public.messages is
  '반 톡 글은 room_id 없이만 넣는다. 다른 방으로 끼워 넣지 못한다.';

drop policy if exists messages_insert_room on public.messages;
create policy messages_insert_room on public.messages
  for insert to authenticated
  with check (
    public.is_approved()
    and room_id is not null
    and class_id is null
    and author_id = auth.uid()
    and public.is_room_member(room_id)
  );

comment on policy messages_insert_room on public.messages is
  '단톡방 글은 class_id 없이, 승인된 참여자만 넣는다.';

drop policy if exists messages_select_room on public.messages;
create policy messages_select_room on public.messages
  for select to authenticated
  using (
    public.is_approved()
    and room_id is not null
    and public.is_room_member(room_id)
    and deleted_at is null
    and not public.is_blocked_by_me(author_id)
  );

comment on policy messages_select_room on public.messages is
  '방 참여자는 숨긴 글과 내가 차단한 사람 글을 보지 않는다.';

drop policy if exists messages_update_room_manager on public.messages;
create policy messages_update_room_manager on public.messages
  for update to authenticated
  using (room_id is not null and public.can_manage_room(room_id))
  with check (room_id is not null and public.can_manage_room(room_id));

comment on policy messages_update_room_manager on public.messages is
  '방 관리자(교장·교감·방장·그 반 교사)가 방 글을 숨긴다. 0011 컬럼 권한은 그대로다.';

drop policy if exists message_reports_select on public.message_reports;
create policy message_reports_select on public.message_reports
  for select to authenticated
  using (
    reporter_id = auth.uid()
    or public.can_review_message(message_id)
  );

comment on policy message_reports_select on public.message_reports is
  '신고자 본인, 또는 그 글의 반 교사·방 관리자·학교 관리자.';

drop policy if exists message_reports_insert on public.message_reports;
create policy message_reports_insert on public.message_reports
  for insert to authenticated
  with check (
    reporter_id = auth.uid()
    and public.can_report_message(message_id)
  );

comment on policy message_reports_insert on public.message_reports is
  '읽을 수 있는 반 글·방 글만 신고한다. class_id가 비어도 방 멤버이면 된다.';

drop policy if exists message_reports_review on public.message_reports;
create policy message_reports_review on public.message_reports
  for update to authenticated
  using (public.can_review_message(message_id))
  with check (public.can_review_message(message_id));

comment on policy message_reports_review on public.message_reports is
  '그 글을 관리하는 교사·방 관리자·학교 관리자만 신고를 처리한다.';

-- -----------------------------------------------------------------------------
-- 4. 프로필 · 1:1 보내기
--    본인(profiles_select_self)·학교 관리자(profiles_select_admin)는 그대로 둔다.
-- -----------------------------------------------------------------------------
drop policy if exists profiles_select_classmate on public.profiles;
create policy profiles_select_classmate on public.profiles
  for select to authenticated
  using (public.shares_approved_class(id));

comment on policy profiles_select_classmate on public.profiles is
  '승인된 같은 반과 그 반 담임 이름. 대기 중인 친구와 다른 학교는 안 보인다.';

drop policy if exists profiles_select_teacher on public.profiles;
create policy profiles_select_teacher on public.profiles
  for select to authenticated
  using (public.teaches_member_profile(id));

comment on policy profiles_select_teacher on public.profiles is
  '담임·교과가 담당 반 소속 프로필을 읽는다. 승인 대기 학생 포함.';

drop policy if exists direct_messages_insert_participant on public.direct_messages;
create policy direct_messages_insert_participant on public.direct_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and school_id = public.my_school_id()
    and public.can_direct_message(recipient_id)
  );

comment on policy direct_messages_insert_participant on public.direct_messages is
  '1:1은 같은 반·담임에게만. 받은 사람 프로필을 RLS 너머로 다시 읽지 않는다.';

-- -----------------------------------------------------------------------------
-- 5. 개인톡 — 받은 사람은 읽음 시각만
-- -----------------------------------------------------------------------------
revoke update on table public.direct_messages from authenticated;
revoke update on table public.direct_messages from anon;
revoke update on table public.direct_messages from public;

grant update (read_at) on table public.direct_messages to authenticated;

drop policy if exists direct_messages_update_recipient on public.direct_messages;
create policy direct_messages_update_recipient on public.direct_messages
  for update to authenticated
  using (recipient_id = auth.uid())
  with check (recipient_id = auth.uid());

comment on policy direct_messages_update_recipient on public.direct_messages is
  '받은 사람만 읽음 시각을 고친다. 본문·보낸 사람·받는 사람은 권한이 없다.';

create or replace function public.guard_direct_message_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.school_id is distinct from old.school_id
     or new.sender_id is distinct from old.sender_id
     or new.recipient_id is distinct from old.recipient_id
     or new.body is distinct from old.body
     or new.created_at is distinct from old.created_at
     or new.deleted_at is distinct from old.deleted_at
  then
    raise exception '개인톡의 내용·보낸 사람·받는 사람은 바꿀 수 없습니다.'
      using errcode = '42501';
  end if;

  if old.recipient_id is distinct from auth.uid() then
    raise exception '개인톡은 받은 사람만 읽음 표시를 할 수 있습니다.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function public.guard_direct_message_update() is
  '개인톡 UPDATE에서 읽음 시각 외의 칸과, 받은 사람이 아닌 수정을 거절한다.';

revoke all on function public.guard_direct_message_update() from public;
grant execute on function public.guard_direct_message_update() to authenticated;

drop trigger if exists guard_direct_message_update on public.direct_messages;
create trigger guard_direct_message_update
  before update on public.direct_messages
  for each row execute function public.guard_direct_message_update();

-- -----------------------------------------------------------------------------
-- 6. 단톡방 — 이름과 사용 여부만. 학교·반·종류는 고정
-- -----------------------------------------------------------------------------
revoke update on table public.chat_rooms from authenticated;
revoke update on table public.chat_rooms from anon;
revoke update on table public.chat_rooms from public;

grant update (name, is_active) on table public.chat_rooms to authenticated;

create or replace function public.guard_chat_room_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.school_id is distinct from old.school_id
     or new.class_id is distinct from old.class_id
     or new.kind is distinct from old.kind
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
  then
    raise exception '단톡방의 학교·반·종류는 바꿀 수 없습니다.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function public.guard_chat_room_update() is
  '단톡방 UPDATE에서 school_id·class_id·kind·만든 사람을 거절한다. 이름과 is_active만 남긴다.';

revoke all on function public.guard_chat_room_update() from public;
grant execute on function public.guard_chat_room_update() to authenticated;

drop trigger if exists guard_chat_room_update on public.chat_rooms;
create trigger guard_chat_room_update
  before update on public.chat_rooms
  for each row execute function public.guard_chat_room_update();
