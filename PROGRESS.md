# 📌 PROGRESS.md — 진행상황 & 로드맵

> **모든 에이전트는 작업을 시작하기 전과 끝낼 때 이 파일을 갱신합니다.** (규칙: [`AGENTS.md`](./AGENTS.md) 7번)
> 마지막 갱신: **2026-12-06 · 치즈(PR #37 머지 — 로그인 화면의 샘플 시간표·가짜 개인톡·직급 스위치 제거, 반 톡 신원 고정 `0011`, 반 목록·소속 신청 범위 `0012`; 교사 폼 확장·회신 현황·다중방/개인톡/근무시간 실연동은 그대로 유지)**

> 📘 **새로 합류하는 개발자·에이전트는 [`docs/HANDOFF.md`](./docs/HANDOFF.md)를 먼저 읽으세요** — 화면 3종·DB `0001`~`0012`·권한·폴백 규칙·임시 패키지 ID 변경 지침·남은 일이 한 문서에 정리되어 있습니다.

**현재 단계: Phase 3-C — Supabase 실DB(`0001`~`0012`) 위에서 학생·학부모·교사 화면, 반 톡·다중 단톡방·1:1 개인톡·근무시간, 교사 등록 폼(대상 학년·신청/회신 마감), 가정통신문 회신 현황, 개인정보처리방침까지 연결 완료.**
**다음 단계: 실DB E2E 스모크 잔여 항목(학부모 승인·연결, 1:1 개인톡 프로필 노출) → Storage 첨부 → 공지 Q&A 서버 저장 → EAS `eas build:configure` → 12명×14일 클로즈드 테스트 → 정식 심사. `0001`~`0012`와 seed는 실DB에 적용되어 있다.**

> 🎯 **제품 정의(회장님 지시)**: 학생이 **다른 앱(컴시간알리미·교육청 앱)을 따로 켜지 않아도** `동해온` 하나에서 **시간표 · 급식 · 학교/반 공지 · 가정통신문 · 교장 선생님 말씀 · 학사일정 · 수행평가 · 시험범위 · 제출물 · 반 톡**까지 모두 해결되는 **올인원** 구조.

---

## 🧩 앱 구성 — 학생용 · 교사용 두 앱, 백엔드는 하나 (회장님 지시 2026-12-06)

> 회장님: **"따로 앱 하는거지"**, **"선생님은 컴퓨터나 앱으로도 할수있어여함"**

| 구분 | 앱 | 화면 | 배포 경로 | 로그인·권한 |
| --- | --- | --- | --- | --- |
| **학생용** | `동해온` (Donghae On) | 오늘 · 시간표 · 우리 반 · 반 톡 · 설정 (현재 5탭) | **Google Play 정식 출시**(클로즈드 테스트 1회) | 학번(학년·반·번호)·이름·비밀번호 → **담당 교사/관리자 승인 후** 해당 반 접근 |
| **교사용** | `동해온 교사용` | ① **교무실 PC 웹 대시보드**(브라우저) ② **모바일 관리자 모드**(교사용 앱 또는 모바일 웹) | **Vercel** — `/admin`(PC 2단) · `/teacher`(모바일 1단) · 정적 APK는 선택. **Play 스토어 정식 출시 대상 아님** | 교사 계정(**교장·교감 승인**) → 직급·담당 반/과목만 |
| **공유 백엔드** | — | Supabase **Auth + Postgres + RLS + Realtime** | `supabase/migrations/0001_initial_schema.sql` | 세 화면이 **같은 DB·같은 스키마**를 쓰고 Realtime 구독으로 서로 즉시 동기화. **권한은 서버(RLS)가 강제** |

**원칙**

1. **앱 단위로 분리**한다 — 학생용과 교사용은 각각 독립된 앱(엔트리·`app.json`·패키지 ID·EAS 빌드 프로필)이다. 화면 컴포넌트·디자인 토큰은 `src/`에서 공유하되 **배포·심사·권한은 따로** 간다.
2. **공유하는 것은 백엔드 DB 하나뿐**이다. 교사가 PC 웹에서 쓰면 학생 앱에, 학생이 앱에서 쓰면 교사 대시보드에 같은 행이 Realtime으로 즉시 반영된다.
3. **교사는 양쪽에서 같은 일을 한다** — 공지 · 가정통신문 · 수행평가 · 시험범위 · 시간표 변경(보강/결강/단축) 작성·수정을 **교무실 PC 웹**과 **모바일 관리자 모드** 어디서든 할 수 있고, 같은 폼·같은 API·같은 권한 검사를 쓴다.
4. **Play 12명 × 14일 테스트는 학생용 1회만** 부담한다. 교사용은 PC 웹 + 모바일 웹앱/사이드로드 APK로 운영해 **두 번째 앱 심사·테스트를 피한다**(교사 수가 적어 스토어 노출이 필요 없다).

### 계정 · 승인 흐름

| 단계 | 학생 | 교사 |
| --- | --- | --- |
| 가입 | 학번(학년·반·번호) · 이름 · 비밀번호로 가입 | 최고 관리자가 계정 추가(또는 초대) |
| 승인 | **담당 교사/관리자 승인 후** 해당 반 접근(승인 전 대기 화면) | **최고 관리자 승인** 후 로그인, 담당 반·과목 지정 |
| 권한 | 자기 반 공지·시간표·수행평가 **읽기**, 반 톡 쓰기 | 담당 반·과목의 공지·가정통신문·수행평가·시험범위·시간표 변경 **작성/수정** |
| 설정 | 비밀번호 변경 | 비밀번호 변경, **학기·반 설정**, 담당 반/과목 |
| 저장 | Supabase Postgres + RLS(자기 반만) | 같은 DB, **직급 5종** 기반 RLS |
| 직급 | `student` | `principal`(교장) · `vice_principal`(교감) · `homeroom_teacher`(담임) · `subject_teacher`(교과) |

**학부모 계정 (`parent`)**

- 학부모는 자녀 학년·반으로 가입하고 담임 선생님 승인을 받는다. (이메일 필수)
- 학부모 화면은 **학교 공지 · 가정통신문(동의/제출) · 급식 · 시험 D-day** 5탭이고, 학급 단톡(반 톡)은 보이지 않는다.
- 서버 연결 전에는 설정 → **보기 화면**에서 학생/학부모 화면을 바꿔 볼 수 있고, 고른 값은 기기에 남는다.
- 서버 반영은 `0007`(학부모 역할·`register_parent`) 적용 후 켜지며, 미적용 서버에서는 가입 계정만 만들고 안내를 보여 준다.

### 직급별 권한 (`profiles.role` — RLS가 서버에서 강제)

| 직급 | 학교 전체 | 담당 반 | 승인·관리 |
| --- | --- | --- | --- |
| `principal` 교장 | 학교 공지 · 교장 선생님 말씀 · 가정통신문 · 학사일정 **작성** | **전체 반 열람** | 교사 추가·승인, 학기·반 설정, 최고 관리 |
| `vice_principal` 교감 | 교장과 같음 | **전체 반 열람** | 교사 추가·승인 |
| `homeroom_teacher` 담임 | 가정통신문·학교 공지 **읽기** | 담당 반 공지·수행평가·시험범위·시간표 변경(보강/결강/단축)·제출물·반 톡 **관리** | **담당 반 학생 가입 승인** |
| `subject_teacher` 교과 | 가정통신문·학교 공지 **읽기** | 배정된 반의 과목 공지·수행평가·시험범위·시간표 변경·제출물·반 톡 **관리** | ✕ |
| `student` 학생 | 학교 공지·가정통신문·학사일정·교장 말씀 **읽기** | 자기 반 **읽기**, 제출 체크·Q&A·반 톡 쓰기 | ✕ |
| 승인 전(`pending`) | ✕ | ✕ | **대기 화면만** (본인 프로필·멤버십 1행) |

### 배포 경로 3화면 + TV 보드 2면 (Vercel)

| # | 화면 | 진입 경로 | 기준 폭 | 설정 |
| - | --- | --- | --- | --- |
| ① | **학생용 앱 웹뷰** | `/` | 390pt | Vercel 프로젝트 `donghaeon-web` |
| ② | **선생님 모바일 화면** | `/teacher` | 390~430pt | Vercel 프로젝트 `donghaeon-teacher` |
| ③ | **선생님 PC 대시보드** | `/admin` | 1280pt+ (2단, 좁으면 ②로 자동 전환) | ②와 같은 배포의 라우트 |
| ④ | **교무실 PC·모니터 보드** | `/board/teachers` | 1440×900 (1920×1080까지 스크롤 없이) | 교사별 오늘 시간표 + 보강·결강·단축·특별실 |
| ⑤ | **현관·복도 TV 보드** | `/board/classes` | 1440×900 (1920×1080까지 스크롤 없이) | 학년 탭 + 반별 카드 1~7교시 |

- 빌드: `npx expo export --platform web --output-dir dist` · `vercel.json`의 SPA rewrite로 딥링크 유지
- 환경 변수: `EXPO_PUBLIC_SUPABASE_URL` · `EXPO_PUBLIC_SUPABASE_ANON_KEY` (`service_role` 금지)
- 상세: [`docs/deploy-vercel.md`](./docs/deploy-vercel.md) — **실제 배포는 저장소 소유자(은찬) Vercel 로그인 필요**

---

## 🔥 지금 바로 할 일 (TOP 3)

| # | 할 일 | 담당(제안) | 비고 |
| --- | --- | --- | --- |
| 1 | ~~Supabase 프로젝트 생성·마이그레이션 적용~~ → **완료(2026-12-06 22:05 KST)** — 실DB `cvkugxeetvllepddvlqi`에 `0001`~`0009` 적용·검증 | 은찬(로그인) + 치즈 | 이제 `donghaeon.vercel.app`이 실제 Supabase에 붙어 있습니다 |
| 2 | **NEIS 인증키 발급** 후 `EXPO_PUBLIC_NEIS_*` 등록 → 실제 시간표·급식·학사일정 확인 | 은찬(키) + 치즈 | 어댑터는 `src/data/neisAdapter.ts`로 완료, 키만 없음 |
| 3 | 교사용 화면 Supabase Auth·RLS 연결 (승인 대기 실데이터·저장) | 치즈 | `/teacher`·`/admin` 미리보기 완료 |

---

## 🚧 작업 중 (동시 수정 방지용)

> 작업을 시작할 때 **내 이름과 브랜치**를 여기 적고, PR을 올리면 지웁니다.

| 에이전트 | 브랜치 | 내용 | 시작일 |
| --- | --- | --- | --- |

---

## Phase 1 — 기획 & 저장소 세팅 🟢

- [x] 제품 기획 확정: **학교(전체) + 반** 통합 구조
- [x] 자유 채팅 대신 **공지 Q&A(신고·차단 포함)** 로 UGC 범위 제한 — Play 심사 통과 전략
- [x] 저장소 생성 및 푸시 완료 (https://github.com/Sgh1101/Donghae.ms.kr)
- [x] `README.md` (목적·기능·실행·`.aab` 빌드·출시 체크리스트)
- [x] `AGENTS.md` (역할·브랜치·PR·Play 심사 준수)
- [x] `PROGRESS.md` (이 문서)
- [x] Expo SDK 58 + TypeScript 골격 (`package.json`, `tsconfig.json`, `app.json`, `App.tsx`, `index.ts`)
- [x] 앱 이름 **`동해온`**(Donghae On), Android 패키지 `com.sgh1101.classboard` (slug·package는 기존 호환 유지)
  - **임시 패키지 ID입니다.** 학교 정식 세팅 시 `app.json`의 `expo.android.package`·`expo.ios.bundleIdentifier`(＋`slug`·`scheme`·EAS `projectId`)를 한 번에 바꿔야 하며, **Play Console 첫 업로드 전에 확정**해야 합니다(출시 후 변경 불가). 절차는 [`docs/HANDOFF.md`](./docs/HANDOFF.md) 2절.
- [x] **`targetSdkVersion: 36`** (`expo-build-properties`) 설정
- [x] `eas.json` (production = `.aab`, preview = `.apk`)
- [x] 디자인 토큰 `src/theme.ts` (배경 `#F2F2F7` / 카드 `#FFFFFF` / 포인트 `#007AFF`) — Apple HIG v2: 라이트·다크 팔레트, `useColors()`, 텍스트 스타일·터치/아이콘 토큰
- [x] 3개 탭 화면 UI + 샘플 데이터
  - 우리 학교: 학사일정 D-day, 교장 선생님 말씀, 오늘의 급식, 학교 공지
  - 우리 반: 수행평가·과제, 시험 범위, 제출 종이 체크리스트, 공지 Q&A(신고·차단)
  - 설정: 관리자 코드, 콘텐츠 등록, 알림 설정, 출시 준비 현황, 앱 정보
- [x] `.env.example` 작성 (NEIS API 키 자리)
- [ ] EAS 계정 연결 → `app.json`에 `extra.eas.projectId` 기록
- [ ] GitHub Actions: PR마다 `npm run typecheck` (선택)

---

## Phase 2 — 애플 스타일 UI & 핵심 화면 ⚪

### 2-A. 올인원 핵심 화면 (학교 홈페이지 조사 결과 반영)
- [x] **시간표 화면 (필수·최우선)**: 월~금 × 교시 표, **오늘·현재 교시 강조**, 과목별 색, **보강·변경·결강 뱃지**, 다음 교시 요약(위젯용 데이터)
- [x] **동해중 실제 일과 시각·교시 수 (P1, `feat/timetable-actual-bell-times`)**: 학교교육계획 부록4 실측값을 `src/data/bellSchedule.ts` 한 곳에 모음 — 담임시간(조회) 08:30–08:50, 1~4교시 09:00/09:55/10:50/11:45, **점심 12:30–13:20**, **5교시 13:20–14:05 · 6교시 14:15–15:00 · 7교시 15:10–15:55(화·목만)**. 학생 앱 오늘 카드·요일 목록(담임시간·점심시간 띠 포함)·주간 그리드(7교시는 화·목만, 나머지는 빈칸)와 교사용 TV 보드 2종의 교시 헤더가 같은 값을 공유. 5~7교시가 10분씩 늦던 값과 모든 요일 7교시 표시를 수정
- [x] **날짜별 교시 수 · "오늘 몇 교시까지 · 하교 HH:MM"**: `DayPeriodOverride`(날짜·학년·마지막 교시·사유·교사 확인 여부) + `resolveDayPlan()`으로 월·수·금 6교시 / 화·목 7교시 / 학사일정 단축일(12/9~11 기말고사 4교시 → 12:30 하교, 12/29 학예제 3교시, 1/6 종업식 0교시)을 계산. `TimetableScreen` 배너(주말·휴업일이면 '다음 수업일')와 `SchoolScreen` 오늘 요약 카드에 표시하고, 현재 상태 배지를 **조회 시간/수업 중/쉬는 시간/점심 시간/하교 완료**로 세분. 학사일정 표의 요일 표기는 쓰지 않고 `Date`에서 계산
  - 4번째 탭 `시간표` 추가. 상단 **오늘 카드**(수업 중/쉬는 시간/수업 전/수업 끝/주말 + 남은 시간 프로그레스), **요일 세그먼트 + 교시 목록**, **주간 그리드**(탭 → 상세 시트: 과목·교실·선생님·변경 사유)
  - `src/utils/timetable.ts`: **관리자 임시시간표 > NEIS 정규** 병합 함수(`mergeTimetableSlots`) · 날짜/시각 계산 · 현재 교시 판정(`resolveDay`)
  - `src/state/TimetableProvider.tsx`: 변경 등록/삭제 상태(메모리) — 영구 저장은 이 지점만 교체
  - 설정 탭 **시간표 변경 등록**(보강·결강·단축·특별실) → 시간표 탭 즉시 반영, 저장 전 목록/삭제
  - 샘플: 동해중학교 2학년 1반 7교시, 이번 주 임시변경 4건(표시용으로 이번 주 날짜에 맞춰 생성)
- [ ] 시간표 주/월 전환, 공휴일·재량휴업일(수업 없음) 표시, 학기 시작·종료 처리
- [x] **`반 톡` 탭 (5번째 탭)·카톡 단톡방 스타일**: 학급 단톡 — 상단 고정 공지 배너(탭하면 펼침), 말풍선(내 메시지 오른쪽 파랑 그라데이션·흰 글자 / 상대 왼쪽 유리 카드 + `선생님`·`반장` 배지), 전송 시 즉시 추가·자동 스크롤
  - **카톡식 레이아웃**: 날짜 구분 반투명 캡슐 알약(`2026년 12월 6일 일요일`), 같은 발신자 연속 메시지 그룹핑(첫 말풍선에만 아바타 34pt·이름·배지, 이후 4pt 간격), 시간은 같은 분의 마지막 말풍선에만 `오전 8:06` 표기, 그 위에 안 읽은 인원 수(호박색 숫자) 2줄 스택, 말풍선 꼬리 쪽 모서리만 6pt(나머지 18pt), 최대 너비 74%
  - **반응·멘션**: 말풍선 아래 ❤️ 반응 알약(탭하면 내 반응 토글, `+`로 ❤️·👍·😂·🎉 선택), 메시지 본문의 `@담임 선생님` 같은 @멘션 파랑 강조(`mentions` 필드 기준)
  - **UGC 심사 필수**: `⋯` 버튼 없이 **말풍선 롱프레스 → 신고(사유 4종 선택)·사용자 차단(즉시 숨김 + 안내·해제)·관리자 모드 메시지 삭제·반응 남기기** 시트, TalkBack용 `accessibilityActions`(`메시지 메뉴 열기`) 병행, 상단에 '메시지를 길게 누르면 신고·차단할 수 있어요' 힌트
  - **상단·입력**: 부제 `2학년 1반 · 28명` + 검색(본문·이름 필터)·관리자 모드 아이콘, 하단은 1줄 44pt 유리 알약 입력창(`메시지 입력`) + 원형 파랑 전송 버튼, 플로팅 탭바와 8pt 간격
  - 샘플 대화 10건(`담임 선생님`·`반장`·`서연`·`민준` 등 가상 이름, 연속 메시지·반응·멘션·안 읽음 수 포함), 신고·차단은 아직 로컬 상태(서버 접수는 Phase 3)
- [x] 디자인 보정: `D-3` 알약이 갈색으로 보이던 문제(옅은 바탕 + `orangeOnSoft` / `orangeSolid` 주황 계열 조정), `ProgressBar` 0% 트랙이 흰 카드에서 사라지던 문제(hairline 테두리)
- [x] **급식 주간·월간 달력 + 알레르기 개인화 (`/meals`)** — `이번 주 / 다음 주 / 월간` 전환(주말엔 다음 주 월요일 식단이 기본), 상단에 **오늘 급식 없음 → 다음 급식일**(12/6 일 → 12/7 월 메뉴 미리보기), 하루 카드에 요일·칼로리·메뉴·알레르기 번호. **내 알레르기(①난류~⑲잣) 선택 시트**를 기기 저장(AsyncStorage)으로 저장하고, 그 접시만 빨간 줄 + `⚠ 우유` 배지로 표시(카드에는 `⚠ 내 알레르기` 알약). 월간 달력은 7열 그리드 + 날짜별 ⚠ 표시 + 날짜를 누르면 하루 전체 식단. 19번 범례, NEIS/스냅샷 출처 표시. `우리 학교` 홈 급식 카드도 오늘/다음 급식일과 내 알레르기 경고로 교체
- [x] **신청·접수 공지 마감 D-day + 대상 학년 필터 (P4, `/notices`)** — `SchoolNotice`에 `targetGrades`·`applyDeadline`·`applyMethod` 추가(0005), `우리 학교` 홈 **신청·접수 섹션**(마감 순·D-DAY/D-1 강조·신청 가능/마감 임박 수)과 **학년 필터 칩**(전체/1/2/3/학년 해당 없음). `/notices` 목록은 마감된 신청을 접어 두고 펼쳐 보며, 상세에는 **대상·신청 마감·신청 방법** 카드를 본문 위에 표시. `utils/deadline.ts`(D-day)·`utils/audience.ts`(학년 대상)·`components/GradeFilter.tsx` 공용
- [x] **방학 과제·생활 체크리스트 + 개학 D-day (P5, `/vacation`)** — 겨울방학(1/7~2/28)·종업식 1/6·2027 시업식 3/2, 개학 D-day와 방학식 D-day, **과제 7개·생활 6개** 체크리스트(진행률 2개, 기기 저장 `AsyncStorage`, 체크 초기화 확인창). `우리 학교` 홈 **방학 준비** 카드로 진입. 학사일정 샘플의 '겨울방학식 1/8'을 실제 표(1/6 졸업식·종업식)에 맞춰 정정
- [x] **가정통신문 학년 필터 + 동의서/제출 확인 (P6)** — `Newsletter.targetGrades·requiresResponse·responseKind·responseDeadline`(0006), `/newsletters` **학년 필터**(전체/1/2/3)와 `동의 D-3`·`제출 완료` 배지, 상세에 **동의/제출 체크**(`accessibilityRole=checkbox`, 기기 저장 `AsyncStorage` + 로그인 시 `newsletter_submissions` 업서트, 없는 테이블이면 기기 저장만). 대상 학년이 1·2학년처럼 여러 개인 통신문 표시. 기존 `🖨️ 인쇄하기 / 공식 원문` 버튼 유지
- [x] **학교 생활 안내 허브 (P7, `/guide`)** — 대표 연락처(교무실 051-555-4456~8 · 행정실 051-556-0281~2 · 급식실 051-556-0283, `tel:` 전화 걸기), 부서별 문의 11항목(교무기획부·교육과정부·생활안전부 등), 교내 공간(본관 A동 1~3층·별관 B동 Wee Class/진로실·C동·D동), 상담(Wee Class 사전 예약·아침/점심/방과후·4단계), **상·벌점**(지각 08:30~08:50, 1·2점 항목, 상점 2~5점, 15점 상쇄·20점 선도위원회, 상쇄 프로그램), 봉사 인정 시수. 개인 이름·개인 번호 없이 공개 대표번호만. `우리 학교` 홈 카드로 진입
- [ ] 학사일정: 월간 캘린더 + 목록, D-day, 시험·수행평가·방학·행사 구분
- [ ] 게시판 목록 공통 컴포넌트: 카테고리 탭(공지/가정통신문/보건/안전/방과후/진로/학년), 검색(제목·내용), 읽음 표시, 저장(북마크), 페이지 이어보기
- [~] 공지 상세: 본문·첨부 목록·공유 UI 구현. **실제 PDF·HWP 인앱 미리보기와 PDF 인쇄는 실제 파일 연동 전까지 미완료**
- [ ] **대상 뱃지**: 제목의 `(1,2학년)`·`(3학년)` 같은 표기를 파싱해 내 학년과 무관하면 흐리게/접기
- [x] **서식·제출물: 양식 모음 + 교외체험학습 마감 계산기 (`/forms`)** — 학교 공식 홈페이지 공지·서식 자료실의 공개 양식 6종(결석신고서 · 교외체험학습 신청서/결과보고서 · 위임장 · 기말고사 응시 신청서 · 봉사활동계획서 · 수익자부담 납부방법 신청서)을 제목·용도·HWP 표시와 함께 모으고 `Linking.openURL`로 공식 원문(`school.busanedu.net/psdonghae-m/...`)을 연다. 시작일을 고르면 **신청서 시작 3일 전 마감 · 결과보고서 종료 후 10일(휴일 포함) 마감**을 D-day로 계산하고, **시험 기간·평가 종료 후 3일(토·일 제외) 신청 제한·주말 시작**을 경고한다. 기본값은 학사일정을 피한 '가장 빠른 신청 가능일'. 신청서·결과보고서 제출 체크는 기기 저장(AsyncStorage), 불인정 사유 7가지는 공지 원문 그대로. 규정 계산은 `src/data/schoolForms.ts` 한 곳에서만
- [x] 교장 선생님 말씀 카드(주간 훈화) 화면 — **등록된 말씀이 있을 때만 노출**(없으면 섹션·빈 카드 없이 숨김, `principalMessage: PrincipalMessage | null`)

### 2-B. 공통 UI·UX
- [x] **Liquid Glass 전면 리디자인 (iOS 26/27)** — `Glass`(흐림+반투명 유리+1px 광택 테두리+낮은 그림자), `GradientBackdrop`(라이트 `#D9E7FF→#F2F5FC→#E9DEF9` / 다크 `#0B1226→#05070D→#140E22`), 플로팅 알약 탭바(64pt·반경 32·선택 캡슐), 유리 카드·요일 세그먼트·공지 배너·입력창·블루 그라데이션 말풍선, `expo-blur`·`expo-linear-gradient` 추가
- [x] 플로팅 탭바 대응 하단 여백(`tabBarSpace()` — Screen·ChatScreen), 키보드가 열리면 입력창 여백 축소·탭바 숨김(`useKeyboardVisible`)
- [x] Stack Navigator 도입 (탭 → 공지 상세·질문 작성/수정)
- [x] 공지 Q&A **질문 작성 / 내 질문 수정·삭제** (샘플 기반, 앱 실행 중 메모리에서만 유지)
- [x] 공지 상세·질문 폼은 `Screen`/`GradientBackdrop` 및 `Card`/`Glass`를 사용하고, Liquid Glass 테마 토큰·다크 모드를 적용
- [x] **교사용 3화면 라우팅**: React Navigation `linking`으로 `/`(학생 5탭)·`/teacher`(선생님 모바일 390~430pt)·`/admin`(선생님 PC 대시보드, 1280px 이상 2단 · 좁으면 1단) 분리 — `vercel.json` SPA rewrite와 함께 동작
- [x] **교사용 화면 UI (미리보기)**: 직급 4종(교장·교감·담임·교과) 전환 배지·권한 목록, 공지·가정통신문·수행평가·시험범위·시간표 변경 등록 폼(대상 선택지는 직급 권한으로 필터), 학생·교사 승인 대기 목록, 교장 말씀 작성은 `principal`/`vice_principal`만 활성 — Liquid Glass 토큰 재사용 (`src/screens/TeacherMobileScreen.tsx`·`AdminDashboardScreen.tsx`·`src/components/TeacherKit.tsx`)
- [x] **교무실 PC·모니터 보드 `/board/teachers`**: 오늘 날짜·요일·현재 교시·변경 건수(20초 갱신), 교사 9명 × 1~7교시 매트릭스(반·과목·교실), 보강(파랑)·결강(빨강)·단축(주황)·특별실(보라) 칸 강조, 오른쪽 오늘 변경 요약(시간·반·사유)+범례. 1440×900·1920×1080에서 스크롤 없이 표시(`src/screens/BoardTeachersScreen.tsx`, `src/data/boards.ts`)
- [x] **현관·복도 TV 보드 `/board/classes`**: 학년 필터(전체 7 / 1학년 2 / 2학년 3 / 3학년 2), 반별 카드(담임·1~7교시 과목·교사·교실·시각), 변경 칸 색상 강조, 마지막 줄 카드 폭 자동 확장. 1440×900·1920×1080 스크롤 없음(`src/screens/BoardClassesScreen.tsx`)
- [x] **보드 공통 조각** `src/components/BoardKit.tsx` — 보드 머리(날짜·현재 교시·요약·시계), 변경 색·범례, 20초 시계 훅. 교사용 `/admin` 사이드바·상단 아래 **TV 보드 바로가기**(`/board/teachers`·`/board/classes`), `/teacher` 홈에도 링크 카드
- [x] **시간표 관리자 권한 UI**: `/admin` 승인 관리·`/teacher` 승인 탭에 **"시간표 관리자 권한"** 목록 — 교장·교감이 선생님별로 켜고 끄기(미리보기), 위임된 선생님에는 `시간표 관리자` 배지, 직급별 권한 표에 **전교 시간표 관리(위임)** 행 추가
- [ ] 교사용 화면 Supabase Auth·RLS 실연결 (저장·승인·알림)
- [ ] 교사 작성 공통 폼: **공지 · 가정통신문 · 수행평가 · 시험범위 · 시간표 변경(보강/결강/단축)** — PC 웹과 모바일 관리자 모드가 같은 컴포넌트·훅을 쓰고, 저장 즉시 Realtime으로 학생 앱에 반영
- [ ] 교사 편집 충돌 표시(다른 교사가 같은 항목을 먼저 저장한 경우) · 저장 실패 재시도 · 초안(draft) 상태
- [x] **학생 계정 화면**: 학번(학년·반·번호)·이름·비밀번호 가입, 로그인, 승인 대기, 내 정보·비밀번호 변경 UI (미리보기; Supabase 연결·승인 검증은 3-B)
- [ ] 체크리스트 상태 **AsyncStorage 저장** (앱 재시작해도 유지)
- [ ] 당겨서 새로고침 (`RefreshControl`)
- [ ] 빈 상태 / 로딩 스켈레톤 / 오류 화면
- [~] 접근성 점검 — 터치 영역 44pt(신고·차단·섹션 액션·탭바), 알약 대비 4.5:1, 헤딩 role, 입력창 글자 확대 대응 완료. TalkBack 실기기 확인은 남음
- [x] 다크 모드 — `useColors()` + `app.json userInterfaceStyle: automatic` (+`expo-system-ui`). 5탭 및 공지/Q&A 스택 화면 토큰 전환 완료
- [ ] 실기기(은찬 폰)에서 5탭 전 화면 확인

---

## Phase 3 — NEIS 연동 & 백엔드·계정·관리자 ⚪

### 3-A. 외부 데이터 (NEIS 교육정보 개방 포털)
- [ ] 학교 기본정보 API(`schoolInfo`)로 `officeCode`·`schoolCode` 확정 → `.env`/`app.json extra`(공개 저장소 커밋 주의)
- [x] **중학교 시간표 API(`misTimetable`) 어댑터** — `TI_FROM_YMD`~`TI_TO_YMD`·`GRADE`·`CLASS_NM` 응답을 `TimetableSlot[]`로 변환(`src/data/neisAdapter.ts`, `hisTimetable` 아님). 같은 요일·교시는 최신 날짜 값 사용, `LOAD_DTM`을 `updatedAt`으로 반환
- [x] **`TimetableProvider` 연결** — 인증키가 있으면 이번 주 정규 시간표를 받아 `mergeTimetableSlots`(관리자 변경 > NEIS)로 병합, 없으면 샘플 유지
- [ ] 시간표 주 단위 캐시 + `LOAD_DTM`(수정일자) 비교로 **시간표 변경 감지**(값은 반환하지만 비교·알림은 미구현)
- [x] 급식 식단 API(`mealServiceDietInfo`) — `DDISH_NM` `<br/>` 분리·알레르기 번호(1~19) 파싱, `CAL_INFO` 정규화, `ORPLC_INFO` → `Meal`
- [x] **접시별 알레르기(`Meal.dishItems`) + 학교 홈페이지 식단 스냅샷 폴백** — `allergens.ts`(①~⑲ 범례·파싱), `mealSnapshot.ts`(2026-12·2027-01 공개 식단 25일), `useMeals`(3개월 범위·기간 캐시), 인증키 없으면 스냅샷, 실패 시 이유 표시
- [x] 학사일정 API(`SchoolSchedule`) — `AA_YMD`·`EVENT_NM` → `AcademicEvent`(dday 계산, 제목으로 시험·방학·행사 추정)
- [x] 공휴일·방학·데이터 없음(`INFO-200`) 처리 — 데이터 없음은 빈 배열(목으로 바꾸지 않음), 네트워크·형식 오류만 샘플 폴백
- [ ] NEIS 인증키 발급(`EXPO_PUBLIC_NEIS_*`) 후 실데이터 확인
- [ ] API 키 `.env` 관리 + 호출 한도 대비 캐시
- [ ] (선택) 학교 홈페이지 게시판 수집: 공지·가정통신문 **목록 HTML 파싱 → 새 글 감지 → 관리자 승인 후 게시**. 학년·반 게시판은 로그인 필요(비회원 열람 불가) → 자동 수집 불가, 직접 입력

### 3-B. 백엔드 · 계정 · 권한 (Supabase, 두 앱이 공유)
- [x] **특정 선생님 시간표 관리 권한**(`supabase/migrations/0002_timetable_manager_role.sql`): `profiles.can_manage_timetable boolean not null default false` + 부분 인덱스, `can_manage_timetable()`(내가 위임받았는지)·`manages_timetable_of(class_id)`(같은 학교 반만)·`set_timetable_manager(profile, enabled)`(교장·교감 전용, 담임·교과만 대상) 함수, `guard_profile_privileges()` 트리거에 권한 열 변경 차단 추가, `timetable_overrides` RLS에 위임 교사 select·write 정책 보완. pglast(PostgreSQL 18 파서) 22문장 구문 검증
- [x] **스키마·RLS 초석**: `supabase/migrations/0001_initial_schema.sql` — `schools`·`classes`·`profiles`·`memberships`·`notices`·`newsletters`·`assessments`·`exam_scopes`·`timetable_overrides`·`principal_messages`·`school_events`·`submissions`·`messages`·`message_reports`·`user_blocks`, 직급 5종 enum·승인 상태 enum, `can_read_class`/`can_write_class`/`is_homeroom_of` 헬퍼, 전 테이블 RLS, Realtime publication
- [x] **Supabase 클라이언트 연결**: `@supabase/supabase-js` + `@react-native-async-storage/async-storage` + `react-native-url-polyfill`, `src/lib/supabase.ts`(웹 localStorage / 앱 AsyncStorage, `isSupabaseConfigured`), `src/state/AuthProvider.tsx`(세션·프로필·멤버십·직급·승인 상태·담당 반·`can_manage_timetable`)
- [x] **학생 가입·로그인·비밀번호 변경**: 학번(`20115`·`2-1-15`) → 내부 이메일 규칙, 실제 `signInWithPassword`/`signUp`/`updateUser`/`signOut`, 이메일 확인(Confirm email) 안내·실제 이메일 선택 입력
- [x] **가입 부트스트랩 `0003`**: `register_student`·`register_teacher`(학교 코드로 학교·반 해석, pending만 생성), `approve_student_membership`(소속+프로필 상태 원자 승인), 같은 반 친구 프로필 읽기 정책, 담임 승인 예외 트리거, 교사의 메시지 숨김 정책. pglast 24문장 구문 검증
- [x] **실데이터 읽기**: 공지·교장 말씀·학사일정(ContentProvider), 수행평가·시험범위(반 단위), 시간표 변경(TimetableProvider), 반 톡 메시지. 미연결·로그인 전에는 샘플 + `ConnectionBadge`로 구분
- [x] **실데이터 쓰기**: 반 톡 전송·신고·차단·관리자 숨김, 시간표 변경 등록/삭제, 교사용 공지·가정통신문·수행평가·시험범위·시간표 변경·교장 말씀 등록(FormPreview `onSubmit`), 학생/교사 승인, `set_timetable_manager`
- [x] **Realtime 구독**: `messages`(반별)·`notices`·`assessments`·`timetable_overrides` 새 글/변경 즉시 반영
- [x] **교사용 인증 게이트**: `/teacher`·`/admin`에서 이메일 로그인·교사 자가 가입, 승인 전·학생 계정·거절 상태 차단
- [ ] **Supabase 프로젝트에 `0002`·`0003`·`seed_donghae.sql` 적용** (SQL Editor에서 실행 필요 — 클라이언트 코드는 적용 전에도 미리보기로 안전)
- [ ] **RLS 스모크 테스트**: 승인 전 학생은 반 데이터 0행 / 담임은 담당 반만 쓰기 / 교과는 배정 반만 / 교감·교장은 전체 — 실제 Supabase(또는 로컬 PG)에서 확인
- [x] **교사 추가·승인**: 교사 자가 가입(pending) → **교장·교감이 `/admin`·`/teacher` 승인 탭에서 승인**
- [x] **담당 반 배정 UI (승인 후)**: `/admin` 메뉴·`/teacher` 승인 탭의 **담당 반 배정** 패널 — 교사·반·역할(담임/교과) 선택 → `memberships` insert, 역할 변경(담임↔교과)·해제. 담임은 반당 1명(이미 있으면 먼저 해제 안내), 담임 배정·해제 시 `classes.homeroom_teacher_id`와 `profiles.role`(담임↔교과)까지 동기화. 교장·교감이 아니면 조회만
- [x] **학생 가입·승인**: **학번(학년·반·번호)·이름·비밀번호**로 가입 → 담임/관리자 **승인 시에만** 해당 반 접근(승인 전 pending 대기 화면, 반 배정은 가입 시 학년·반으로)
- [x] **설정·지속 운영**: 비밀번호 변경(Auth), 학기·반 설정 UI는 기존 유지(저장은 후속)
- [ ] 기존 "관리자 코드" 데모 → **계정·역할 기반 권한**(`student` / `teacher` / `admin`)으로 교체(교사용 화면은 완료, 설정 탭 관리자 코드는 후속)
- [x] **시간표 관리자 편집(필수)**: Supabase `timetable_overrides` 저장·Realtime·`set_timetable_manager` 위임 — PC 웹·모바일 관리자 모드 공통 폼
- [x] 학교 공지 · 반 공지 · 수행평가 · 시험범위 CRUD(작성·조회) — 교사는 담당 반만 (RLS)
- [x] 교장 선생님 말씀 카드 등록 (관리자 폼)
- [x] **제출물 체크리스트 실연동**: 우리 반 수행평가·과제를 `submissions`와 연결(학생별 upsert, 낙관적 반영·실패 시 되돌림). 교사 제출 현황 표는 후속
- [ ] 제출물 사진 업로드 (카메라/갤러리) + 교사용 제출 현황
- [x] **가정통신문 조회 화면**: `우리 학교` 홈 섹션(최근 3건) → `/newsletters` 목록(대상 학년·NEW·첨부 수) → `/newsletters/:id` 상세(본문 문단·첨부 목록). 서버 `newsletters` RLS가 학년 대상을 거르고, 미리보기는 더미 3건
- [x] **가정통신문 인쇄 · 공식 원문 링크**: 교사 등록 폼 **"공식 홈 원문·인쇄 링크 (선택)"** 칸(`http://`·`https://`만, 스킴을 빼면 `https://` 보정) → 학생·학부모 상세 화면 상단 **`🖨️ 인쇄하기 / 공식 원문 다운로드`** 버튼(`Linking.openURL` — 앱은 기기 브라우저, 웹은 새 탭)으로 학교 공식 홈페이지 원문으로 이동. 저장은 `newsletters.source_url`(`0004_newsletter_source_url.sql` — CHECK로 http/https 강제, 기존 jsonb 값 이전 구문 포함)이며 **0004 미적용 서버에서는 자동으로 `attachments` jsonb `{kind:'source_link'}`에 저장·읽기**(`src/data/newsletterSource.ts`). 샘플 `nl-1`에 동해중 홈페이지 가정통신문 게시판 주소를 넣어 미리보기에서 버튼 확인 가능
- [ ] 공지 Q&A의 서버 저장 — 스키마에 Q&A 테이블이 없어 현재 기기 메모리 상태(질문은 후속 마이그레이션 필요)
- [ ] (선택) 방과후 시간표·안내, 학급 설문·투표 개설 및 집계

### 3-C. 알림 · 안전
- [ ] `expo-notifications` 푸시 (급식 07:30, 마감 D-1, 학사일정 D-3)
- [ ] **시간표 변경 알림**(오늘·내일 영향 교시만) · **새 가정통신문 알림**(내 학년 대상만)
- [ ] **알림 과다 방지**: 학교 전체 소식과 내 학년/반 대상을 분리하고 하루 1회 묶음 요약 + 긴급만 즉시
- [ ] 신고 접수 → 운영자 검토 → 삭제 처리
- [ ] 차단 목록 서버 저장 (기기 변경에도 유지)
- [ ] 개인정보처리방침 초안 작성

---

## Phase 4 — `.aab` 빌드 & 12명 × 14일 클로즈드 테스트 ⚪

> 이 단계는 **학생용 `동해온` 1개 앱**에만 해당한다. **교사용은 Play 심사 대상이 아니다** — PC 웹(정적 호스팅) + 모바일 웹/별도 APK로 배포해 두 번째 12명 × 14일 테스트를 피한다.

- [ ] `eas build -p android --profile production` → `.aab` 생성
- [ ] Google Play Console 앱 생성 (패키지 `com.sgh1101.classboard`)
- [ ] 스토어 등록정보: 앱 이름·설명·스크린샷·아이콘(512×512)·그래픽 이미지
- [ ] 개인정보처리방침 공개 URL 등록
- [ ] 데이터 안전(Data safety) 작성
- [ ] 콘텐츠 등급 설문 (만 12세 이상 예상)
- [ ] 내부 테스트 → **클로즈드 테스트 트랙** 업로드
- [ ] 테스터 **12명 모집** (반 친구 우선) + 이메일 등록
- [ ] **14일 연속 참여** 모니터링

| 항목 | 목표 | 현재 |
| --- | --- | --- |
| 테스터 수 | 12명 | 0명 |
| 연속 참여일 | 14일 | 0일 |
| 시작일 | — | — |

---

## Phase 5 — 프로덕션 심사 & 정식 출시 ⚪

- [ ] 14일 요건 충족 확인 후 **프로덕션 액세스 신청**
- [ ] 심사 피드백 대응 (UGC·개인정보·권한)
- [ ] 출시 노트 작성
- [ ] 정식 출시 🎉
- [ ] 출시 후: 오류 모니터링, 학기별 업데이트 계획

---

## 🧭 결정 기록 (왜 이렇게 했는지)

| 날짜 | 결정 | 이유 |
| --- | --- | --- |
| 2026-12-06 | 자유 채팅 대신 **공지 Q&A** | UGC 심사 난이도↓, 12명×14일 테스트를 한 번에 통과하기 위해 |
| 2026-12-06 | **Expo + TypeScript** | 에이전트가 코드로 협업하기 쉽고, EAS로 `.aab` 빌드가 단순 |
| 2026-12-06 | `targetSdkVersion: 36` 즉시 설정 | Play 신규 앱 요구 사항, 나중에 올리면 재빌드·재심사 |
| 2026-12-06 | **반 톡 탭 추가**(공지 Q&A만 두던 결정을 넓힘) | 회장님 지시 "단톡 기능 탭에 둬". 자유 채팅의 심사 위험은 **신고·차단·관리자 삭제를 1급 기능으로 두고** 메시지 단위로 즉시 처리되게 해 완화 |
| 2026-12-06 | 디자인 토큰을 `src/theme.ts`로 단일화 | 여러 에이전트가 화면을 나눠 만들어도 톤이 깨지지 않게 |
| 2026-12-06 | **교장 선생님 말씀은 등록된 말씀이 있을 때만 노출**(없으면 섹션·빈 카드 없이 숨김) | 말씀을 등록하지 않은 주에 빈 유리 카드가 남으면 홈이 미완성처럼 보인다 — 회장님 지시(#47296) |
| 2026-12-06 | 샘플 데이터는 전부 더미 | 실제 학생 개인정보 커밋 금지 원칙 |
| 2026-12-06 | 저장소 **공개(public)** | 여러 에이전트가 별도 권한 없이 읽고 협업할 수 있게 (비밀키·개인정보는 커밋 금지) |
| 2026-12-06 | **시간표 = NEIS `misTimetable` + 관리자 수정 레이어** | 중학교도 공식 API가 있음(확인). 다만 보강·결강 같은 당일 변경은 늦게 반영되거나 누락되므로 관리자 오버라이드가 필요 |
| 2026-12-06 | 공지·가정통신문은 **관리자 승인 후 게시**(자동 수집은 초안) | 저작권·오탐·개인정보 최소화, UGC 심사 부담↓ |
| 2026-12-06 | 알림은 **대상 필터 + 묶음 요약** | 교육청·학교 앱의 알림 과다 불만(중요 알림을 못 봄) 사례를 반복하지 않기 위해 |
| 2026-12-06 | 화면 범위를 **시간표·급식·공지·가정통신문·학사일정·수행평가·시험범위·제출물**로 확정 | 회장님 지시 "시간표랑 여기서 다 해결되게" — 다른 앱을 켜지 않는 올인원 |
| 2026-12-06 | 디자인 기준을 **A안(iOS 시스템 UI + 다크 모드 자동)**으로 확정 | apple.com 마케팅 톤과 iOS 시스템 톤을 섞으면 어중간해짐. 서로 다른 에이전트가 만드는 화면일수록 시스템 토큰·대비 규칙이 안전 |
| 2026-12-06 | **학생용 `동해온` · 교사용 `동해온 교사용` 앱 분리, 백엔드(Supabase)만 공유** | 회장님 "따로 앱 하는거지" — 배포·심사·권한이 다르고, 교사는 교무실 PC에서 작업한다. 같은 컴포넌트·토큰은 공유해 중복은 줄인다 |
| 2026-12-06 | 교사용은 **Play 정식 출시 대신 PC 웹 + 모바일 웹/APK** | 두 번째 앱의 **12명 × 14일 테스트 부담 회피**, 교사 수가 적어 스토어 노출이 필요 없다 |
| 2026-12-06 | 백엔드는 **Supabase Auth + Postgres + RLS + Realtime** | 교사 PC 웹과 학생 앱이 같은 DB를 실시간 동기화. 반 단위 접근 통제를 **서버(RLS)에 강제**해 앱을 믿지 않아도 되게 한다 |
| 2026-12-06 | **직급 5종**(`principal`·`vice_principal`·`homeroom_teacher`·`subject_teacher`·`student`) + 승인 상태 3종으로 권한을 나눈다 | 교사도 다 같은 권한이 아니다 — 교장·교감은 학교 전체·교사 승인, 담임은 담당 반 학생 승인, 교과는 배정 반 수업 자료까지. 앱이 아니라 **RLS가 강제**해 화면을 우회해도 막힌다 (회장님 지시 #47296) |
| 2026-12-06 | **Vercel 3화면 배포** — 학생 웹뷰(`/`) · 교사 모바일(`/teacher`) · 교사 PC 대시보드(`/admin`, 2단) | 선생님은 교무실 PC에서, 학생은 앱에서 같은 데이터를 본다. 교사용은 스토어 심사 없이 웹으로 배포 (회장님 지시 #47296) |
| 2026-12-06 | 학생은 **학번·이름·비밀번호 가입 + 교사 승인**, 교사는 **최고 관리자 승인** | 미성년 학생 데이터 — 승인 전에는 반 데이터에 접근할 수 없게 하고, 교사 계정은 관리자가 통제 |
| 2026-12-06 | **TV 보드는 로그인한 교사 세션 기준**, 정규 시간표는 **NEIS만** 채운다 | `anon`에게 표를 열면 학급·교사 시간표가 인터넷에 공개된다. 키오스크는 교사 계정으로 로그인해 두고, NEIS 키가 없을 때는 샘플 시간표를 실제 반에 붙이지 않고 **오늘 변경만** 보여 준다(교무실 TV 오해 방지) |
| 2026-12-06 | **일과 시각·교시 수는 학교 실측값을 단일 소스로** (`src/data/bellSchedule.ts`) | 5~7교시가 10분 늦고 7교시를 모든 요일에 표시해 "수업 중/쉬는 시간"이 틀렸다. 학사일정 표의 요일 표기도 틀린 곳이 있어 날짜에서 계산하고, 교사 확인 전 값은 화면에 그 사실을 적는다 |
| 2026-12-06 | 담임 배정은 **반당 1명**, 기존 담임은 자동 교체하지 않는다 | 조용히 남의 담임 권한을 회수하면 급식·학생 승인 권한이 예고 없이 사라진다. 먼저 해제하도록 안내해 관리자가 의식적으로 바꾸게 한다 |

---

## ⚠️ 알려진 이슈 / 주의

- **반 톡 권한 구멍은 `0011_message_identity_guard.sql`(구 `0010`)로 막혀 있습니다.** 작성자가 `class_id`·`author_id`·`room_id`를 바꿔 다른 반에 글을 넣거나, 숨긴 글을 되돌리지 못합니다. 숨김은 담당 교사·학교 관리자만. **실DB 적용 완료.** 앱은 서버에 로그인한 학생·학부모에게 삭제 버튼을 보여 주지 않고, 로그아웃 미리보기에서만 데모 토글이 남습니다.
- **TV 보드는 교사로 로그인하면 실데이터로 바뀝니다**(`useBoardData`). `classes`·`profiles`(승인된 교사)·`timetable_overrides`(그날 변경)를 읽고 `timetable_overrides` Realtime으로 즉시 갱신합니다. **정규 주간 시간표는 Supabase에 없어 NEIS `misTimetable` 키가 있을 때만 채워지고**, 키가 없으면 변경만 표시 + "정규 시간표 미연결(NEIS 키 필요)" 안내가 나갑니다. 로그인 전(키오스크)에는 `anon` 권한이 없어 RLS상 서버 값을 못 읽으므로 미리보기로 돌아갑니다 — TV에 실데이터를 띄우려면 교사 계정으로 로그인한 브라우저를 띄워 두세요. 주말에는 "다음 수업일(월요일)" 시간표를 `다음 수업일` 배지와 함께 보여 줍니다.
- 보드는 **1440×900·1920×1080에서 스크롤 없이** 보이도록 줄 높이를 화면 높이에 맞춰 계산합니다. 1280×800 노트북에서는 현관 보드가 3줄이 되어 세로 스크롤이 생깁니다(TV 기준 아님).
- **실DB(`cvkugxeetvllepddvlqi`)에는 `0001`~`0009` + `seed_donghae.sql`이 적용되어 있습니다**(2026-12-06 22:05 KST 확인). 테이블 23개·RPC 27개, 새 테이블 8종은 모두 RLS 켜짐·정책 있음, `anon`은 새 테이블 포함 전부 권한 없음(42501).
- **`0010_newsletter_teacher_select.sql`은 실DB 적용 완료입니다** — 0001 `newsletters_select`가 `profiles.grade`로 학년을 비교해 교사(grade null)는 학년 대상 통신문을 못 읽던 문제를 고쳐, 승인된 교사에게 학교 가정통신문 전체 읽기를 허용하는 **추가** 정책입니다. 적용 전에도 앱은 동작하며, 담임 화면의 회신 현황은 학교 전체 대상 통신문만 집계됩니다. 학부모 학년 비교 정책은 다음 라운드 후보입니다.
- **`0006`~`0008`이 만든 테이블에는 GRANT가 빠져 있었습니다** — 0001이 테이블 이름을 하나씩 적어 권한을 준 탓에, RLS 정책은 있어도 `authenticated`가 테이블에 접근하지 못해 `42501 permission denied`가 났습니다(로그인 학생의 가정통신문 동의/제출 저장이 실패). `0009_grant_authenticated_on_new_tables.sql`로 8개 테이블에 `select·insert·update·delete`를 주어 해결했습니다. **앞으로 테이블을 새로 만드는 마이그레이션은 GRANT도 함께 넣어야 합니다.**
- **Confirm email(이메일 확인) 설정**: 켜져 있으면 학번 내부 이메일(`@donghaeon.local`)로는 확인 메일을 받을 수 없어 로그인할 수 없습니다. 학생에게 실제 이메일을 받거나 Supabase Auth에서 Confirm email을 끄세요. 가입 화면에는 실제 이메일(선택) 칸과 안내가 있습니다. Authentication → URL Configuration의 **Site URL**도 `https://donghaeon.vercel.app`로 맞춰야 확인 링크가 우리 앱으로 돌아옵니다.
- **공지 Q&A**는 스키마에 테이블이 없어 여전히 기기 메모리 상태입니다. 반 톡은 서버 저장·실시간·신고·차단이 동작합니다.
- **제출 체크리스트**는 서버 모드에서 `submissions`에 저장됩니다(학생 본인 행만). 서버에 등록된 수행평가·과제가 없으면 빈 상태로 보이고, 미리보기에서는 샘플 4건을 기기 메모리에서만 토글합니다.
- **가정통신문**은 교사 저장분을 학생 앱 `우리 학교` → `/newsletters` → 상세에서 읽습니다. 첨부파일 실제 미리보기는 아직 없고 파일 정보만 보여 줍니다.
- **가정통신문 공식 원문 링크**는 `newsletters.source_url`(0004)에 저장합니다. **0004를 아직 적용하지 않은 Supabase 프로젝트에서도 기능이 죽지 않도록**, 컬럼이 없으면 생성할 때 `attachments` jsonb의 `{kind:'source_link', label, url}` 한 칸에 대신 넣고 읽을 때 `source_url` → `attachments` 순서로 봅니다. 그 상태에는 서버 SQL로 주소를 직접 고치기 어렵고(앱을 거쳐야 함) 0004 적용 후 새 글부터 정식 컬럼에 들어갑니다 — 0004의 마지막 구문이 기존 jsonb 값을 컬럼으로 옮겨 줍니다.
- **담당 반 배정은 `/admin`·`/teacher`(승인 탭)에서 교장·교감이 합니다.** `memberships` insert/update/delete 정책이 학교 관리자만 허용하므로 담임·교과에게는 조회만 보입니다. 담임 배정은 `classes.homeroom_teacher_id`·`profiles.role`을 함께 고치는데, 이 보조 쓰기가 RLS로 막히면 배정 자체는 남고 직급만 그대로일 수 있습니다(오류를 화면에 표시).
- **시간표 관리자 권한 화면의 선생님 목록**은 RLS상 학교 전체 프로필을 볼 수 있는 교장·교감에게만 완전히 보입니다. 담임·교과는 공유 반 선생님만 보입니다.
- **시간표 변경은 반 단위**이며, 학생 앱 `TimetableProvider`는 로그인한 학생의 담당 반에 저장합니다. 교사가 다른 반 시간표를 바꾸는 것은 교사용 ‘시간표 변경’ 폼이 담당 반 기준으로 처리합니다.
- **NEIS 어댑터는 인증키가 없으면 실과목을 채우지 않습니다.** 로그인 전 미리보기만 샘플 2학년 1반을 보여 주고, 로그인한 학생은 자기 학년·반으로만 요청합니다. 키가 없거나 모의 응답이면 과목표를 비우고 교시 시각과 선생님 변경만 보여 줍니다. `.env`의 `EXPO_PUBLIC_NEIS_API_KEY`·`EXPO_PUBLIC_NEIS_OFFICE_CODE`·`EXPO_PUBLIC_NEIS_SCHOOL_CODE`가 있으면 `/hub/misTimetable`을 호출합니다. 인증키는 공개 번들에 들어가므로 유출에 주의합니다.
- **시간표 변경은 로그인한 반에서 서버에 저장**됩니다(`timetable_overrides`, 내 `class_id`만 조회). 로그인 전 미리보기는 샘플 4건을 메모리에만 둡니다.
- **날짜별 교시 수(`dayOverrides`)는 로그인 전 미리보기에서만 샘플**입니다(`sampleDayPeriodOverrides`). 로그인 뒤에는 요일 기본 교시(월·수·금 6, 화·목 7, `bellSchedule.ts`)만 쓰고 샘플 시험일 교시 수를 붙이지 않습니다. 교사가 고치는 `day_period_overrides` 테이블과 `/admin` 편집은 후속입니다.
- **교시 시각은 `src/data/bellSchedule.ts` 한 곳**에서만 고칩니다(학생 앱·TV 보드·NEIS 어댑터 기본값이 함께 움직입니다). 학기 초 학교가 시각을 바꾸면 이 파일만 수정하세요.
- 로그인 전 학사일정·급식 카드는 **샘플·스냅샷**입니다. **급식은 학교 홈페이지 공개 식단 스냅샷**(2026-12-01~2027-01-06, 25일)을 쓰고, NEIS 키가 있으면 실시간으로 바뀝니다.
- **반 톡** 메시지·차단·신고는 로그인한 반에 한해 서버에 저장됩니다. 로그인 상태에서는 교사 단톡·임원·동아리·1:1 샘플 방을 보여 주지 않고 보내기도 막습니다. 그 방들은 로그아웃 미리보기에만 남습니다. 삭제 버튼은 승인된 교사만 보고, 학생의 반·작성자 변경은 `0011`이 막습니다(실DB 적용 완료).
- **`0012_class_list_scope.sql`(실DB 적용 완료)** — 반 목록은 학교 관리자면 전체, 그 외에는 승인된 소속 반만 읽습니다. 승인 전 계정은 반 목록을 보지 못하고, 학생 소속 신청은 자기 학교의 신청 반(requested_class_id)으로 제한됩니다. 적용 중 `school_id` 모호성(42702)으로 한 번 실패해 `memberships.school_id`로 고쳤습니다.
- **다중 단톡방·선생님 1:1 개인톡·근무시간은 서버(0007)에 연결되었습니다**(2026-12-06 22시). 반 톡은 기존 `messages.class_id`, 교사·임원·동아리 방은 `chat_rooms`+`chat_room_members`+`messages.room_id`, 개인톡은 `direct_messages`를 씁니다(`src/data/useRoomChat.ts`). 서버 모드에서 내가 참여한 방이 없으면 샘플 방을 그대로 보여 주고, 개인톡 상대는 우리 반 담임·이미 대화한 선생님만 나옵니다(학생은 같은 반 프로필만 읽을 수 있어 다른 반 선생님 목록은 노출하지 않음).
- **선생님 개인톡 상담 시간은 `teacher_office_hours`에 저장**됩니다(기본 08:30~16:30). 선생님이 `/teacher` 홈·설정에서 바꾸면 학생·학부모 개인톡에 바로 적용되고, 미로그인·서버 미적용에서는 기기 저장(`donghaeon.officeHours.v1`)으로 동작합니다. 근무시간 외 자동 안내 문구는 확정 문장 그대로입니다.
- **학부모 가입은 0007 적용 전까지 Auth 계정만** 만들어지고 프로필·소속은 만들어지지 않습니다(앱이 "0007 적용 후 다시 로그인" 안내). 미리보기(설정 → 보기 화면)에서는 학부모 화면을 바로 볼 수 있습니다.
- **계정 탈퇴는 접수만** 합니다(기기 저장 + 로그인 상태면 0008 RPC). 실제 Auth 계정 삭제는 service_role이 필요한 운영 절차로 남겨 두었습니다 — 앱이 되돌릴 수 없는 삭제를 직접 실행하지 않습니다.
- **개인정보처리방침 문구는 초안**입니다. 실제 학교 운영 전에 개인정보 보호책임자·문의처·보관 기간을 학교가 확인해야 하고, Play 스토어에는 공개 주소(`/privacy`)를 등록해야 합니다.
- 제출 체크리스트는 **앱을 끄면 초기화**됩니다. (Phase 2에서 AsyncStorage)
- **공지·가정통신문의 새 필드는 교사 등록 폼에서 입력합니다**(2026-12-06 22시). 공지 폼에 **대상 학년 다중 선택(전체/1·2·3학년)·신청 마감일·신청 방법**, 가정통신문 폼에 **대상 학년 다중 선택·회신 필요 여부(없음/동의/제출)·회신 마감일**이 생겼고 `supabaseRepo`가 `notices.target_grades`·`apply_deadline`·`apply_method`, `newsletters.target_grades`·`requires_response`·`response_kind`·`response_deadline`으로 저장합니다. 다중 선택 값은 `'1학년,2학년'`처럼 폼에 담았다가 `[1,2]`로 변환합니다. 0006 제약상 '회신 없음'이면 종류·기한을 `null`로 보냅니다.
- **가정통신문 회신 현황 카드**가 `/teacher` 홈·`/admin` 대시보드에 있습니다 — 회신 필요 통신문별 **제출 n명 / 미제출 n명 / 대상 n명**. 분모는 내가 볼 수 있는 승인 학생(담임=담당 반, 교장·교감=학교 전체) 중 대상 학년이며, 앱 체크는 학생의 자기 기록이라 실제 서류 수합은 학교가 확인해야 합니다.
- **0005·0006 미적용 서버에서도 등록이 죽지 않습니다** — `createNotice`·`createNewsletter`가 새 컬럼 → 원문 링크 → 최소 컬럼 순으로 시도하고 '없는 컬럼' 오류에서만 내려갑니다. 미적용이면 공지는 학년·마감이 `null`(전 학년·마감 없음), 통신문 동의/제출은 기기 저장만으로 유지됩니다.
- **P4~P7의 데이터 한계**: 방학 과제는 학급 실제 공지가 아닌 예시이고, `/guide`는 2026학년도 공개 자료(대표번호·교실 배치도·상벌점) 기준입니다. 개인 이름·개인 번호는 넣지 않았습니다.
- **급식 스냅샷은 달이 바뀌면 갱신해야 합니다** — `src/data/mealSnapshot.ts`의 마지막 날짜(2027-01-06) 이후는 화면에 "등록된 식단이 없어요"로 나옵니다. NEIS 인증키를 넣으면 실시간으로 바뀝니다.
- 학사일정은 **샘플**입니다. 날짜가 실제 학사와 다를 수 있습니다.
- 스플래시 화면은 기본 흰 화면입니다. 로고는 Phase 2에서 `expo-splash-screen` 플러그인으로 추가.
- EAS `projectId` 미연결 상태 — `eas build` 전에 `eas build:configure` 필요.
- 학교 홈페이지의 **학년·반 게시판은 로그인(회원) 필요** — 비회원 열람 불가라 자동 수집 대상이 아니다. 학년/반 공지는 관리자(교사·반장) 직접 입력으로 채운다.
- 교육청 공식 앱이 이미 공지·가정통신문·급식·학사일정을 제공한다 → 우리 차별점은 ①**시간표(공식 앱 미제공)** ②**반 단위 수행평가·시험범위·제출물** ③**대상 필터 알림**. 이 셋이 빠지면 앱을 쓸 이유가 약해진다.
- 공지 상세 화면은 본문·샘플 첨부 목록·공유 UI까지 구현. 저장소에 실제 PDF/HWP 파일이 없어 **파일 미리보기·PDF 인쇄는 후속 연동 필요**.
- Q&A 작성·수정·삭제는 현재 앱 실행 중 메모리에서만 유지되며, 앱 재시작 후 보존·서버 저장은 아직 연결되지 않았다.
- 의존성 동기화 시 moderate 취약점 3건이 보고되었다. audit 자동 수정은 적용하지 않았으며 Expo SDK 58·`targetSdkVersion: 36`을 유지했다.

---

## 📝 작업 로그

| 날짜 | 에이전트 | 내용 | Phase |
| --- | --- | --- | --- |
| 2026-12-06 | 치즈 | 저장소 초기 세팅: README·AGENTS·PROGRESS·Expo TS 골격·3탭 UI | Phase 1 |
| 2026-12-06 | 치즈 | 검증: `tsc --noEmit` 통과 · `expo-doctor` 20/20 · Android 번들 export 성공 | Phase 1 |
| 2026-12-06 | 치즈 | 허브 단톡방(`room:r3f1ad834e4` `#1173`)에 기획·진행상황 공유, 저장소 생성 대기 상태로 정정 | Phase 1 |
| 2026-12-06 | 치즈 | 공개 저장소 대비 샘플 학교 정보 일반화(한빛중학교 · 2학년 1반 · 가상 지역) 및 공개 전 커밋 히스토리 정리, `tsc --noEmit` 0건 | Phase 1 |
| 2026-12-06 | 치즈 | 부산 지역 중학교 홈페이지 공개 구조 조사(게시판·가정통신문 첨부·급식 알레르기·학사일정·학년 게시판 접근성) → 시간표 포함 올인원 기능 명세를 Phase 2·3에 반영 | Phase 2·3 |
| 2026-12-06 | 치즈 | 공개 저장소 `Sgh1101/Donghae.ms.kr`에 `main` 푸시 완료(`18128cd`), README·AGENTS·PROGRESS의 저장소 링크 갱신 | Phase 1 |
| 2026-12-06 | 치즈 | Apple HIG v2 적용(`feat/apple-hig-v2`): 토큰 v2(`#F2F2F7`·다크 팔레트·`useColors()`·텍스트/터치 토큰), 컴포넌트 6종 교체(알약 대비 4.5:1·inset 구분선·눌림 하이라이트), 탭바 safe-area, 44pt 터치, 입력창 `minHeight`, 여백선 16pt 통일, `expo-system-ui`·`userInterfaceStyle: automatic` (#1) | Phase 1·2 |
| 2026-12-06 | 치즈 | 시간표 화면(`feat/timetable-screen`): `시간표` 탭·오늘 카드·요일별 목록·주간 그리드·상세 시트, `TimetableProvider`(임시시간표 상태), `utils/timetable.ts` 관리자>NEIS 병합, 설정 탭 변경 등록/삭제 | Phase 2 |
| 2026-12-06 | 치즈 | 앱 이름 `동해온 (Donghae On)` 반영 · `반 톡` 탭(말풍선·고정 공지·신고/차단/관리자 삭제) · D-day 알약·진행바 대비 보정 (#3) | Phase 2 |
| 2026-12-06 | 치즈 | Liquid Glass 전면 리디자인(`feat/liquid-glass-tabbar`): 플로팅 알약 탭바(선택 캡슐) · 앰비언트 그라데이션 배경 · 유리 카드/세그먼트/배너/입력창 · 블루 그라데이션 말풍선 · `expo-blur`·`expo-linear-gradient` 도입 · 키보드/탭바 간격 | Phase 2 |
| 2026-12-06 | 치즈 | `반 톡` 카톡 단톡방 스타일 리팩토링(`feat/kakao-style-chat-ui`): `⋯` 제거 → 말풍선 롱프레스·접근성 액션, 연속 메시지 그룹핑·같은 분 마지막에만 시각, 안 읽음 수+`오전 8:06` 2줄 스택, ❤️ 반응 알약·@멘션 강조, 날짜 캡슐 알약, 1줄 44pt 입력창·검색 아이콘 | Phase 2 |
| 2026-12-06 | 치즈 | 샘플 학교를 `동해중학교 · 부산광역시 동래구`로 변경(학년·반·인물은 기존 더미 유지) — 공개 저장소 개인정보 기준 준수 | Phase 1 |
| 2026-12-06 | 큐 | 공지 상세·Q&A CRUD를 HIG v2 `6fed8d5` 기준으로 구현; `f44a5ff` 기준 TypeScript·Expo Doctor 20/20·Android export·diff check 통과. 현재 `f5bf971`에 로컬 재통합 중, 미커밋·미푸시·미PR | Phase 2 |
| 2026-12-06 | 큐 | `f5bf971`에 동해온 5탭과 로컬 공지 상세/Q&A CRUD 통합; 단일 root `NavigationContainer` 유지, 신고 안내를 로컬 데모로 명시. TypeScript·Expo Doctor 20/20·Android export·`git diff --check` 통과. 미커밋·미푸시·미PR | Phase 2 |
| 2026-12-06 | 큐 | `1500e34`에 공지 상세·Q&A CRUD 통합, Liquid Glass `Screen`/`Card`·테마 토큰 적용 및 카드 여백 조정; `npm install`, TypeScript, Expo Doctor 20/20, Android export, conflict/diff checks 통과. SDK 58·targetSdk 36 유지; 로컬 전용 | Phase 2 |
| 2026-12-06 | 큐 | `8a42463` 반영 후 공지 상세·Q&A CRUD 재통합; 최신 반 톡 롱프레스·그룹핑·반응·멘션 UI 보존. `npm install --no-audit`, `npx tsc --noEmit`, Expo Doctor 20/20, Android export(2.5 MB), conflict/diff 및 SDK 58·targetSdk 36 확인 통과; PR 준비(병합 없음) | Phase 2 |
| 2026-12-06 | 큐 | 공지 상세·Q&A CRUD PR #9 생성 (`https://github.com/Sgh1101/Donghae.ms.kr/pull/9`); `feat/notice-detail-qna-crud` · `8d62729` 기준, 문서 후속 갱신 커밋 예정, 병합 없음 | Phase 2 |
| 2026-12-06 | 큐 | `origin/main` PR #5 커밋 `df4f7af`를 `feat/notice-detail-qna-crud`에 병합; `PROGRESS.md` 충돌 해결, 최신 공통 컴포넌트·ChatScreen 스타일 통합. `npx tsc --noEmit`, Expo Doctor 20/20, Android export(2.5 MB) 통과; 기존 PR #9 갱신 예정, 병합 없음 | Phase 2 |
| 2026-12-06 | 키링 | 공통 컴포넌트 및 테마 구현 (feat(components)): EmptyState · LoadingSkeleton · ErrorState · BoardList + components/index.ts, Apple HIG v2 theme tokens (라이트·다크, useColors(), 44pt 터치) (#5) | Phase 2 |
| 2026-12-06 | 치즈 | `반 톡` 다크모드 입력창에서 전송 버튼이 오른쪽으로 밀려 잘리던 문제 수정: 입력 유리 알약·`TextInput`에 `minWidth: 0` · `flex: 1`, 전송 버튼에 `flexShrink: 0` — 390px에서 알약 312pt + 간격 8 + 버튼 38×38이 정확히 들어오는 것을 라이트/다크 웹 스크린샷으로 확인 | Phase 2 |
| 2026-12-06 | 치즈 | **Supabase 스키마·RLS 초석**(`supabase/migrations/0001_initial_schema.sql`): 15개 테이블·직급 5종(교장·교감·담임·교과·학생)·승인 3종, `is_school_admin`/`teaches_class`/`is_homeroom_of`/`can_read_class`/`can_write_class` 헬퍼, 승인 전 학생은 본인 프로필·멤버십만 보이는 RLS, `guard_profile_privileges` 트리거로 학생의 role 승격 차단, Realtime publication(messages·notices·assessments·timetable_overrides). PostgreSQL 18 파서(pglast)로 123개 문장 구문 검증 | Phase 3 |
| 2026-12-06 | 치즈 | **Vercel 3화면 배포 스펙**: `vercel.json`(SPA rewrite·immutable 캐시)·`docs/deploy-vercel.md`(학생 `/` · 교사 모바일 `/teacher` · 교사 PC `/admin` 2단, 직급별 접근표, 환경 변수). 실제 배포는 은찬 님 Vercel 로그인 필요 | Phase 2·3 |
| 2026-12-06 | 치즈 | 교장 선생님 말씀 섹션 **조건부 렌더링**: `principalMessage`를 `PrincipalMessage | null`로 바꾸고, 값이 없으면 섹션 제목·카드·안내 문구 없이 통째로 숨김(회장님 지시 "교장쌤 말씀은 있을때만 뜨는걸로") | Phase 2 |
| 2026-12-06 | 치즈 | **PR #9 리뷰·머지**: `feat/notice-detail-qna-crud`를 최신 `main`(`8b5c370`)과 병합(충돌은 `PROGRESS.md` 1개), `@react-navigation/native-stack`이 `package.json`에 빠져 `tsc`가 실패하던 문제 보정(`^7.21.1` 추가·`npm install`), `npx tsc --noEmit` 0건 · Expo Doctor 20/20 · Android export 2.5MB 확인. 웹 export 후 390×844@3x(iPhone 14 안전영역) 헤드리스 Chrome으로 공지 상세·첨부·질문 작성 화면 캡처 | Phase 2 |
| 2026-12-06 | 치즈 | **PR #11 리뷰·머지**: `feat/student-account-flows`를 최신 `main`(PR #13, `20bb0f3`)과 병합(충돌 `PROGRESS.md` 1건), `npx tsc --noEmit` 0건 · Expo Doctor 20/20 · Android/Web export 통과 확인 후 `main` 반영 |
| 2026-12-06 | 치즈 | **NEIS 어댑터**(`src/data/neisAdapter.ts`): 중학교 `misTimetable`·`mealServiceDietInfo`·`SchoolSchedule` 파싱, `INFO-200`(데이터 없음)과 오류 구분, 알레르기 번호 추출, 인증키 없으면 샘플 fallback, `TimetableProvider`가 주간 정규 시간표로 연결 |
| 2026-12-06 | 치즈 | **교사용 `/teacher`·`/admin` 화면**: 직급 4종 권한 배지·전환 미리보기, 등록 폼 미리보기(공지·가정통신문·수행평가·시험범위·시간표 변경·교장 말씀), 학생·교사 승인 대기 목록, PC 1280px 이상 2단/좁은 화면 1단 — 헤드리스 Chrome 390×844·1440×900·1024×900 캡처로 검수 |
| 2026-12-06 | 치즈 | **교사용 PC 웹 + 앱 양쪽 작성 지원 스펙 추가**: 학생용 `동해온` / 교사용 `동해온 교사용`(PC 웹 대시보드 + 모바일 관리자 모드) **앱 단위 분리·백엔드만 공유**, 교사 추가·승인·담당 반/과목, 학생 학번·비번 가입·승인, 학기/반 설정, Supabase(Auth·Postgres·RLS·Realtime) 영구 운영 — `PROGRESS.md` Phase 2-B / 3-B / 4 반영 | Phase 2·3 |
| 2026-12-06 | 큐 | `feat/student-account-flows`: 학생 가입·로그인·승인 대기·내 정보/비밀번호 설정 화면 미리보기와 설정 탭 내비게이션 추가; 입력값 미저장·서버 미연결을 화면에 고지. `tsc`, Expo Doctor 20/20, Web/Android export 통과 | Phase 2-B |
| 2026-12-06 | 치즈 | **시간표 관리자 권한 + TV 보드 2종**(`feat/timetable-manager-and-tv-boards`): `0002_timetable_manager_role.sql`(`can_manage_timetable`·`set_timetable_manager`·RLS, pglast 22문장 통과), `/board/teachers`(교사 9명 × 1~7교시·변경 강조·변경 요약), `/board/classes`(학년 필터·반별 카드 7개), `/admin`·`/teacher` 권한 위임 UI와 보드 바로가기. `tsc` 0건 · Expo Doctor 20/20 · Android/Web export · 헤드리스 Chrome 1440×900 스크린샷 검수 | Phase 2·3 |
| 2026-12-06 | 치즈 | **Supabase 실제 Auth·DB·Realtime 연동**(`feat/supabase-auth-db-realtime`): `@supabase/supabase-js`·AsyncStorage·URL polyfill, `src/lib/supabase.ts`(설정 감지·세션 저장·학번 이메일·오류 한국어화), `AuthProvider`(세션·프로필·멤버십·직급·승인·담당 반), 학생 가입/로그인/비번 변경 실동작, 교사 게이트·자가 가입, `ContentProvider`(공지·교장 말씀·수행평가·시험범위), `TimetableProvider` 서버 저장, 반 톡 메시지/신고/차단/숨김 + Realtime(messages·notices·assessments·timetable_overrides), 교사 폼 6종 실제 저장, 승인 관리·시간표 관리자 위임 실동작, `0003_auth_bootstrap_and_approvals.sql`(가입·승인 RPC·반 친구 프로필·트리거 예외) + `seed_donghae.sql`. `tsc` 0건 · Expo Doctor 20/20 · Web/Android export 통과 | Phase 3-B |
| 2026-12-06 | 치즈 | **클로드 안내 문서 세팅**(`docs/claude-feedback-guide`): `docs/FEEDBACK.md`(외부 피드백·조언 기록 — 반영 대기 / 반영 완료 / 보류 3구역 + 작성 규칙) · `CLAUDE.md`(AGENTS.md 연결) · `AGENTS.md`에 피드백 문서 1줄 안내 | Phase 1 |
| 2026-12-06 | 치즈 | **담당 반 배정·TV 보드 실데이터·가정통신문·제출물**(`feat/membership-board-newsletters`): `/admin` 메뉴·`/teacher` 승인 탭 **담당 반 배정** 패널(`memberships` insert/역할 변경/해제, 담임 중복 방지, `classes.homeroom_teacher_id`·`profiles.role` 동기화), TV 보드 `useBoardData`(classes·profiles·timetable_overrides + Realtime, NEIS 키 없으면 변경만·안내, 로그인 전 미리보기), 학생 `가정통신문` 섹션·`/newsletters` 목록·`/newsletters/:id` 상세, `submissions` 제출 체크 upsert. `tsc` 0건 · Expo Doctor 20/20 · Web/Android export · 헤드리스 Chrome 스크린샷(1440×900 보드·대시보드, 390×844 가정통신문·체크리스트) | Phase 3-B |
| 2026-12-06 | 치즈 | **가정통신문 인쇄·공식 원문 링크**(`feat/newsletter-source-print-link`): 교사 등록 폼 "공식 홈 원문·인쇄 링크 (선택)"(선택 칸·URL 키보드·http/https 검사), 상세 화면 `🖨️ 인쇄하기 / 공식 원문 다운로드` 버튼(`Linking.openURL`), `newsletters.source_url` 마이그레이션 `0004`(CHECK로 http/https 강제, 기존 jsonb 값 이전) + 0004 미적용 시 `attachments` `{kind:'source_link'}` 폴백, 샘플 `nl-1`에 동해중 게시판 주소. `tsc` 0건 · Expo Doctor 20/20 · Web/Android export · pglast 5문장 구문 검증 · 스크린샷(390×844 상세, 1440×1200 교사 폼) | Phase 3-B |
| 2026-12-06 | 치즈 | **P1 실제 일과 시각·화목 7교시·오늘 몇 교시까지**(`feat/timetable-actual-bell-times`): `bellSchedule.ts` 단일 소스(담임시간 08:30–08:50·점심 12:30–13:20·5~7교시 13:20/14:15/15:10·7교시는 화·목만), `DayPeriodOverride`·`resolveDayPlan()`으로 날짜별 교시 수(12/9~11 기말고사 4교시, 12/29 학예제 3교시, 1/6 종업식) 계산, `DayPlanBanner`·`TodayCard` 상태 세분(조회/수업 중/쉬는 시간/점심/하교 완료)과 종료 시각 카운트다운, 주간 그리드 7교시 화·목 한정·단축일 표시, `SchoolScreen` 오늘 요약 카드, TV 보드 2종 교시 헤더 동일 기준(요일별 6·7교시), 보이 NEIS 어댑터 초안 대조(`misTimetable`·`AY`) — `tsc` 0건 · Expo Doctor 18/18 · Web/Android export · 390×844·1440×900 스크린샷 | Phase 2 |
| 2026-12-06 | 치즈 | **P2 서식·출결 도우미**(`feat/forms-attendance`): `/forms`(서식 6종 공식 원문 링크 · 위임장 포함 안내 · HWP 미리보기 불가 안내), `schoolForms.ts` 마감 계산기(신청서 D-3·결과보고서 D+10·시험 기간/평가 후 3일 제한·가장 빠른 신청 가능일), 제출 체크 기기 저장, `우리 학교` 진입 카드. `tsc` 0건 · Expo Doctor 20/20 · Web/Android export · 390×844 스크린샷 | Phase 2 |
| 2026-12-06 | 치즈 | **P3 급식 주간·월간 + 알레르기 개인화**(`feat/meals-weekly-allergy`): `/meals`(이번 주·다음 주·월간, 주말 '다음 급식일' 안내, 하루 카드), 내 알레르기 ①~⑲ 선택 시트·기기 저장·접시별 ⚠ 배지, `allergens.ts`·`mealSnapshot.ts`(학교 공개 식단 2026-12·2027-01)·`useMeals`·`useAllergies`, `neisAdapter` 접시별 알레르기, 홈 급식 카드 실데이터. `tsc` 0건 · Expo Doctor 20/20 · Web/Android export · 390×844 스크린샷 | Phase 2·3 |
| 2026-12-06 | 치즈 | **P4 신청·접수 마감 D-day + 대상 학년 필터**(`feat/notices-deadline-grade`): `SchoolNotice.targetGrades·applyDeadline·applyMethod`와 `0005_notice_apply_fields.sql`(target_grades·apply_deadline·apply_method, 학년 CHECK·인덱스), `utils/deadline.ts`·`utils/audience.ts`·`components/GradeFilter.tsx`, `우리 학교` 홈 신청·접수 섹션(마감 순 D-2/D-3 강조, 신청 가능·마감 임박 수)과 학교 공지 학년 필터, `/notices` 목록(마감된 신청 접기, 필터, 공지 구분)·상세 대상/마감/방법 카드. `tsc` 0건 · Expo Doctor 20/20 · Web/Android export · 390×844 스크린샷 3장 | Phase 2 |
| 2026-12-06 | 치즈 | **P5 방학 과제·생활 체크리스트 + 개학 D-day**(`feat/vacation-checklist`): `/vacation`(개학 D-86·방학식 D-31, 내 체크 진행률, 과제 7·생활 6 체크리스트, 기기 저장·초기화 확인), `data/vacation.ts`·`data/useVacationChecklist.ts`(AsyncStorage `donghaeon.vacation.checklist.v1`), `우리 학교` 홈 방학 준비 카드, 학사일정 겨울방학식 1/6 정정. `tsc` 0건 · Expo Doctor 20/20 · Web/Android export · 390×844 스크린샷 | Phase 2 |
| 2026-12-06 | 치즈 | **P6 가정통신문 학년 필터 + 동의서/제출 확인**(`feat/newsletter-consent-response`): `newsletters`에 target_grades·requires_response·response_kind·response_deadline + `newsletter_submissions` 테이블·RLS(본인 쓰기, 교장·교감·담임 읽기) `0006_newsletter_responses.sql`, `/newsletters` 학년 필터·동의 D-day/완료 배지·회신 기한, 상세 동의/제출 체크(기기 저장 + 서버 업서트 폴백), 샘플 동의 통신문 2건(1·2학년 금속탐지기, 3학년 고입 개인정보). `tsc` 0건 · Expo Doctor 20/20 · Web/Android export · 390×844 스크린샷(목록·상세·체크 후) | Phase 2·3 |
| 2026-12-06 | 치즈 | **P7 학교 생활 안내 허브**(`feat/school-life-guide`): `/guide`(대표 연락처 tel: 연결·부서별 문의·교내 공간·Wee Class 상담 절차·상벌점·봉사 시수), `data/schoolGuide.ts`(조사보고 2-5·2-7 + 학교교육계획 부록5), `우리 학교` 홈 진입 카드. 개인정보 없이 부서·대표번호만. `tsc` 0건 · Expo Doctor 20/20 · Web/Android export · 390×844 스크린샷 3장 | Phase 2 |
| 2026-12-06 | 치즈 | **'오늘 달라진 것' 요약 카드**(`feat/today-changes-card`, PR #30): `우리 학교` 홈 최상단에 ① 오늘 시간표 변경(보강·결강·단축·특별실)·이번 주 다음 변경 ② D-3 이내 수행평가·신청 공지·동의/제출 가정통신문(대상 학년 필터)을 모아 보여 주고 줄을 누르면 해당 화면으로 이동. `utils/todayChanges.ts`·`components/TodayChangesCard.tsx`, `docs/FEEDBACK.md` 반영 완료 | Phase 2 |
| 2026-12-06 | 치즈 | **학부모 뷰·가입 역할 선택·시험 D-day**(`feat/home-parent-and-roles`, PR #31 `3113abc`): `parent` 역할(`AppRole`·`ROLE_LABEL`·`signUpParent`), `useViewMode`(기기 저장·계정 직급 연동), 학부모 5탭(학교 공지·가정통신문·급식·시험 D-day·설정 — 반 톡 숨김), `ParentHomeScreen`(시험 D-day·동의/제출·학교 공지·급식, 자녀 학년 필터), `/exams` `ExamsScreen`(시험 D-day·기간 중 교시 수·시험 범위·수행평가), 가입 화면 학생/학부모 선택과 학부모 필드, 설정 '보기 화면' 전환 | Phase 2·3 |
| 2026-12-06 | 치즈 | **다중 단톡방·선생님 1:1 개인톡·근무시간·개인정보처리방침**(`feat/chat-rooms-privacy`, PR #32 `ce1b430`): `반 톡` 상단 방 전환(반 톡·교사·임원·동아리·개인톡), `OfficeHoursCard`(기본 08:30~16:30·근무시간 외 자동 안내 "지금은 선생님 근무시간 외예요…"), 1:1 방에서 자동 안내 말풍선, `/privacy`(수집 항목·보관/파기·14세 미만 보호자 동의·탈퇴 요청/확인 흐름·문의처), 설정·로그인·가입 링크, 가입 화면 14세 미만 동의 체크, `0007_parent_rooms_direct_chat.sql`(parent 역할·parent_links·teacher_office_hours·chat_rooms/멤버·messages.room_id·direct_messages·register_parent, pglast 63문장) · `0008_guardian_consent_and_deletion.sql`(guardian_consents·account_deletion_requests·RPC, pglast 21문장) | Phase 2·3 |
| 2026-12-06 | 치즈 | **실DB 마이그레이션 `0004`~`0008` 적용·검증 + 프로덕션 확인**: 관리 API(`/v1/projects/{ref}/database/query`)로 0004·0005·0006·0007·0008 순서 실행(모두 성공) → 테이블 23개(신규 8: newsletter_submissions·parent_links·teacher_office_hours·chat_rooms·chat_room_members·direct_messages·guardian_consents·account_deletion_requests)·RPC 27개(`register_parent`·`ensure_class_chat_room`·`record_guardian_consent`·`request_account_deletion` 포함) 확인, 신규 테이블 전부 RLS·정책 있음, 컬럼(`newsletters.source_url`·`target_grades`·`requires_response`·`response_kind`·`response_deadline`, `notices.target_grades`·`apply_deadline`·`apply_method`, `messages.room_id`·`deleted_at`) 확인. `https://donghaeon.vercel.app` `/`·`/privacy`·`/teacher`·`/admin` 200, 상단 배지 "서버 연결됨"(미리보기 경고 사라짐) 확인 | Phase 3 |
| 2026-12-06 | 치즈 | **`0009_grant_authenticated_on_new_tables.sql`**: 0006~0008 신규 8개 테이블에 `authenticated` GRANT가 없어 RLS 전 단계에서 `42501`이 나던 문제 수리(select·insert·update·delete 부여, anon은 계속 전면 차단, service_role 전체). 실DB 적용 후 `has_table_privilege('authenticated', …)` 8개 모두 true·`anon` false 확인. 새 테이블을 만드는 마이그레이션은 GRANT를 함께 넣는다는 규칙을 PROGRESS에 남김 | Phase 3 |
| 2026-12-06 | 그록 | **반 톡 권한 구멍**(`0011_message_identity_guard.sql`, 구 `0010`): 작성자의 `class_id`·`author_id`·`room_id` 변경과 숨김 복구를 컬럼 권한·RLS·트리거로 차단. 학생·학부모 화면에서 관리자 삭제 버튼 제거(로그아웃 미리보기 데모만 유지). 실DB 적용 완료 | Phase 3 |
| 2026-12-06 | 그록 | **로그인 화면에 남은 샘플을 걷어 냄**: 시간표는 내 학년·반만(NEIS 실응답 전엔 빈 표, 샘플 교시 수 없음), 가짜 개인톡·다른 방 숨김, 교사용 직급 스위치·샘플 반 이름 제거, 학생 보기 화면 고정, 신고 문구·관리자 코드 정리, `0012` 반 목록·소속 신청 범위. PR #37로 main에 머지(치즈가 `0011`·`0012` 번호 정리·`school_id` 모호성 수정 후). 실DB 적용 완료 | Phase 3 |
| 2026-12-06 | 치즈 | **교사 폼 확장·가정통신문 회신 현황·다중방/개인톡/근무시간 실연동**(`feat/forms-rooms-dm-db`): ① 공지 폼에 대상 학년 다중 선택(`notices.target_grades`)·신청 마감일(`apply_deadline`)·신청 방법(`apply_method`), 가정통신문 폼에 대상 학년·회신 필요 여부(없음/동의/제출 → `requires_response`·`response_kind`)·회신 마감일(`response_deadline`) — `TeacherFormField.kind='multi'`·`allChoice`와 `parseGrades()`, 0006 제약(회신 없음 → 종류·기한 null) 준수, 이전 서버 컬럼 폴백 ② `NewsletterStatusCard`(제출/미제출/대상 인원, 담임=담당 반·관리자=학교 전체) ③ `useRoomChat.ts`(`useChatRoomDirectory`·`useRoomChat`·`useDirectPeers`·`useDirectChat`)와 `supabaseRepo`의 `chat_rooms`·`chat_room_members`·`messages.room_id`·`direct_messages`·`teacher_office_hours` 어댑터(Realtime 구독 포함), 반 톡은 기존 `messages.class_id` 경로 유지 ④ `OfficeHoursCard` 서버 저장 + `useTeacherOfficeHours`로 상대 선생님 시간 읽기 ⑤ `docs/HANDOFF.md`(패키지 ID 변경 지침·0001~0009·학부모/개인톡/다중방/privacy 최종 구성·폴백·남은 일). `tsc` 0건 · Expo Doctor 18/18 · Web/Android export · 390×844·1440×900 스크린샷 | Phase 2·3 |
| 2026-12-06 | 치즈 | **`0010_newsletter_teacher_select.sql`**(실DB 적용 완료): `newsletters_select`가 `profiles.grade`로 학년을 비교해 교사(grade null)가 학년 대상 통신문을 못 읽던 문제 → 승인된 교사에게 학교 가정통신문 전체 읽기를 허용하는 **추가** 정책(`is_teacher()`, 기존 정책은 OR로 유지, 학생 범위 불변). pglast 3문장 통과. 학부모 학년 비교 정책은 후속 | Phase 3 |
| 2026-12-06 | 치즈 | **실DB E2E 스모크**: `0010`·`0011`·`0012` 실DB 적용 → 테스트 계정(교사·학생·학부모·교장, `@donghaeon.local`·테스트 이름, 3-9·3-10 빈 반만 사용)으로 가입→승인→공지/가정통신문→동의 저장(`newsletter_submissions`)→교사 회신 현황 숫자, 반 톡·다중방(`chat_rooms`) 동작, 학생 간 RLS 격리(다른 반·미승인) 확인. **발견**: ① 1:1 개인톡이 `profiles_select_classmate`(0003)·`direct_messages_insert_participant`(0007)의 인라인 서브쿼리가 `memberships` RLS에 막혀 학생이 담임 프로필을 못 읽어 `42501` — `security definer` 도우미가 필요 ② 학부모 승인·자녀 연결 UI 없음 ③ 교사 화면의 반 목록·직급 표시가 샘플(`2학년 1반·2학년 3반`) — `0012` 적용으로 실제 저장은 자기 반(3-9)로 떨어짐 | Phase 3 |
