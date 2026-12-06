-- =============================================================================
-- 동해온 (Donghae On) — 학교·반 seed (선택이지만 가입에 필요)
-- =============================================================================
-- 0001·0002·0003을 적용한 뒤 한 번 실행하세요.
-- 가입 RPC(`register_student`)가 학교와 학년·반을 찾을 수 있어야 학생이 가입할 수 있다.
--
-- · 학교명은 실제(동해중학교 · 부산광역시 동래구)이고, NEIS 코드는 비워 둔다.
--   (NEIS schoolInfo로 확인한 officeCode·schoolCode를 넣으면 시간표 API와 연결된다)
-- · 학급은 2026학년도 2학기 1~3학년 1~10반 자리만 만든다. 실제 학급 편성은 담임이 확인해 고친다.
-- · 학생 개인정보는 넣지 않는다.
-- =============================================================================

do $$
declare
  v_school_id uuid;
  g int;
  c int;
begin
  select id into v_school_id from public.schools where name = '동해중학교' limit 1;

  if v_school_id is null then
    insert into public.schools (name, region, office_code, school_code)
    values ('동해중학교', '부산광역시 동래구', 'C10', null)
    returning id into v_school_id;
  end if;

  for g in 1..3 loop
    for c in 1..10 loop
      insert into public.classes (school_id, academic_year, semester, grade, class_no, label)
      values (v_school_id, 2026, 2, g, c, g || '학년 ' || c || '반')
      on conflict (school_id, academic_year, semester, grade, class_no) do nothing;
    end loop;
  end loop;
end $$;
