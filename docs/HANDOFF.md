# 🤝 인수인계 문서 — 동해온 (Donghae On)

> 대상: 이 저장소를 이어받는 개발자·에이전트
> 기준 커밋: `feat/forms-rooms-dm-db` 라운드 (2026-12-06 22시대)
> 공개 저장소: <https://github.com/Sgh1101/Donghae.ms.kr>
> ⚠️ 이 문서와 저장소에는 **실제 학생·교사의 이름, 학년·반, 연락처, 이메일을 넣지 않습니다.** 학교명만 실제(`동해중학교 · 부산광역시 동래구`)이고, 학급·인물·공지·급식은 전부 예시(`2학년 1반`)입니다.

---

## 1. 무엇을 만드는 앱인가

학교와 학급 정보를 한 앱에 모으는 **Expo(React Native + Web)** 프로젝트입니다. 하나의 코드베이스에서 세 가지 화면을 서빙하고, 백엔드는 **Supabase 하나**를 공유합니다.

| 화면 | 경로 | 기준 폭 | 쓰는 사람 | 로그인·권한 |
| --- | --- | --- | --- | --- |
| 학생용 앱 | `/` | 390pt | 학생 | 학번(학년·반·번호)+이름+비밀번호 → 담임·관리자 승인 |
| 선생님 모바일 | `/teacher` | 390~430pt | 교사 | 교사 계정(교장·교감 승인) · 직급·담당 반 |
| 선생님 PC 대시보드 | `/admin` | 1280pt+ (좁으면 1단) | 교사 | 같음 |
| 교무실 TV 보드 | `/board/teachers` | 1440×900 | 교무실 | 시간표 관리자 |
| 현관 TV 보드 | `/board/classes` | 1440×900 | 현관 | 시간표 관리자 |
| 개인정보처리방침 | `/privacy` | — | 공개 | 없음(공개 페이지) |

- 배포: Vercel (Expo Web 정적 빌드 + `vercel.json` SPA rewrite)
- 실행: `npm install` → `npx expo start` / 웹 빌드 `npx expo export --platform web --output-dir dist`
- 환경 변수: `EXPO_PUBLIC_SUPABASE_URL` · `EXPO_PUBLIC_SUPABASE_ANON_KEY` (앱 번들에 들어가는 anon 키만. **service_role 금지**), 선택 `EXPO_PUBLIC_SCHOOL_CODE`·`EXPO_PUBLIC_SCHOOL_NAME`·`EXPO_PUBLIC_SCHOOL_ID`, NEIS 키 3종.

---

## 2. 임시 패키지 ID → 학교 정식 세팅 시 변경 지침

지금은 개인 계정 소유의 **임시 패키지 ID `com.sgh1101.classboard`** 를 씁니다. 학교(교육청) 정식 계정으로 옮길 때 아래를 **한 번에** 바꿉니다.

| 파일 | 키 | 현재 값 | 바꿀 값(예) |
| --- | --- | --- | --- |
| `app.json` | `expo.android.package` | `com.sgh1101.classboard` | `kr.busanedu.donghae.on` (학교·교육청이 정한 ID) |
| `app.json` | `expo.ios.bundleIdentifier` | `com.sgh1101.classboard` | 같은 규칙의 iOS 번들 ID |
| `app.json` | `expo.slug` | `classboard` | 프로젝트 slug(바꾸면 EAS 프로젝트도 새로 연결) |
| `app.json` | `expo.scheme` | `classboard` | 딥링크 스킴(같이 바꾸면 `vercel.json`·안내 문구 확인) |
| `eas.json` / EAS | `extra.eas.projectId` | 없음 | `eas build:configure` 후 새 프로젝트 ID |
| Google Play Console | 앱 항목 | 임시 ID로 등록된 앱 | **패키지 ID는 출시 후 변경 불가** — 클로즈드 테스트 전에 확정 |

체크리스트
1. `app.json`의 `android.package`·`ios.bundleIdentifier`를 먼저 확정하고, **첫 `.aab`를 올리기 전에** Play Console 앱을 그 ID로 만든다.
2. `npx expo prebuild --clean`으로 네이티브 폴더를 다시 만든 뒤 빌드한다(패키지 ID는 네이티브 프로젝트에도 박힌다).
3. Supabase Auth의 **Site URL**·Redirect URL을 새 도메인으로 바꾼다.
4. 기존 임시 ID로 배포된 테스트 앱은 삭제하지 말고 내부 테스트용으로 남긴다(스토어 공개는 새 ID만).

---

## 3. DB 구조 — 마이그레이션 `0001`~`0021`

적용 순서대로 실행합니다(`supabase/migrations/`). 실DB(`cvkugxeetvllepddvlqi`)에는 **`0001`~`0021` + `seed_donghae.sql`이 적용되어 있습니다**(2026-12-07 치즈 적용·검증). `0013`~`0017`은 2026-12-07 Management API로 순서대로 실행했고, 적용 중 발견한 `0018`(service_role GRANT)·`0019`(제출물 교차 열람)·`0020`(학부모 반 톡), 회장 확정으로 넣은 `0021`(학생↔학부모 1:1)도 같은 날 적용했습니다. 다른 서버에 옛 `0013`을 적용한 적이 있으면 `guard_notice_question_update`를 다시 만들어야 합니다. 남은 사람 할 일은 [`docs/LAUNCH.md`](./LAUNCH.md)에 있습니다.

| 파일 | 내용 | 핵심 |
| --- | --- | --- |
| `0001_initial_schema.sql` | 기본 스키마·RLS | `schools`·`classes`·`profiles`·`memberships`·`notices`·`newsletters`·`assessments`·`exam_scopes`·`timetable_overrides`·`principal_messages`·`school_events`·`submissions`·`messages`·`message_reports`·`user_blocks`, `app_role`(교장·교감·담임·교과·학생)·`approval_status`, `can_read_class`/`can_write_class`/`is_homeroom_of`/`teaches_class` 헬퍼, 전 테이블 RLS, Realtime publication |
| `0002_timetable_manager_role.sql` | 시간표 관리자 위임 | `profiles.can_manage_timetable`, `set_timetable_manager()`(교장·교감 전용), `manages_timetable_of()` |
| `0003_auth_bootstrap_and_approvals.sql` | 가입·승인 RPC | `register_student`·`register_teacher`·`approve_student_membership`, 같은 반 친구 프로필 읽기(`profiles_select_classmate`), `guard_profile_privileges` 트리거 |
| `0004_newsletter_source_url.sql` | 가정통신문 원문 링크 | `newsletters.source_url` + 기존 jsonb 첨부 → 컬럼 이전 |
| `0005_notice_apply_fields.sql` | 공지 대상 학년·신청 | `notices.target_grades int[]`·`apply_deadline`·`apply_method` + 검사·인덱스 |
| `0006_newsletter_responses.sql` | 가정통신문 동의/제출 | `newsletters.target_grades`·`requires_response`·`response_kind`·`response_deadline`, `newsletter_submissions`(본인 쓰기 / 교장·교감·담임 읽기) |
| `0007_parent_rooms_direct_chat.sql` | 학부모·다중방·개인톡 | `parent` 역할, `parent_links`, `teacher_office_hours`, `chat_rooms`·`chat_room_members`·`messages.room_id`, `direct_messages`, `register_parent`, `ensure_class_chat_room` |
| `0008_guardian_consent_and_deletion.sql` | 개인정보 | `guardian_consents`·`account_deletion_requests`, `record_guardian_consent`·`request_account_deletion` RPC |
| `0009_grant_authenticated_on_new_tables.sql` | 권한 보수 | 0006~0008 신규 8개 테이블에 `authenticated` GRANT |
| `0010_newsletter_teacher_select.sql` | 가정통신문 열람 보완 | 승인된 교사는 학년과 무관하게 학교 가정통신문 읽기(추가 정책, 실DB 적용 완료) |
| `0011_message_identity_guard.sql` | 반 톡 메시지 신원 고정 (PR #37, 구 `0010`) | `messages` UPDATE 권한을 `body`·`deleted_at`·`deleted_by`로만 남김. 작성자는 숨겨지지 않은 자기 글 본문만 수정, 숨김은 담당 교사·관리자만. `guard_message_update()` BEFORE UPDATE 트리거가 `class_id`·`author_id`·`room_id`·`created_at` 변경을 거절 |
| `0012_class_list_scope.sql` | 반 목록·소속 신청 범위 (PR #37, 구 `0011`) | `classes_select`: 학교 관리자 전체, 그 외 승인된 소속 반만. `memberships_insert_self`: 자기 학교의 신청 반(`requested_class_id`)만 pending 허용. 실DB 적용 중 `school_id` 모호성(42702)을 `memberships.school_id`로 명시해 수정 |
| `0013_notice_questions.sql` | 공지 Q&A (이슈 #41, PR #43·#44·#46 머지 · 실DB 적용 2026-12-07) | `notice_questions`·`notice_question_reports`. 작성자는 본문·자기 숨김만, 담당 교사·관리자는 답변·숨김만(남의 본문 수정 불가). 반·작성자 변경과 답변 뒤 본문 수정은 컬럼 권한·RLS·`guard_notice_question_update`가 거절. `auth.uid()`가 없는 service_role·psql은 통과. 거절 문장에 `질문` 또는 `답변`이 있으면 화면이 일반 RLS 안내로 덮지 않는다(PR #46, 이 브랜치에서 `답변`만 있는 문장까지 포함). 교사 답변 화면은 `/teacher` **질문 답변** 탭·`/admin` **질문 답변** 메뉴(`TeacherQaPanel`) |
| `0014_chat_visibility_and_audience.sql` | 개인톡·단톡방·학년 열람 (실DB 적용 2026-12-07) | 개인톡 UPDATE는 `read_at`만, 단톡방은 `name`·`is_active`만. 학교 공지·가정통신문은 내 학년·자녀 학년. 반 글과 방 글은 둘 중 하나만. 방 숨김·신고. 1:1은 같은 반·담임만 |
| `0015_parent_approval_and_submission_guard.sql` | 학부모 승인·제출물 잠금 (실DB 적용 2026-12-07) | `approve_parent_link`와 프로필 트리거의 학부모 가지. 제출물 UPDATE는 `status`·`note`·`submitted_at`만 |
| `0016_school_attachments.sql` | 첨부 버킷 (실DB 적용 2026-12-07) | 비공개 `school-attachments`, 20MB, PDF·HWP·HWPX. 첫 폴더는 내 학교 |
| `0017_neis_sync.sql` | NEIS 동기화 표 (실DB 적용 2026-12-07) | `neis_meals`·`neis_timetable_slots`·`neis_sync_state`는 승인된 같은 학교만 읽기. 쓰기는 Edge Function만. 학사일정은 `school_events.source=neis`만 갈아끼우고 수동 일정은 남긴다 |
| `0018_service_role_neis_grants.sql` | neis-sync service_role 권한 (실DB 적용 2026-12-07) | `postgres` 기본 권한 때문에 비어 있던 service_role DML을 함수가 쓰는 표만 연다(schools·classes select, school_events·neis_* DML, neis_sync_state upsert) |
| `0019_submissions_private_select.sql` | 제출물 교차 열람 차단 (실DB 적용 2026-12-07) | `submissions_select`: 학생은 자기 행만, 담임·교과·교장·교감은 그 반 전체 |
| `0020_class_chat_members_only.sql` | 반 톡 구성원 제한 (실DB 적용 2026-12-07) | `is_class_chat_member`로 반 톡 읽기·쓰기를 학생·담임·교과·관리자만. 학부모 제외 |
| `0021_block_student_parent_dm.sql` | 학생↔학부모 1:1·프로필 차단 (실DB 적용 2026-12-07) | `is_student_parent_pair` 판정을 `shares_approved_class`·`can_direct_message`·`profiles_select_classmate`·`direct_messages` SELECT/INSERT에 넣었다. 자기 부모·자녀 포함. 학생↔담임·교과·관리자, 학부모↔자녀 담임은 그대로 |

**규칙**
- **새 테이블을 만드는 마이그레이션은 GRANT도 함께 넣는다.** 0001이 테이블 이름을 하나씩 적어 권한을 준 탓에, 0006~0008 테이블은 RLS 정책이 있어도 `42501 permission denied`가 났고 0009에서 고쳤다.
- 마이그레이션을 적용하지 않아도 앱은 동작한다. 없는 컬럼은 `select('*')`에서 빠지고, 없는 테이블 조회는 빈 목록/기기 저장으로 폴백한다. (아래 6절의 폴백 규칙)
- `anon`은 전 테이블 권한 없음. 승인(`approved`)된 사용자만 읽고 쓴다.
- 개인톡(`direct_messages`)은 **보낸 사람·받는 사람만** 읽는다. 교사·관리자도 남의 개인톡을 열람하지 않는다.

---

## 4. 화면·데이터 흐름

### 4-1. 학생 앱 5탭
`우리 학교` · `시간표` · `우리 반` · `반 톡` · `설정`. 서버 모드에서는 로그인한 학생의 반 데이터만 RLS로 내려온다.

### 4-2. 학부모 뷰 (`parent`)
- `parent` 역할은 자녀 학년·반으로 가입(`register_parent`)하고 담임·관리자가 승인한다.
- 학부모 탭은 **학교 공지 · 가정통신문(동의/제출) · 급식 · 시험 D-day · 설정** — 학급 단톡(반 톡)은 숨긴다.
- 설정 → **보기 화면**에서 학생/학부모 화면을 미리 전환해 볼 수 있다(기기 저장).

### 4-3. 다중 단톡방·1:1 개인톡 (0007, 이번 라운드에서 서버 연결)
| 방 | 저장 | 읽기/쓰기 |
| --- | --- | --- |
| 반 톡(`kind='class'`) | `messages.class_id` (기존 경로) | 그 반 학생·교사 |
| 교사·임원·동아리·직접 만든 방 | `chat_rooms` + `chat_room_members` + `messages.room_id` | 방 참여자(`is_room_member`) |
| 선생님 1:1 | `direct_messages` | 당사자 2명만 |

- 앱: `src/data/useRoomChat.ts` — `useChatRoomDirectory()`(내 방 목록), `useRoomChat(roomId)`(방 대화·전송·Realtime), `useDirectPeers()`(상대 목록), `useDirectChat(teacher)`(개인톡).
- 반 톡은 `useClassChat`이 계속 맡고, 나머지 방만 위 훅이 맡는다. 반 톡을 `chat_rooms`로 옮기면 대화가 두 곳에 갈라지므로 **당분간 분리 유지**가 의도된 설계다.
- 개인톡 상대는 ① 우리 반 담임(`classes.homeroom_teacher_id`) ② 이미 대화한 상대만 보인다. 학생은 같은 반 구성원의 프로필만 읽을 수 있어(0003), 다른 반 선생님 목록은 노출하지 않는다.
- 상담 시간: `teacher_office_hours`(기본 08:30~16:30, `auto_reply_enabled`). 앱 `useOfficeHours({serverSync})`는 선생님 본인 값을 서버에 저장하고 기기에도 캐시하며, `useTeacherOfficeHours(teacherId)`는 학생이 상대 선생님 값을 읽는다. 근무시간 외에는 확정 문장 **"지금은 선생님 근무시간 외예요. 다음 근무시간(08:30)에 확인 후 답변드릴게요."** 를 말풍선으로 남긴다.
- 서버 미적용·미로그인: 기존 샘플 방·기기 저장 근무시간으로 그대로 동작한다.

### 4-4. 교사 작성 폼 (`/teacher`, `/admin`)
| 폼 | 필드 → 서버 컬럼 |
| --- | --- |
| 공지 등록 | `target`(학교 전체/반) → `scope`·`class_id`, **`targetGrades`(전체/1·2·3학년 다중)** → `notices.target_grades`, **`applyDeadline`** → `apply_deadline`, **`applyMethod`** → `apply_method`, 제목·본문 |
| 가정통신문 | **`targetGrades`(다중)** → `target_grades`(+1개면 `target_grade`도), **`requiresResponse`(회신 없음/동의/제출)** → `requires_response`·`response_kind`, **`responseDeadline`** → `response_deadline`, 원문 링크 → `source_url` |
| 수행평가·시험범위·시간표 변경·교장 말씀 | 기존과 동일 |

- 다중 선택 칸은 `TeacherFormField.kind='multi'` + `allChoice`(전체 학년). 값은 `'1학년,2학년'` 같은 쉼표 문자열로 폼에 담고, 저장할 때 `parseGrades()`가 `[1,2]`로 바꾼다.
- **0006 제약**: `requires_response=false`면 `response_kind`·`response_deadline`은 반드시 `null`. 그래서 '회신 없음'을 고르면 두 값을 비워 보낸다.
- 이전 서버(컬럼 없음) 호환: `createNotice`·`createNewsletter`가 새 컬럼 → 원문 링크 → 최소 컬럼 순으로 재시도하고, '없는 컬럼' 오류일 때만 내려간다. 권한·형식 오류는 그대로 화면에 보여 준다.
- 회신 현황 카드: `components/NewsletterStatusCard.tsx` → `fetchNewsletterStatus()`가 회신 필요 통신문별 **제출 인원 / 대상 인원**을 센다. 분모는 내가 볼 수 있는 승인 학생(담임=담당 반, 관리자=학교 전체) 중 대상 학년만. `/teacher` 홈과 `/admin` 대시보드에 표시한다.

### 4-5. 개인정보처리방침 `/privacy`
수집 항목, 보관·파기, 14세 미만 보호자 동의(`guardian_consents`), 계정 탈퇴 요청(`account_deletion_requests` — **접수만**, 실제 Auth 삭제는 service_role 운영 절차), 문의처를 담은 공개 페이지. 가입 화면의 14세 미만 동의 체크와 연결된다. **문구는 초안이므로 실제 운영 전 학교(개인정보 보호책임자)가 확인해야 한다.**

---

## 5. 권한 요약 (서버 RLS가 최종 판정)

| 역할 | 읽기 | 쓰기 |
| --- | --- | --- |
| `principal`·`vice_principal` | 학교 전체 | 학교 공지·가정통신문·교장 말씀, 교사 승인, 반 배정(교감은 학기 설정 제외) |
| `homeroom_teacher` | 담당 반 + 같은 반 선생님 프로필 | 담당 반 공지·수행평가·시험범위·시간표 변경, 학생 승인, 반 톡 관리 |
| `subject_teacher` | 배정 반 | 배정 반 수업 자료·시간표 변경 |
| `student` | 자기 반 | 반 톡 쓰기, 제출 체크, 동의/제출 자기 기록, 개인톡 |
| `parent` | 자녀 반 공지·가정통신문·급식·시험 | 동의/제출 자기 기록은 자녀 계정 기준(학부모 계정은 읽기 중심) |
| `pending` | 본인 프로필·멤버십 1행 | ✕ |

시간표 관리자(`profiles.can_manage_timetable`)는 직급과 별개인 사람 단위 권한이며 `set_timetable_manager()`로만 바꾼다.

---

## 6. 폴백 규칙 (서버가 없거나 마이그레이션 전)

- Supabase 환경변수가 없으면 `auth.serverMode=false` — 모든 화면이 샘플 데이터로 동작하고 저장하지 않는다.
- 없는 컬럼(`42703`·`PGRST204`): `isUnknownColumnError`/`isUnknownColumnErrorAmong`로 감지해 이전 컬럼 조합으로 재시도.
- 없는 테이블(`42P01`·`PGRST205`): `isMissingTableError(error, table)`로 감지해 빈 목록·기기 저장으로 대체. (`newsletter_submissions`·`chat_rooms`·`chat_room_members`·`direct_messages`·`teacher_office_hours`·`notice_questions`) 공지 Q&A는 표가 없으면 샘플로 대체하지 않고 빈 목록을 보여 준다.
- 기기 저장 키: `donghaeon.officeHours.v1`, `donghaeon.newsletters.responses.v1`, `donghaeon.vacation.checklist.v1`, 보기 화면 설정 등.

---

## 7. 남은 일 (우선순위)

1. **테스트 계정·실DB 스모크** — Auth 사용자 생성과 승인 흐름(학생 가입 → 담임 승인 → 반 배정)은 사용자 확인 대기. 계정이 생기면 ① 공지/가정통신문 등록 → 학생 화면 노출 ② 다중방·개인톡 전송·Realtime ③ 근무시간 저장 → 학생 화면 반영 ④ 회신 현황 숫자 를 순서대로 확인한다.
   - **`0010_newsletter_teacher_select.sql` 적용 완료** — 담임 화면의 회신 현황이 학년 대상 통신문까지 집계된다. 미적용 서버에서는 학교 전체 대상만 보인다(오류는 나지 않음).
   - 학부모 학년 비교는 `0014`, 승인·자녀 연결은 `0015`로 실DB에 적용했다(2026-12-07 E2E 확인).
2. **첨부 파일** — `0016`이 실DB에 적용됐다. 교사 업로드·120초 서명 주소·학생 차단·비공개 버킷을 E2E로 확인했다. 경로가 없는 샘플은 안내만 보여 준다. HWP는 기기 앱에서 연다.
3. **공지 Q&A 서버 저장** — `0013_notice_questions.sql`이 `main`에 있고 실DB에 적용됐다(2026-12-07). 앱은 승인된 소속 반이면 서버만 읽고, 표가 없으면 빈 목록이다. 교사·관리자 답변 화면은 붙었다(`TeacherQaPanel`). 남은 것: Realtime 구독·포커스 재조회, `.limit(100)` 페이지네이션, 신고 중복 문구.
4. **EAS** — 설정은 `eas.json`과 `node scripts/verify-eas-config.mjs`까지다. `projectId`는 아직 없다. `eas login`·`build:configure`·빌드는 사람이 한다. 클로즈드 테스트는 그 다음이다.
5. **Confirm email 결정** — 켜져 있으면 학번 내부 이메일(`@donghaeon.local`)로 로그인할 수 없다. 실제 이메일을 받거나 Auth에서 끈다.
6. **개인정보 문구 확정** — 학교 확인 후 `/privacy`·스토어 등록.
7. **NEIS** — `0017`(실DB 적용)과 `supabase/functions/neis-sync`(미배포)가 저장소에 있다. `0018`이 service_role GRANT를 채웠다. 키는 서버 비밀에만 둔다. 키 신청·함수 배포 전에는 급식 스냅샷과 빈 시간표다.

---

## 8. 개발 규칙 요약

- 브랜치 → PR → `main` 머지. 머지 전 `npx tsc --noEmit`, `npx expo-doctor`, `npx expo export --platform web`/`--platform android`.
- 개인정보(실명·실제 학년/반·연락처·이메일·상세주소)는 코드·문서·스크린샷·커밋에 넣지 않는다. 예시는 `2학년 1반`.
- 화면은 `src/types.ts`의 모델만 알고, 서버 행 ↔ 화면 모델 변환은 `src/data/supabaseRepo.ts`에서 한다.
- 시간표 교시 시각은 `src/data/bellSchedule.ts` 한 곳에서만 고친다.
- 새 테이블 마이그레이션에는 GRANT를 함께 넣는다.
