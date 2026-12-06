-- =============================================================================
-- 동해온 (Donghae On) — 0021 학생 ↔ 학부모 프로필 열람·1:1 개인톡 차단
-- =============================================================================
-- 은찬 님 확정(2026-12-07 03:06 KST): 학생과 학부모 사이의 프로필 열람과
-- 1:1 개인톡(신규 생성·전송·조회)을 DB RLS로 막는다. **자기 부모·자기 자녀도 포함**이다.
--
-- 왜 열려 있었나
--   0014의 `shares_approved_class(target)`은 역할을 보지 않고 "승인된 같은 반"만 봤다.
--   학부모는 자녀 반에 `memberships(role=parent, status=approved)` 행을 갖는다
--   (0007 `register_parent` + 0015 `approve_parent_link`). 그래서
--     · 학생이 같은 반 친구의 **학부모** 프로필을 읽고(`profiles_select_classmate`)
--     · `can_direct_message`가 참이 되어 **1:1 개인톡을 보낼 수 있었다**
--       (`direct_messages_insert_participant`)
--   앱 화면은 담임·이미 대화한 상대만 노출해 화면에서는 드러나지 않았다.
--   실DB에서 열려 있던 것은 2026-12-07 E2E 뒤 `PROGRESS.md` 위험 표에 `열림`으로 남겼다.
--
-- 유지되는 것 (바꾸지 않는다)
--   · 학생 ↔ 담임·교과(그 반), 학생 ↔ 학생(같은 반), 교사 ↔ 교사·관리자
--   · 학부모 ↔ 자녀의 담임·교과·관리자 (기존 정책 그대로)
--   · 학부모 ↔ 학부모, 관리자 ↔ 전체 프로필
--
-- 막는 것
--   · 학생 ↔ 학부모(자기 부모·타인 부모 모두) `profiles` SELECT → 0행
--   · 학생 ↔ 학부모 `direct_messages` INSERT(전송·방 생성) → 42501
--   · 학생 ↔ 학부모 사이에 이미 쌓인 개인톡 SELECT → 0행
--   · UPDATE(읽음 표시)는 정책상 받은 사람만 가능하고, SELECT가 0행이면 앱이 그 행을
--     볼 수 없다. 본문·보낸 사람 변경은 0014 트리거가 이미 거절한다.
--
-- 하지 않는 것
--   · 학부모 ↔ 자녀의 성적·제출물 등 다른 표 권한은 건드리지 않는다.
--   · 단톡방(`chat_rooms`)·반 톡(`messages`)은 1:1이 아니므로 그대로 둔다(0020 참고).
--   · service_role(서버 함수·운영 스크립트)은 RLS를 타지 않으므로 계속 전체를 본다.
--     이 파일은 `authenticated`(앱 로그인 사용자) 기준이다.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 판정 함수 — 나와 대상이 '학생 ↔ 학부모'인가
--    상태(pending/approved)는 보지 않는다. 막는 쪽은 넓게 잡는다.
-- -----------------------------------------------------------------------------
create or replace function public.is_student_parent_pair(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles me
    join public.profiles them on them.id = target
    where me.id = auth.uid()
      and me.role in ('student', 'parent')
      and them.role in ('student', 'parent')
      and me.role <> them.role
  );
$$;

comment on function public.is_student_parent_pair(uuid) is
  '나와 대상이 학생↔학부모(자기 부모·자녀 포함)면 참. 프로필 열람·1:1 개인톡 차단에 쓴다.';

revoke all on function public.is_student_parent_pair(uuid) from public, anon, authenticated;
grant execute on function public.is_student_parent_pair(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. 같은 반 판정 — 역할이 다른 학생·학부모는 같은 반이어도 '같은 반'이 아니다
--    0014의 본문 그대로에 마지막 줄 하나만 더한다. 이 함수를 쓰는 정책
--    (`profiles_select_classmate`)이 같은 규칙을 함께 물려받는다.
-- -----------------------------------------------------------------------------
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
     )
     and not public.is_student_parent_pair(target);
$$;

comment on function public.shares_approved_class(uuid) is
  '승인된 같은 반이거나 그 반의 담임. 대기 소속·다른 학교·학생↔학부모는 제외(0021).';

create or replace function public.can_direct_message(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.shares_approved_class(target)
     and not public.is_student_parent_pair(target);
$$;

comment on function public.can_direct_message(uuid) is
  '1:1은 같은 반·담임에게만. 학생↔학부모(자기 부모 포함)는 보내지 않는다(0021).';

-- -----------------------------------------------------------------------------
-- 3. 프로필 열람 — 0014 정책을 같은 모양으로 다시 만들고 차단을 명시한다
--    (함수만 고쳐도 되지만, 정책 본문에 규칙이 보이게 둔다.)
-- -----------------------------------------------------------------------------
drop policy if exists profiles_select_classmate on public.profiles;
create policy profiles_select_classmate on public.profiles
  for select to authenticated
  using (
    public.shares_approved_class(id)
    and not public.is_student_parent_pair(id)
  );

comment on policy profiles_select_classmate on public.profiles is
  '승인된 같은 반·그 반 담임의 이름. 대기 친구·다른 학교·학생↔학부모는 보이지 않는다(0021).';

-- -----------------------------------------------------------------------------
-- 4. 1:1 개인톡 — 보내기(INSERT)와 읽기(SELECT) 양쪽에서 막는다
-- -----------------------------------------------------------------------------
drop policy if exists direct_messages_insert_participant on public.direct_messages;
create policy direct_messages_insert_participant on public.direct_messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and school_id = public.my_school_id()
    and public.can_direct_message(recipient_id)
    and not public.is_student_parent_pair(recipient_id)
  );

comment on policy direct_messages_insert_participant on public.direct_messages is
  '1:1은 같은 반·담임에게만. 학생↔학부모(자기 부모 포함)는 42501(0021).';

-- 이미 쌓인 개인톡도 학생↔학부모 사이면 보이지 않는다.
-- 상대 id = 내가 보낸 글이면 받는 사람, 받은 글이면 보낸 사람.
drop policy if exists direct_messages_select_participant on public.direct_messages;
create policy direct_messages_select_participant on public.direct_messages
  for select to authenticated
  using (
    (sender_id = auth.uid() or recipient_id = auth.uid())
    and not public.is_student_parent_pair(
      case when sender_id = auth.uid() then recipient_id else sender_id end
    )
  );

comment on policy direct_messages_select_participant on public.direct_messages is
  '당사자만 읽는다. 학생↔학부모 사이의 개인톡은 당사자여도 0행(0021).';

-- UPDATE(읽음 표시)는 0014의 `direct_messages_update_recipient`(받은 사람만)와
-- `guard_direct_message_update` 트리거가 그대로 맡는다. 정책을 새로 만들지 않는다.
