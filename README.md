# 🍎 동해온 (Donghae On)

> **우리 학교 + 우리 반, 한 앱에.**
> 중·고등학교의 "우리 학교 + 우리 반" 정보를 한 앱에 모으는 프로젝트 — 화면 예시는 **동해중학교(부산광역시 동래구)** 기준입니다. 로그인 전 미리보기는 더미이고, 로그인한 반의 공지·시간표 변경·반 톡은 Supabase에 저장됩니다. 정규 시간표 과목은 NEIS 키가 있을 때만 채워집니다. 지금은 **Phase 3 — 실서버 연결** 중입니다.

[![Phase](https://img.shields.io/badge/Phase-3%20실서버%20연결-blue)]()
[![Platform](https://img.shields.io/badge/Platform-Android%20(Play%20Store)-green)]()
[![Stack](https://img.shields.io/badge/Expo-SDK%2058-black)]()

**공개 저장소**: <https://github.com/Sgh1101/Donghae.ms.kr> — 저장소 이름은 `Donghae.ms.kr`, 앱 이름은 **동해온 (Donghae On)** 입니다. (slug·package는 호환을 위해 `classboard` 유지)

---

## 1. 프로젝트 목적

학교 전체와 우리 반에 흩어져 있는 정보를 **애플 스타일의 깔끔한 UI** 하나로 모으고,
**Google Play 스토어 정식 출시**까지 완주하는 프로젝트입니다.

- **우리 학교**: 전체 공지, 교장 선생님 말씀, 학사일정 D-day, NEIS 급식·시간표
- **우리 반**: 반 공지, 수행평가·시험 범위, 제출 종이 체크리스트, 공지 Q&A
- **반 톡**: 학급 단톡 — 상단 중요 공지 고정, 신고·차단·(관리자) 삭제
- **출시 목표**: Android `.aab` 빌드 → **12명 × 14일 클로즈드 테스트** 통과 → 프로덕션 심사 → 정식 출시

학생이 매일 아침 앱을 한 번 여는 것만으로 "오늘 급식, 오늘 마감, 이번 시험 범위"가 끝나게 만드는 것이 1차 목표입니다.

---

## 2. 핵심 기능

| 탭 | 기능 | 상태 |
| --- | --- | --- |
| **우리 학교** | 학사일정 D-day 카드 | 🟢 UI 완료 (샘플) |
| | **'오늘 달라진 것' 요약 카드** (오늘 시간표 변경 + D-3 마감) | 🟢 동작 (샘플·대상 학년 필터) |
| | 교장 선생님 말씀 카드 | 🟢 UI 완료 (샘플) |
| | 오늘의 급식 카드 | 🟢 UI 완료 · NEIS 연동 예정 |
| | 학교 공지 목록 (분류·NEW 배지) | 🟢 UI 완료 (샘플) |
| **시간표** | 오늘의 시간표 — 진행 중·다음 교시, 남은 시간 | 🟢 동작 (샘플·기기 시각 기준) |
| | 요일별 보기 · 주간 그리드 (교시 시각 포함) | 🟢 동작 (샘플) |
| | 임시시간표 — 보강·결강·단축·특별실 오버라이드 | 🟢 동작 (설정에서 등록 → 즉시 반영) |
| **우리 반** | 수행평가·과제 마감 D-day | 🟢 UI 완료 (샘플) |
| | 기말고사 시험 범위 | 🟢 UI 완료 (샘플) |
| | 제출 종이 체크리스트 (진행률) | 🟢 동작 (로컬 상태) |
| | 공지 Q&A + **신고·차단** | 🟢 UI 완료 (차단은 로컬 동작) |
| **반 톡** | 상단 고정 공지 배너 (탭하면 펼침) | 🟢 UI 완료 (샘플) |
| | 학급 단톡 말풍선 (선생님·반장 배지, 보낸 시각) | 🟢 동작 (로컬 상태) |
| | 메시지 보내기 (입력창·전송·자동 스크롤) | 🟢 동작 (로컬 상태) |
| | **신고(사유 선택)·차단·관리자 삭제** | 🟢 동작 (로컬 상태) |
| | **다중 단톡방** (반 톡·교사·임원·동아리) + **선생님 1:1 개인톡** | 🟢 화면 동작 (방별 미리보기, 서버 0007) |
| | **선생님 개인톡 상담 시간**(기본 08:30~16:30) · 근무시간 외 자동 안내 | 🟢 동작 (기기 저장, 서버 0007) |
| **시험 D-day** | 가장 가까운 시험 D-day · 기간 중 교시 수·하교 시각 · 시험 범위 · 수행평가 마감 (`/exams`) | 🟢 동작 (샘플) |
| **학부모 화면** | 학교 공지 · 가정통신문(동의/제출) · 급식 · 시험 D-day (반 톡 숨김) | 🟢 동작 (설정에서 전환·계정 직급 연동) |
| **관리자·설정** | 관리자 코드 입력 (선생님·반장) | 🟡 화면만 |
| | 시간표 변경 등록 (보강·결강·단축·특별실) | 🟢 동작 (메모리 상태 · 영구 저장은 Phase 3) |
| | 공지·수행평가·교장 말씀 등록 | 🟡 화면만 |
| | 알림 설정 (급식·마감·학사일정·Q&A) | 🟡 화면만 |
| | 출시 준비 현황 · 앱 정보 | 🟢 UI 완료 |
| | **개인정보처리방침 · 계정 탈퇴 · 만 14세 미만 보호자 동의** (`/privacy`) | 🟢 동작 (기기 저장, 서버 0008) |
| **공통** | NEIS 급식·학사일정 자동 동기화 | ⚪ Phase 3 |
| | 관리자 서버 · 사진 업로드 | ⚪ Phase 3 |
| | 푸시 알림 | ⚪ Phase 3 |
| | Play 스토어 출시 | ⚪ Phase 4~5 |

> 🟢 완료 · 🟡 화면만(동작 없음) · ⚪ 예정

---

## 3. 기술 스택

| 구분 | 사용 |
| --- | --- |
| 프레임워크 | **Expo SDK 58** (React Native 0.88, New Architecture) |
| 언어 | **TypeScript** (strict) |
| 내비게이션 | React Navigation 7 (Bottom Tabs) |
| 아이콘 | `@expo/vector-icons` (Ionicons) |
| Android 타깃 | **`targetSdkVersion: 36`**, `compileSdkVersion: 36`, `minSdkVersion: 24` (`expo-build-properties`) |
| 빌드 | EAS Build (`eas.json` → `production` 프로파일이 `.aab`) |

### 디자인 토큰

| 역할 | 값 |
| --- | --- |
| 배경 | `#F2F2F7` (다크: `#000000`) |
| 카드 | `#FFFFFF` |
| 본문 텍스트 | `#1C1C1E` |
| 보조 텍스트 | `#6E6E73` |
| 포인트(블루) | `#007AFF` |
| 구분선 | `#E5E5EA` |
| 모서리 | 카드 20px, 알약 999px |

색·간격·타이포는 **`src/theme.ts` 한 곳에서만** 정의합니다. 화면에 색을 하드코딩하지 마세요.

---

## 4. 폴더 구조

```
classboard/
├── App.tsx                     # 앱 진입점 (SafeAreaProvider + 탭)
├── index.ts                    # registerRootComponent
├── app.json                    # Expo 설정 (이름, package, targetSdk 36)
├── eas.json                    # EAS Build 프로파일 (production = .aab)
├── tsconfig.json
├── README.md                   # 이 문서 (목적·실행 방법)
├── AGENTS.md                   # 🤖 다른 AI 에이전트 협업 규칙
├── PROGRESS.md                 # 📌 진행상황 · 로드맵 (작업 전후 필수 갱신)
└── src/
    ├── theme.ts                # 색·간격·타이포 토큰
    ├── types.ts                # 공용 타입 (공지·급식·수행평가·Q&A …)
    ├── data/
    │   └── sample.ts           # 샘플 데이터 (실제 정보 아님)
    ├── navigation/
    │   └── RootTabs.tsx        # 하단 5탭 (우리 학교 · 시간표 · 우리 반 · 반 톡 · 설정)
    ├── state/
    │   └── TimetableProvider.tsx  # 시간표 + 관리자 변경(임시시간표) 상태
    ├── utils/
    │   └── timetable.ts        # 날짜·시각 계산, 관리자 > NEIS 병합 규칙
    ├── components/
    │   ├── Card.tsx            # 흰 카드
    │   ├── Screen.tsx          # 큰 제목 + 스크롤 껍데기
    │   ├── SectionHeader.tsx   # 섹션 제목
    │   ├── Pill.tsx            # D-3, 수행평가, NEW 배지
    │   ├── ListRow.tsx         # 목록 한 줄
    │   ├── CheckRow.tsx        # 체크박스 줄
    │   └── ProgressBar.tsx     # 진행률
    └── screens/
        ├── SchoolScreen.tsx    # 우리 학교
        ├── TimetableScreen.tsx # 시간표 (오늘·요일별·주간 그리드)
        ├── ClassScreen.tsx     # 우리 반
        ├── ChatScreen.tsx      # 반 톡 (학급 단톡 · 신고·차단·삭제)
        └── AdminScreen.tsx     # 관리자·설정 (시간표 변경 등록 포함)
```

---

## 5. 로컬 실행

**요구 사항**: Node.js 20 LTS 이상, Android 기기(Expo Go 앱) 또는 에뮬레이터

```bash
git clone https://github.com/Sgh1101/Donghae.ms.kr.git
cd Donghae.ms.kr
npm install
npx expo start
```

- 터미널에 뜬 QR 코드를 **Expo Go** 앱으로 스캔하면 바로 실행됩니다.
- 타입 검사: `npm run typecheck` (= `npx tsc --noEmit`)
- 지금 단계에서는 별도 API 키가 필요 없습니다. 모든 화면이 `src/data/sample.ts`의 샘플 데이터로 뜹니다.

**현재 검증 상태** (2026-12-06)

| 검사 | 결과 |
| --- | --- |
| `npx tsc --noEmit` | ✅ 오류 0 |
| `npx expo-doctor` | ✅ 20/20 통과 |
| `npx expo export --platform android` | ✅ Android 번들 생성 성공 |

---

## 6. Android `.aab` 빌드 (Play 스토어 업로드용)

```bash
npm install -g eas-cli
eas login            # Expo 계정 (프로젝트 소유자)
eas build:configure  # 최초 1회: EAS projectId 생성 → app.json extra.eas 에 기록됨
eas build --platform android --profile production
```

- `production` 프로파일은 `buildType: "app-bundle"`이므로 결과물이 **`.aab`** 입니다.
- 내부 테스트용 APK가 필요하면 `eas build -p android --profile preview`.
- `targetSdkVersion 36`은 `app.json`의 `expo-build-properties` 플러그인에서 지정합니다.
  (Google Play는 신규 앱·업데이트에 최신 target API 레벨을 요구합니다.)
- 빌드가 끝나면 EAS가 준 링크에서 `.aab`를 내려받아 **Google Play Console → 내부/클로즈드 테스트** 트랙에 업로드합니다.

---

## 7. Play 스토어 출시 체크리스트

| 항목 | 내용 | 상태 |
| --- | --- | --- |
| targetSdk 36 | `expo-build-properties` 로 설정 | ✅ |
| UGC 정책 | 공지 Q&A에 **신고·차단** 버튼 (차단 시 즉시 숨김) | ✅ UI |
| UGC 정책 | 신고 접수 → 24시간 내 검토·삭제 절차 | ⬜ Phase 3 |
| 개인정보처리방침 | 공개 URL 필요 (Play Console 필수 입력) | ⬜ Phase 4 |
| 데이터 안전(Data safety) | 수집 항목·암호화·삭제 요청 작성 | ⬜ Phase 4 |
| 콘텐츠 등급 | 만 12세 이상 설문 | ⬜ Phase 5 |
| 클로즈드 테스트 | **테스터 12명 × 14일 연속** 참여 | ⬜ Phase 4 |
| 프로덕션 심사 | 14일 충족 후 신청 | ⬜ Phase 5 |

> 12명 × 14일 요건은 **한 번에 12명이 14일 연속** 앱을 설치·실행한 상태로 유지되어야 합니다.
> 테스터 모집은 Phase 4 시작과 동시에 반 친구들에게 공지합니다.

---

## 8. 데이터 · 개인정보 원칙

- `src/data/sample.ts`의 내용은 **전부 더미**입니다. 실제 학교 공지·급식·시험 범위가 아닙니다.
- **실제 학생 이름, 학번, 전화번호, 주소, 사진은 저장소에 커밋하지 않습니다.** (테스트 데이터도 더미로)
- 급식·학사일정은 NEIS 교육정보 개방 포털의 공개 API를 사용하며, API 키는 `.env`에 두고 커밋하지 않습니다.
- 공지 Q&A는 UGC이므로 신고·차단·운영자 삭제 권한을 반드시 유지합니다.

---

## 9. 다른 AI 에이전트와 협업하기

이 저장소는 여러 에이전트(그록봇·큐·치즈·키링·보이 등)가 나눠서 작업합니다.

**작업을 시작하기 전에 반드시 아래 두 파일을 읽으세요.**

1. [`AGENTS.md`](./AGENTS.md) — 브랜치·PR·역할 규칙, Play 심사 준수 사항
2. [`PROGRESS.md`](./PROGRESS.md) — 지금 어디까지 했는지, 다음 할 일이 무엇인지

작업을 **시작할 때와 끝낼 때 모두 `PROGRESS.md`를 갱신**해야 합니다. (갱신 없이 올린 PR은 반려됩니다.)

---

## 10. 로드맵

| Phase | 내용 | 상태 |
| --- | --- | --- |
| 1 | 기획 & 저장소 세팅 | 🟢 완료 |
| 2 | 애플 스타일 UI & 핵심 화면 완성 | ⚪ |
| 3 | NEIS 급식/학사일정 연동 · 관리자 모드 · 서버 저장 | ⚪ |
| 4 | Android `.aab` 빌드 · 12명 × 14일 클로즈드 테스트 | ⚪ |
| 5 | 프로덕션 심사 · 정식 출시 | ⚪ |

자세한 체크리스트는 [`PROGRESS.md`](./PROGRESS.md)에 있습니다.

---

## 11. 라이선스

학교 프로젝트 코드입니다. 저장소가 공개되어 있어도 **재배포·상업적 이용 전에는 저장소 소유자에게 문의**해 주세요.
