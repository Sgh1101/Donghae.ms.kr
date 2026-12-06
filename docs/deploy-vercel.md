# 🌐 Vercel 배포 — 동해온 3가지 화면 + TV 보드 2면

학생용 앱은 Google Play로 나가고, **선생님은 PC 웹 + 모바일 웹**으로 쓴다.
백엔드는 Supabase 하나이고, 아래 배포는 **같은 저장소·같은 컴포넌트**를 쓰되 진입 화면과 권한이 다르다.
**교무실·현관 TV 보드**(④⑤)는 로그인 없이 띄워 두는 읽기 전용 화면이며, 교사용 배포(`donghaeon-teacher`)의 라우트다.

| # | 화면 | 누가 | Vercel 배포 | 진입 경로 | 기준 폭 |
| - | --- | --- | --- | --- | --- |
| ① | **학생용 앱 웹뷰** | 학생 (승인 후) | `donghaeon-web` | `/` | 390pt (모바일) |
| ② | **선생님 모바일 화면** | 담임·교과·교장·교감 | `donghaeon-teacher` | `/teacher` | 390~430pt (모바일) |
| ③ | **선생님 PC 대시보드** | 담임·교과·교장·교감 | `donghaeon-teacher` (같은 배포, 넓은 화면) | `/admin` | 1280pt 이상 (2단 레이아웃) |
| ④ | **교무실 PC·모니터 보드** | 교무실 (교사 계정으로 로그인해 표시) | `donghaeon-teacher` (같은 배포) | `/board/teachers` | 1440×900 (1920×1080까지 스크롤 없음) |
| ⑤ | **현관·복도 TV 보드** | 현관·복도 (로그인 없이 표시) | `donghaeon-teacher` (같은 배포) | `/board/classes` | 1440×900 (1920×1080까지 스크롤 없음) |

- ②와 ③은 **같은 배포**의 두 라우트다. `/admin`은 좁은 폭에서 자동으로 **모바일 관리자 모드 1단**으로 접힌다.
- ④⑤는 **현재 미리보기 데이터**(`src/data/boards.ts`)로 그린다. 보드의 Supabase 연결은 후속이다. 주말에는 다음 수업일(월요일) 시간표를 안내 배지와 함께 보여 준다.
- ①~③은 Supabase Auth·DB·Realtime에 연결됐다. 로그인 전·환경변수 없음이면 각 화면이 샘플(미리보기)로 동작하고 `ConnectionBadge`/`PreviewBanner`가 그 상태를 밝힌다.
- `/admin` 사이드바의 **TV 보드 바로가기**가 ④⑤로 연결된다.
- **TV 보드의 서버 데이터**: 교사 계정으로 로그인해 두면 `classes`·`profiles`·`timetable_overrides`를 읽어 오늘 변경이 Realtime으로 갱신된다. 로그인 전에는 `anon` 권한이 없어 미리보기로 돌아간다. 정규 주간 시간표는 NEIS `misTimetable` 키가 있을 때만 채워진다.
- 학생 화면의 **가정통신문**은 `/newsletters`(목록)·`/newsletters/:id`(상세) 딥링크로도 열린다.
- 로그인은 Supabase Auth 하나. 어느 배포로 들어와도 **RLS가 직급별 권한을 서버에서 강제**한다
  (`supabase/migrations/0001_initial_schema.sql`).

## 직급별로 보이는 화면

| 직급 (`profiles.role`) | ① 학생 웹뷰 | ② 교사 모바일 | ③ 교사 PC 대시보드 |
| --- | --- | --- | --- |
| `student` (승인 후) | 자기 반·학교 열람, 제출 체크, Q&A, 반 톡 | ✕ | ✕ |
| `homeroom_teacher` (담임) | ✕ | 담당 반 공지·수행평가·시험범위·시간표 변경·제출물·학생 가입 승인·반 톡 관리 | 같은 기능, 2단 레이아웃 |
| `subject_teacher` (교과) | ✕ | 배정된 반의 과목 공지·수행평가·시험범위·시간표 변경·제출물·반 톡 관리 | 같은 기능, 2단 레이아웃 |
| `vice_principal` (교감) | ✕ | 학교 전체 공지·가정통신문·학사일정·교장 말씀·교사 승인·전체 반 열람 | 같은 기능 + 반 목록 |
| `principal` (교장) | ✕ | 교감과 같음(최고 관리자) | 교감과 같음 |
| 승인 전(`pending`) | **대기 화면만** (본인 프로필·멤버십) | ✕ | ✕ |

## Vercel 프로젝트 설정

두 프로젝트 모두 같은 저장소를 연결하고 아래 설정을 쓴다.

```
Framework Preset : Other
Build Command    : npx expo export --platform web --output-dir dist
Output Directory : dist
Install Command  : npm ci
Node.js Version  : 22.x
```

환경 변수 (Production / Preview 공통, 값은 Supabase 프로젝트에서 복사):

```
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon public key>
# 선택 — 학번 이메일 규칙·화면 표시용
EXPO_PUBLIC_SCHOOL_CODE=donghae
EXPO_PUBLIC_SCHOOL_NAME=동해중학교
# 선택 — 학교 UUID를 미리 알 때만 (비우면 register_student RPC가 학교 코드로 찾음)
EXPO_PUBLIC_SCHOOL_ID=
```

> `anon` 키는 공개되어도 되는 키다(RLS가 막는다). **`service_role` 키는 절대 웹에 넣지 않는다.**

## Supabase 준비 (배포 전에 한 번)

1. SQL Editor에서 마이그레이션을 **순서대로** 실행: `0001_initial_schema.sql` → `0002_timetable_manager_role.sql` → `0003_auth_bootstrap_and_approvals.sql`
2. `supabase/seed_donghae.sql` 실행 — 동해중학교와 2026-2학기 1~3학년 1~10반을 만든다. **없으면 학생 가입 RPC가 반을 찾지 못한다.**
3. Authentication → Providers → Email: 학생이 학번만으로 가입하게 하려면 **Confirm email을 끈다**. 켜 둘 경우 학생은 실제 이메일을 입력해야 하고(학번 내부 이메일 `@donghaeon.local`로는 확인 메일을 받을 수 없음), 앱 가입 화면이 그렇게 안내한다.
3-1. Authentication → URL Configuration: **Site URL**을 `https://donghaeon.vercel.app`로, **Redirect URLs**에 `https://donghaeon.vercel.app/**`(프리뷰 도메인도 필요하면 `https://*-sgh1101s-projects.vercel.app/**`)를 넣는다. 이메일 확인 링크가 이 주소로 돌아온다. (앱 안에서는 딥링크 확인이 아니라 웹 로그인으로 이어진다.)
4. 첫 교장 계정: Supabase Auth에서 사용자 생성 후 SQL로 프로필을 만든다.
   ```sql
   update public.profiles set role = 'principal', status = 'approved', approved_at = now()
   where id = '<auth user uuid>';
   ```
   (해당 auth 사용자로 한 번 로그인하면 `profiles`가 없으므로, 먼저 `/admin`에서 ‘교사 가입’으로 pending 프로필을 만든 뒤 위 SQL로 승격해도 된다.)
5. 교사 승인 후 **담당 반·과목(memberships) 지정**은 아직 UI가 없다 — `memberships`에 행을 추가한다.

> 클라이언트는 이 준비가 안 되어 있어도 미리보기로 안전하게 동작한다. 준비가 끝나면 Vercel을 재배포하면 로그인·저장·Realtime이 켜진다.

`vercel.json`이 SPA 딥링크(`/teacher`, `/admin`, `/board/teachers`, `/board/classes`, `/newsletters`, `/newsletters/:id`, `/notice/:id`)를 `index.html`로 되돌린다.

## 배포 순서 (사람이 로그인해서 하는 부분)

1. `vercel login` (또는 vercel.com에서 저장소 연결)
2. `vercel link` → 프로젝트 `donghaeon-web` / `donghaeon-teacher`
3. 환경 변수 등록 → `vercel --prod`
4. 도메인: `donghaeon.vercel.app`(학생), `teacher-donghaeon.vercel.app`(교사)

> 배포 자체는 계정 소유자(은찬)의 Vercel 로그인이 필요하다. 에이전트는 설정 파일·빌드 검증까지만 맡는다.
