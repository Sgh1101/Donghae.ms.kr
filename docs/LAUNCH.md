# 출시 직전 체크리스트

코드는 여기까지입니다. 아래는 **사람만** 하는 일입니다. 이 문서를 저장소에 둔다고 해서 신청·제출·실DB 적용이 된 것은 아닙니다.

상태: 실DB `cvkugxeetvllepddvlqi`에 `0001`~`0021` + `seed_donghae.sql`이 적용되어 있습니다(2026-12-07 치즈 적용·검증, 프로덕션 E2E 포함). 아래 1번 SQL 절은 **다른 서버를 새로 세울 때** 쓰는 순서입니다.

푸시 알림(`expo-notifications`, 07:30 급식, D-1 마감)은 FCM과 EAS `projectId`가 있어야 합니다. 지금은 넣지 않았습니다. 신고는 교사 승인 화면의 목록으로 봅니다.

계정 삭제는 `request_account_deletion`이 요청만 남깁니다. Auth 사용자 삭제는 `service_role`이 필요하고, 그 키는 앱에 넣지 않습니다.

## 1. SQL — 새 서버를 세울 때 (현재 실DB는 `0021`까지 적용 완료)

순서를 지키세요. 이 저장소를 고친 에이전트는 실행하지 않습니다.

1. `0001`~`0012` + `seed_donghae.sql`
2. `0013_notice_questions.sql`
3. `0014_chat_visibility_and_audience.sql`
4. `0015_parent_approval_and_submission_guard.sql`
5. `0016_school_attachments.sql`
6. `0017_neis_sync.sql`
7. `0018_service_role_neis_grants.sql` — 없으면 `neis-sync`가 첫 조회부터 `42501`입니다.
8. `0019_submissions_private_select.sql`
9. `0020_class_chat_members_only.sql`
10. `0021_block_student_parent_dm.sql` — 없으면 학생이 같은 반 친구의 학부모 프로필을 읽고 1:1을 보낼 수 있습니다.

`0014`는 `0013` 없이도 적용됩니다. `0015`·`0016`·`0017`도 서로 독립입니다. 번호 순으로 적용하면 됩니다.

적용 뒤 앱에서 확인할 것:

- 학생 → 담임 1:1이 `42501` 없이 열린다.
- 학생 → 학부모(자기 부모 포함) 1:1은 `42501`이고, 학부모 프로필은 목록에 0행이다(0021).
- 담임 승인 화면에 대기 학부모가 보이고, 그 반의 승인된 학생을 고르면 연결된다. 학생이 없으면 거절만 된다.
- 제출 체크가 그대로 토글된다. 학생이 반·평가 칸을 바꾸면 거절된다.
- 교장·교감이 공지에 PDF를 올리면 상세에서 열린다. 버킷이 없으면 "0016을 적용한 뒤에"라는 안내만 나온다.
- 한글 파일은 앱 안 미리보기가 아니라 기기 앱에서 열린다.

## 2. 이메일 확인

Supabase Auth의 Confirm email이 켜져 있으면 `@donghaeon.local` 같은 학번 메일로는 로그인할 수 없습니다. 학교 메일을 받거나, 운영자가 Auth에서 확인 메일을 끕니다. 앱은 둘 다 가정하지 않습니다.

## 3. 개인정보 보호책임자

`/privacy`와 `src/data/privacy.ts`는 초안입니다. 학교 개인정보 보호책임자가 수집 항목·보관·문의처를 확인하기 전에는 Play에 올리지 않습니다. 이 문서로 확인 요청을 보낸 것은 아닙니다.

## 4. NEIS 키 — 신청 문안 (보내지 않음)

나이스 교육정보 개방 포털에 아래를 붙여 넣을 수 있습니다. **아직 제출하지 않았습니다.** 키는 공개 앱 번들에 두지 않습니다. 받은 뒤에는 Supabase 함수 비밀 `NEIS_API_KEY`에만 넣고, 학교 코드가 비어 있으면 `NEIS_SCHOOL_CODE`도 거기 넣습니다. 그 다음 `0017`을 적용하고 `supabase functions deploy neis-sync`를 합니다. 예약 호출은 서비스 롤 JWT와 `NEIS_SYNC_SECRET`(16자 이상) 헤더를 함께 씁니다. 이 세션에서는 배포하지 않았습니다.

```
서비스명: 동해온 (Donghae On)
학교: 부산 동래구 동해중학교
용도: 재학생·학부모·교사용 앱에서 우리 학교 시간표(misTimetable), 급식, 학사일정만 읽습니다.
호출 주체: 학교 서버(프록시). 키를 학생 앱에 넣지 않습니다.
패키지: com.sgh1101.classboard
웹: https://donghaeon.vercel.app
```

## 5. Google Play — 제출 전 목록 (올리지 않음)

- 패키지 `com.sgh1101.classboard`는 첫 AAB 이후 바꿀 수 없습니다. `app.json`과 같습니다.
- 데이터 안전: 계정(이름·학년·반·번호·이메일), 메시지, 신고·차단, 첨부 파일, 가정통신문 회신. 판매·광고 ID는 없습니다.
- 개인정보처리방침 URL: `https://donghaeon.vercel.app/privacy` (책임자 확인 후).
- 콘텐츠: 학교 커뮤니티. 사용자 생성 콘텐츠(반 톡)에는 신고·차단·교사 숨기기가 있습니다.
- 클로즈드 테스트: 테스터 12명, 14일. 명단은 여기에 적지 않습니다.
- 대상 연령과 교사 계정 구분은 Play Console에서 고릅니다. 이 체크리스트는 제출이 아닙니다.

## 6. EAS — 로그인하지 않음

`eas.json`의 `production`은 AAB, `preview`는 APK입니다. `requireCommit`은 켜져 있습니다. `extra.eas.projectId`는 아직 없습니다. 설정만 보려면 `node scripts/verify-eas-config.mjs`입니다. 이 스크립트는 빌드하지 않습니다.

사람이 한 번만:

```
npx eas-cli login
npx eas-cli build:configure
```

그 다음 `npx eas-cli build --platform android --profile preview`(APK) 또는 `--profile production`(AAB). 이 세션에서는 로그인과 빌드를 실행하지 않았습니다.

## 7. Vercel

`main`에 머지된 뒤에 웹을 다시 배포합니다. 이 브랜치는 머지하지 않았고, 재배포도 하지 않았습니다. 사이트는 여전히 머지 전 빌드입니다.
