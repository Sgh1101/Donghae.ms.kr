-- =============================================================================
-- 0008 — 만 14세 미만 보호자 동의 · 계정 탈퇴 요청
-- =============================================================================
-- Play 스토어 출시(데이터 안전)에 필요한 기록을 서버에 남긴다.
--   · guardian_consents        : 만 14세 미만 학생의 보호자 동의 확인
--   · account_deletion_requests: 계정 탈퇴 요청·처리 상태
--
-- 적용 전에도 앱은 동작한다. `/privacy` 화면은 동의 여부·탈퇴 요청을 기기에 저장하고,
-- 서버가 연결되면 이 테이블/RPC로 접수한다. 실제 계정 삭제(Auth user 삭제)는
-- service_role이 필요한 별도 운영 작업(관리자 스크립트)으로 남긴다 — 앱에서 바로
-- 되돌릴 수 없는 삭제를 실행하지 않는다.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. 만 14세 미만 보호자 동의
-- -----------------------------------------------------------------------------
create table if not exists public.guardian_consents (
  id                 uuid primary key default gen_random_uuid(),
  student_profile_id uuid not null references public.profiles(id) on delete cascade,
  guardian_name      text,
  relationship       text not null default '보호자' check (char_length(relationship) between 1 and 20),
  /** 앱 가입 화면 체크 / 종이 동의서 / 담임 확인 */
  method             text not null default 'app_check'
                     check (method in ('app_check', 'paper_form', 'teacher_confirm')),
  consented_at       timestamptz not null default now(),
  recorded_by        uuid references public.profiles(id) on delete set null,
  note               text,
  unique (student_profile_id, method)
);
comment on table public.guardian_consents is
  '만 14세 미만 학생의 보호자(법정대리인) 동의 기록. 담임·관리자가 확인해 남긴다.';

alter table public.guardian_consents enable row level security;

drop policy if exists guardian_consents_select on public.guardian_consents;
create policy guardian_consents_select on public.guardian_consents
  for select to authenticated
  using (
    student_profile_id = auth.uid()
    or public.is_school_admin()
    or exists (
      select 1
      from public.memberships m
      join public.profiles s on s.id = public.guardian_consents.student_profile_id
      where m.profile_id = auth.uid()
        and m.status = 'approved'
        and m.role = 'homeroom_teacher'
        and m.class_id = s.requested_class_id
    )
  );

drop policy if exists guardian_consents_write on public.guardian_consents;
create policy guardian_consents_write on public.guardian_consents
  for insert to authenticated
  with check (
    student_profile_id = auth.uid()
    or public.is_school_admin()
    or public.is_teacher()
  );

-- 가입 화면에서 보호자 동의를 체크한 학생이 직접 기록한다 (본인 것만).
create or replace function public.record_guardian_consent(
  p_relationship text default '보호자',
  p_note text default null
)
returns public.guardian_consents
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.guardian_consents;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;

  insert into public.guardian_consents (
    student_profile_id, relationship, method, recorded_by, note
  )
  values (auth.uid(), coalesce(nullif(trim(p_relationship), ''), '보호자'), 'app_check', auth.uid(), p_note)
  on conflict (student_profile_id, method) do update
    set consented_at = now(),
        relationship = excluded.relationship,
        note = coalesce(excluded.note, public.guardian_consents.note)
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.record_guardian_consent(text, text) is
  '만 14세 미만 학생이 가입 화면에서 보호자 동의를 확인했을 때 본인 기록을 남긴다.';

-- -----------------------------------------------------------------------------
-- 2. 계정 탈퇴 요청
-- -----------------------------------------------------------------------------
create table if not exists public.account_deletion_requests (
  id            uuid primary key default gen_random_uuid(),
  profile_id    uuid not null references public.profiles(id) on delete cascade,
  email         text,
  reason        text check (reason is null or char_length(reason) <= 500),
  status        text not null default 'requested'
                check (status in ('requested', 'processing', 'done', 'canceled')),
  requested_at  timestamptz not null default now(),
  processed_at  timestamptz,
  processed_by  uuid references public.profiles(id) on delete set null
);
comment on table public.account_deletion_requests is
  '계정 탈퇴 요청. 앱은 접수만 하고, 실제 삭제는 학교 관리자(service_role)가 처리한다.';

create index if not exists account_deletion_status_idx
  on public.account_deletion_requests (status, requested_at desc);

alter table public.account_deletion_requests enable row level security;

drop policy if exists account_deletion_select on public.account_deletion_requests;
create policy account_deletion_select on public.account_deletion_requests
  for select to authenticated
  using (profile_id = auth.uid() or public.is_school_admin());

drop policy if exists account_deletion_update_admin on public.account_deletion_requests;
create policy account_deletion_update_admin on public.account_deletion_requests
  for update to authenticated
  using (public.is_school_admin())
  with check (public.is_school_admin());

create or replace function public.request_account_deletion(p_reason text default null)
returns public.account_deletion_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_row public.account_deletion_requests;
  v_email text;
begin
  if auth.uid() is null then
    raise exception '로그인이 필요합니다.' using errcode = '42501';
  end if;

  select nullif(auth.jwt() ->> 'email', '') into v_email;

  -- 같은 사람이 여러 번 눌러도 열린 요청은 하나만 둔다.
  select * into v_row
  from public.account_deletion_requests
  where profile_id = auth.uid()
    and status in ('requested', 'processing')
  order by requested_at desc
  limit 1;

  if found then
    return v_row;
  end if;

  insert into public.account_deletion_requests (profile_id, email, reason)
  values (auth.uid(), v_email, nullif(trim(p_reason), ''))
  returning * into v_row;

  return v_row;
end;
$$;

comment on function public.request_account_deletion(text) is
  '계정 탈퇴 요청을 접수한다. 앱은 접수만, 실제 삭제는 관리자(service_role)가 처리한다.';

-- 학생·학부모 본인은 열린 요청을 스스로 취소할 수 있다.
drop policy if exists account_deletion_update_own on public.account_deletion_requests;
create policy account_deletion_update_own on public.account_deletion_requests
  for update to authenticated
  using (profile_id = auth.uid())
  with check (profile_id = auth.uid() and status in ('requested', 'canceled'));
