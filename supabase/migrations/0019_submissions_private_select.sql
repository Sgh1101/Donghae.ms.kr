-- =============================================================================
-- 동해온 (Donghae On) — 0019 같은 반 학생 제출물 교차 열람 차단
-- =============================================================================
-- 0001의 `submissions_select`는 `student_id = auth.uid() or can_read_class(class_id)`였다.
-- `can_read_class`는 그 반의 승인된 구성원이면 참이라, **같은 반 학생이 서로의
-- 제출물(상태·메모·제출 시각)을 모두 읽을 수 있었다.** 표 주석과 앱 주석은
-- “학생은 자기 것만”이라고 적고 있어 정책과 설명이 어긋나 있었다.
--
-- 실DB 확인(2026-12-07, 테스트 계정):
--   학생A 토큰으로 GET /rest/v1/submissions?select=id,student_id,status
--   → 학생A 행과 학생B 행이 함께 반환됨
--
-- 고침
--   · 학생: 자기 행만 (student_id = auth.uid())
--   · 담당 교사·교장·교감: 그 반 전체 (can_write_class)
--   · 그 밖(다른 반 학생·학부모·미승인): 0행
--   수정 권한은 그대로다. 학생은 자기 행의 status·note·submitted_at만(0015),
--   교사는 `submissions_teacher_write`(FOR ALL)로 담당 반을 관리한다.
--
-- 학부모 화면은 제출물 표를 쓰지 않는다(가정통신문 동의·제출만). 자녀 제출물을
-- 보여 주려면 자녀 연결을 기준으로 여는 별도 정책이 필요하고, 그건 제품 결정 뒤에 한다.
-- =============================================================================

drop policy if exists submissions_select on public.submissions;
create policy submissions_select on public.submissions
  for select to authenticated
  using (
    student_id = auth.uid()
    or public.can_write_class(class_id)
  );

comment on policy submissions_select on public.submissions is
  '학생은 자기 제출물만, 담당 교사·교장·교감은 그 반 전체. 같은 반 학생끼리는 서로 보이지 않는다.';
