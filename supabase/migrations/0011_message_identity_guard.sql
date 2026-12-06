-- =============================================================================
-- 동해온 (Donghae On) — 0011 반 톡 메시지 신원 고정
-- (PR #37에서 처음 쓴 번호는 0010이었으나, main에 `0010_newsletter_teacher_select.sql`이
--  먼저 머지되어 0011로 옮겼다. 적용 순서는 0010 다음이다. SQL 내용은 그대로.)
-- =============================================================================
-- 구멍: `messages_update_own`이 "내 글이면 모든 칸 수정"이었다.
--   학생은 `classes`를 넓게 읽을 수 있어 다른 반 UUID를 알고,
--   자기 글의 `class_id`(또는 `room_id`)만 바꿔 그 반 톡에 글을 넣을 수 있었다.
--   숨김(`deleted_at`)을 작성자가 되돌리는 것도 같은 정책으로 가능했다.
--
-- 막은 것
--   1. authenticated 의 UPDATE 권한을 body · deleted_at · deleted_by 로만 남긴다.
--      class_id · author_id · room_id · id · created_at 은 권한 단계에서 거절된다.
--   2. 작성자 정책은 아직 숨겨지지 않은 자신의 글만, 그리고 숨김 칸을 비운 채로만 고친다.
--      삭제는 담당 교사·학교 관리자 정책으로만 된다.
--   3. BEFORE UPDATE 트리거가 신원 칸 변경과, 작성자의 숨김·복구를 한 번 더 거절한다.
--      나중에 테이블 UPDATE 를 다시 넓혀도 이 트리거가 남는다.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 컬럼 권한 — 반·방·작성자·작성 시각은 앱 역할이 고치지 못한다
-- -----------------------------------------------------------------------------
revoke update on table public.messages from authenticated;

grant update (body, deleted_at, deleted_by)
  on table public.messages
  to authenticated;

-- -----------------------------------------------------------------------------
-- 2. RLS — 작성자는 본문만, 숨김은 담당 교사·관리자만
-- -----------------------------------------------------------------------------
drop policy if exists messages_update_own on public.messages;
create policy messages_update_own on public.messages
  for update to authenticated
  using (author_id = auth.uid() and deleted_at is null)
  with check (author_id = auth.uid() and deleted_at is null);

comment on policy messages_update_own on public.messages is
  '작성자는 숨겨지지 않은 자기 글의 본문만 고친다. 반·작성자 변경과 숨김·복구는 불가.';

drop policy if exists messages_update_teacher on public.messages;
create policy messages_update_teacher on public.messages
  for update to authenticated
  using (class_id is not null and public.can_write_class(class_id))
  with check (class_id is not null and public.can_write_class(class_id));

comment on policy messages_update_teacher on public.messages is
  '담당 반 교사·학교 관리자만 그 반 메시지를 숨긴다. 다른 반으로 옮기지 못한다.';

-- -----------------------------------------------------------------------------
-- 3. 트리거 — 권한을 다시 넓혀도 신원 칸은 고정
-- -----------------------------------------------------------------------------
create or replace function public.guard_message_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.id is distinct from old.id
     or new.class_id is distinct from old.class_id
     or new.author_id is distinct from old.author_id
     or new.room_id is distinct from old.room_id
     or new.created_at is distinct from old.created_at
  then
    raise exception '메시지의 반·방·작성자는 바꿀 수 없습니다.'
      using errcode = '42501';
  end if;

  if (old.class_id is not null and public.can_write_class(old.class_id))
     or (old.room_id is not null and public.can_manage_room(old.room_id))
  then
    return new;
  end if;

  if new.deleted_at is distinct from old.deleted_at
     or new.deleted_by is distinct from old.deleted_by
  then
    raise exception '메시지 숨김은 담당 선생님만 할 수 있습니다.'
      using errcode = '42501';
  end if;

  if old.deleted_at is not null then
    raise exception '숨긴 메시지는 작성자가 되돌릴 수 없습니다.'
      using errcode = '42501';
  end if;

  if old.author_id is distinct from auth.uid() then
    raise exception '다른 사람의 메시지는 수정할 수 없습니다.'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

comment on function public.guard_message_update() is
  '반 톡 UPDATE 에서 class_id·author_id·room_id 변경과 작성자의 숨김·복구를 거절한다.';

revoke all on function public.guard_message_update() from public;
grant execute on function public.guard_message_update() to authenticated;
grant execute on function public.can_write_class(uuid) to authenticated;
grant execute on function public.can_manage_room(uuid) to authenticated;

drop trigger if exists guard_message_update on public.messages;
create trigger guard_message_update
  before update on public.messages
  for each row execute function public.guard_message_update();
