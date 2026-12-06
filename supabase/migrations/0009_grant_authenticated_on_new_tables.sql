-- =============================================================================
-- 0009 — 0006·0007·0008에서 새로 만든 테이블에 로그인 사용자(auth) 권한 부여
-- =============================================================================
-- 왜 필요한가
--   0001은 권한(GRANT)을 **표 이름을 하나씩 적어서** 주었다(§7).
--   그 뒤 0006~0008이 만든 테이블에는 GRANT가 없어서, RLS 정책은 있는데
--   `authenticated` 역할이 테이블 자체에 접근하지 못한다 → PostgREST가
--   `42501 permission denied for table ...`로 거절한다(RLS까지 가지도 못함).
--   실측(2026-12-06, cvkugxeetvllepddvlqi):
--     has_table_privilege('authenticated','public.newsletter_submissions','select') = false
--     앱에서 로그인한 학생의 가정통신문 동의/제출 저장이 42501로 실패
--   → 0001 §7과 같은 방식으로 8개 테이블에 select·insert·update·delete를 준다.
--
-- 안전한 이유
--   · 행 단위 접근은 0006~0008이 만든 RLS 정책이 그대로 막는다(정책 없으면 거절).
--     예) direct_messages는 보낸 사람·받는 사람만, guardian_consents는 본인·관리자·담임만.
--   · anon에게는 아무 권한도 주지 않는다(0001과 동일).
--   · RPC(register_parent·ensure_class_chat_room·record_guardian_consent·
--     request_account_deletion)는 security definer라 이 GRANT와 무관하게 동작한다.
-- =============================================================================

-- 1. anon은 계속 아무것도 못 본다 (0001 §7과 같은 선)
revoke all on
  public.newsletter_submissions,
  public.parent_links,
  public.teacher_office_hours,
  public.chat_rooms,
  public.chat_room_members,
  public.direct_messages,
  public.guardian_consents,
  public.account_deletion_requests
from anon;

-- 2. 로그인 사용자에게는 RLS가 허용하는 범위에서 읽고 쓰게 한다
grant select, insert, update, delete on
  public.newsletter_submissions,
  public.parent_links,
  public.teacher_office_hours,
  public.chat_rooms,
  public.chat_room_members,
  public.direct_messages,
  public.guardian_consents,
  public.account_deletion_requests
to authenticated;

-- 3. service_role(서버 관리 작업)은 항상 전체 권한
grant all on
  public.newsletter_submissions,
  public.parent_links,
  public.teacher_office_hours,
  public.chat_rooms,
  public.chat_room_members,
  public.direct_messages,
  public.guardian_consents,
  public.account_deletion_requests
to service_role;
