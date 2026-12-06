-- =============================================================================
-- 동해온 (Donghae On) — 0020 반 톡은 그 반 학생·교사·관리자만
-- =============================================================================
-- 0001/0014의 `messages_select`·`messages_insert`는 `can_read_class(class_id)`만 봤다.
-- 그 반의 승인된 구성원이면 누구나 참이므로, **학부모 계정도 반 톡을 읽고 쓸 수 있었다.**
-- 앱은 학부모 화면에서 학급 단톡을 빼고 학교 공지·가정통신문·급식만 보여 준다
-- (`src/screens/ParentHomeScreen.tsx` 머리말). 화면에 없을 뿐 서버는 열려 있었다.
--
-- 실DB 확인(2026-12-07, 테스트 학부모 계정):
--   POST /rest/v1/messages {class_id, author_id(학부모), body} → 201 (글이 저장됨)
--
-- 고침
--   · 반 톡 읽기·쓰기: 그 반의 승인된 학생, 그 반 담임·교과, 교장·교감
--   · 학부모·미승인·다른 반: 0행 / 403
--   · 단톡방(`room_id` 글)은 지금처럼 `is_room_member` 기준이다. 학부모가 초대된
--     방은 그대로 쓸 수 있다(방 멤버 자체가 초대·구성원 기록이다).
--
-- 학부모에게 반 톡을 열어 주기로 제품이 정하면 이 파일을 되돌리는 대신
-- `is_class_chat_member`에 parent를 더하면 된다(그때는 화면도 같이).
-- =============================================================================

create or replace function public.is_class_chat_member(target_class uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_school_admin()
      or exists (
        select 1
        from public.memberships m
        where m.profile_id = auth.uid()
          and m.class_id = target_class
          and m.status = 'approved'
          and m.role in ('student', 'homeroom_teacher', 'subject_teacher')
      );
$$;

comment on function public.is_class_chat_member(uuid) is
  '그 반 반 톡 구성원. 승인된 학생·담임·교과와 교장·교감. 학부모는 제외.';

revoke all on function public.is_class_chat_member(uuid) from public, anon, authenticated;
grant execute on function public.is_class_chat_member(uuid) to authenticated;

drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages
  for select to authenticated
  using (
    public.is_approved()
    and class_id is not null
    and public.is_class_chat_member(class_id)
    and deleted_at is null
    and not public.is_blocked_by_me(author_id)
  );

comment on policy messages_select on public.messages is
  '반 톡은 그 반 학생·담임·교과·관리자만. 학부모·다른 반은 보지 않는다.';

drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages
  for insert to authenticated
  with check (
    public.is_approved()
    and class_id is not null
    and public.is_class_chat_member(class_id)
    and author_id = auth.uid()
    and room_id is null
  );

comment on policy messages_insert on public.messages is
  '반 톡 글은 그 반 학생·담임·교과·관리자만, room_id 없이 넣는다.';
