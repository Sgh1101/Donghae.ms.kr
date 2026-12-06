-- 동해온 — 0012 반 목록·소속 신청 범위
-- (PR #37에서 처음 쓴 번호는 0011이었으나, `0010_newsletter_teacher_select.sql` 머지 뒤
--  번호를 하나씩 밀어 0012로 옮겼다. 적용 순서는 0010 · 0011 다음이다.)
--
-- 2026-12-06 실DB 적용 중 `school_id` 모호성(42702)으로 실패해 `memberships.school_id`로
-- 컬럼을 명시했다. (profiles·classes에도 school_id가 있어 별칭 없이는 어느 표인지 알 수 없음)
--
-- classes_select의 세 번째 조건(profiles 행이 있으면 모든 반)은
-- 승인 전 계정과 다른 학교 계정도 반 UUID를 읽게 했다.
-- 가입은 register_student / register_teacher (security definer)가 반을 찾으므로
-- 그 넓은 읽기가 필요 없다.
--
-- memberships_insert_self는 학생 본인이면 아무 반이나 pending 소속을 넣게 했다.
-- 같은 학교이면서, 가입 때 고른 반(requested_class_id) 또는
-- 프로필의 학년·반과 같은 반만 신청할 수 있게 좁힌다.
-- security definer 가입 RPC는 이 정책을 타지 않는다.

drop policy if exists classes_select on public.classes;
create policy classes_select on public.classes
  for select to authenticated
  using (
    (public.is_school_admin() and school_id = public.my_school_id())
    or exists (
      select 1
      from public.memberships m
      where m.profile_id = auth.uid()
        and m.status = 'approved'
        and m.class_id = classes.id
    )
  );

comment on policy classes_select on public.classes is
  '학교 관리자는 전체, 그 외에는 승인된 소속의 반만 읽는다. 승인 전 계정은 반 목록을 보지 않는다.';

drop policy if exists memberships_insert_self on public.memberships;
create policy memberships_insert_self on public.memberships
  for insert to authenticated
  with check (
    profile_id = auth.uid()
    and role = 'student'
    and status = 'pending'
    and exists (
      select 1
      from public.profiles p
      join public.classes c on c.id = class_id
      where p.id = auth.uid()
        and p.role = 'student'
        and p.school_id is not null
        and c.school_id = p.school_id
        and memberships.school_id = p.school_id
        and (
          (p.requested_class_id is not null and c.id = p.requested_class_id)
          or (
            p.requested_class_id is null
            and p.grade is not null
            and p.class_no is not null
            and c.grade = p.grade
            and c.class_no = p.class_no
          )
        )
    )
  );

comment on policy memberships_insert_self on public.memberships is
  '학생 본인의 pending 소속만. 같은 학교이고, 신청한 반 또는 프로필 학년·반과 같은 반만.';
