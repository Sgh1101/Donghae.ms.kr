-- =============================================================================
-- 0016 — 학교 첨부 저장소 (공지·가정통신문 PDF/HWP)
-- =============================================================================
-- 0013·0014·0015와 독립이다. storage 스키마가 있는 Supabase에서 적용한다.
-- 실DB에는 적용하지 않는다.
--
-- 버킷 school-attachments 는 비공개, 20MB, PDF·HWP·HWPX MIME만.
-- 경로: {school_id}/notices|newsletters/{글 id}/{파일 이름}
--
-- 읽기: 승인된 사용자이고 첫 폴더가 내 학교.
-- 쓰기: 교장·교감·담임·교과이고 첫 폴더가 내 학교.
-- 학년은 저장소가 다시 검사하지 않는다. 다른 학년은 공지 행(0014)이 경로를
-- 숨기면 주소를 모른다. 같은 학교의 승인된 사용자가 경로를 이미 알면
-- v1에서는 받을 수 있다. 공지 SELECT가 새지 않는 한 추가 유출은 아니다.
--
-- storage.objects 는 Supabase가 authenticated 에 이미 GRANT 한다.
-- 업로드가 42501이면 테이블 GRANT가 아니라 이 정책(폴더·직급) 문제다.
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'school-attachments',
  'school-attachments',
  false,
  20971520,
  array[
    'application/pdf',
    'application/x-hwp',
    'application/haansofthwp',
    'application/vnd.hancom.hwp',
    'application/vnd.hancom.hwpx',
    'application/hwp+zip'
  ]::text[]
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists school_attachments_select on storage.objects;
create policy school_attachments_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'school-attachments'
    and public.is_approved()
    and (storage.foldername(name))[1] = public.my_school_id()::text
  );

drop policy if exists school_attachments_insert on storage.objects;
create policy school_attachments_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'school-attachments'
    and (public.is_school_admin() or public.is_teacher())
    and (storage.foldername(name))[1] = public.my_school_id()::text
    and (storage.foldername(name))[2] in ('notices', 'newsletters')
  );

drop policy if exists school_attachments_update on storage.objects;
create policy school_attachments_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'school-attachments'
    and (public.is_school_admin() or public.is_teacher())
    and (storage.foldername(name))[1] = public.my_school_id()::text
  )
  with check (
    bucket_id = 'school-attachments'
    and (public.is_school_admin() or public.is_teacher())
    and (storage.foldername(name))[1] = public.my_school_id()::text
    and (storage.foldername(name))[2] in ('notices', 'newsletters')
  );

drop policy if exists school_attachments_delete on storage.objects;
create policy school_attachments_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'school-attachments'
    and (public.is_school_admin() or public.is_teacher())
    and (storage.foldername(name))[1] = public.my_school_id()::text
  );

comment on policy school_attachments_select on storage.objects is
  '승인된 사용자는 자기 학교 첨부만 받는다. 학년 구분은 공지 행의 경로 공개에 맡긴다.';
