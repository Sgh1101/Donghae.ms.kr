-- =============================================================================
-- 동해온 (Donghae On) — 0018 service_role 권한 (neis-sync 함수)
-- =============================================================================
-- 0017의 `neis-sync` Edge Function은 `SUPABASE_SERVICE_ROLE_KEY`로 REST에 쓴다.
-- 그런데 이 프로젝트의 마이그레이션은 `postgres` 역할로 실행돼 왔고,
-- `postgres`의 public 기본 권한(pg_default_acl)은 anon·authenticated·service_role에
-- Dxtm(TRUNCATE·REFERENCES·TRIGGER·MAINTAIN)만 준다. SELECT/INSERT/UPDATE/DELETE는
-- 각 마이그레이션이 `authenticated`에 직접 준 것뿐이라 **service_role에는 DML이 없다.**
--
-- 그래서 0017을 적용한 실DB에서 service_role로 조회하면 이렇게 거절된다.
--   set role service_role; select count(*) from public.neis_meals;
--   → 42501: permission denied for table neis_meals
--
-- 함수가 실제로 읽고 쓰는 표만 연다. 앱(anon·authenticated) 권한과 RLS는 그대로다.
--   · schools, classes            — select (학교 코드·반 목록 읽기)
--   · school_events               — select, insert, delete (source=neis 구간만 갈아끼움)
--   · neis_meals                  — select, insert, delete
--   · neis_timetable_slots        — select, insert, delete
--   · neis_sync_state             — select, insert, update (on_conflict=school_id upsert)
--
-- 다른 표(공지·프로필 등)는 service_role DML을 열지 않는다. 서버 코드가 새 표를
-- service_role로 만져야 한다면 그때 필요한 표만 여는 마이그레이션을 더한다.
-- RLS는 service_role이 우회하므로 정책은 손대지 않는다.
-- =============================================================================

grant select on table public.schools to service_role;
grant select on table public.classes to service_role;

grant select, insert, delete on table public.school_events to service_role;
grant select, insert, delete on table public.neis_meals to service_role;
grant select, insert, delete on table public.neis_timetable_slots to service_role;
grant select, insert, update on table public.neis_sync_state to service_role;
