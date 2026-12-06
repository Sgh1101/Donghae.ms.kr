-- =============================================================================
-- 0010 — 가정통신문 열람 범위 보완: 교사는 학년과 무관하게 읽는다
-- =============================================================================
-- 왜 필요한가
--   0001의 `newsletters_select`는 `target_grade = (select grade from profiles where id = auth.uid())`로
--   학년을 비교한다. 그런데 교사 프로필의 `grade`는 null이라(교사는 학년이 없다) **담임·교과는
--   학년이 지정된 가정통신문을 읽지 못하고**, `target_grade`가 null인 학교 전체 통신문만 보인다.
--   0006에서 `target_grades`(배열)를 추가했지만 이 정책은 그대로여서, 담임이 자기 반 학생의
--   동의·제출 현황(`newsletter_submissions`)을 모아도 정작 통신문 제목·기한을 읽을 수 없었다.
--
-- 이 마이그레이션이 하는 일
--   · 교사(`homeroom_teacher`·`subject_teacher`, 승인됨)에게 학교의 모든 가정통신문 읽기를 허용한다.
--     교사는 학급 운영을 위해 가정통신문 전체를 봐야 한다(작성은 여전히 교장·교감만).
--   · 기존 `newsletters_select` 정책은 **그대로 둔다**(정책은 OR로 합쳐진다). 새 정책은 추가만 한다.
--   · 학생·학부모의 열람 범위는 바꾸지 않는다.
--
-- 적용하지 않아도 앱은 동작한다.
--   · 교사 화면의 '가정통신문 회신 현황' 카드는 학교 전체 대상 통신문만 집계된다.
--   · 학생 화면은 `target_grades`를 앱에서 한 번 더 걸러 보여 주므로 화면에는 차이가 없다.
--
-- ⚠️ 학부모(`parent`)는 프로필 `grade`가 null이라 학년 대상 통신문이 아직 보이지 않는다.
--    자녀 반 학년(`memberships.class_id → classes.grade`)으로 비교하는 정책은 다음 라운드에서 다룬다.
-- =============================================================================

drop policy if exists newsletters_select_teacher on public.newsletters;

create policy newsletters_select_teacher on public.newsletters
  for select to authenticated
  using (public.is_teacher());

comment on policy newsletters_select_teacher on public.newsletters is
  '승인된 교사는 학교 가정통신문을 학년과 무관하게 읽는다 (0001 newsletters_select와 OR). 작성은 교장·교감만.';
