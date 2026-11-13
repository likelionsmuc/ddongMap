<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# ddongMap 작업 가이드

내 주변 화장실 위치·리뷰를 보여주는 지도 서비스. **Next.js 하나로 화면(프론트)과 API(백엔드)를 함께** 만든다.
이 문서는 팀원과 AI 에이전트(Claude Code, Cursor 등) 모두가 따르는 규칙이다. 규칙을 바꾸려면 이 파일을 PR 로 수정한다.

## 기술 스택

| 영역       | 사용 기술                                                            |
| ---------- | -------------------------------------------------------------------- |
| 프레임워크 | Next.js 16 (App Router, Cache Components 켜짐), React 19, TypeScript |
| 스타일     | Tailwind CSS v4                                                      |
| DB         | TiDB Cloud (MySQL 호환) + Drizzle ORM (`mysql2` 드라이버)            |
| 검증       | zod                                                                  |
| 품질       | ESLint, Prettier, GitHub Actions                                     |

## 자주 쓰는 명령어

```bash
npm run dev           # 개발 서버 (http://localhost:3000)
npm run check         # lint + 포맷 검사 + 타입 검사 — PR 올리기 전에 꼭 실행
npm run format        # Prettier 로 전체 포맷
npm run build         # 프로덕션 빌드 확인
npm run db:generate   # src/db/schema.ts 변경 → drizzle/ 에 마이그레이션 SQL 생성
npm run db:migrate    # 마이그레이션을 .env.local 의 DB 에 적용
npm run db:studio     # DB 내용을 브라우저로 보기
npm run db:seed -- <파일.json> [--dry-run]  # 캠퍼스 건물·화장실 시드 (docs/API 명세서.md 14장)
npm run make-admin -- <userId> [--revoke]   # 관리자 지정 / 해제
cd mobile && npm run apk                    # 안드로이드 디버그 APK (mobile/README.md)
```

## 폴더 구조

```
src/
  app/                    # 라우팅만 담당 (page, layout, route). 로직은 최소화
    api/<자원>/route.ts   # Route Handler (클라이언트에서 fetch 하는 API)
  features/<기능>/        # 기능 단위로 화면 + 서버 로직을 한 곳에
    components/           # 이 기능 전용 컴포넌트
    queries.ts            # DB 조회 (server-only)
    actions.ts            # Server Action — 생성/수정/삭제 (파일 맨 위 "use server")
    schemas.ts            # zod 입력 스키마 (클라이언트·서버 공용)
  components/             # 여러 기능이 같이 쓰는 공통 UI
  db/
    schema.ts             # 테이블 정의 + 코드값(enum) — 유일한 스키마 원본
    index.ts              # getDb() — 서버 전용 DB 클라이언트
  lib/                    # 공통 유틸 (env, api 응답 헬퍼 등)
drizzle/                  # 생성된 마이그레이션 SQL (직접 수정 금지)
mobile/                   # 안드로이드 앱 (Capacitor). 배포된 웹을 띄우는 별도 패키지
```

기능(`features/`) 이름: `map`, `toilet`, `review`, `community`, `report`, `bookmark`, `auth` — 커밋 범위(scope)와 같다.
`db/schema.sql`은 Next.js 전환 전에 만든 초기 스키마 자료다. 지금 기준은 `src/db/schema.ts` 이며, 이 파일은 참고만 하고 수정하지 않는다.

## 코드 규칙

### 서버 / 클라이언트

- 컴포넌트는 **기본이 Server Component**. 상태·이벤트·브라우저 API(지도 SDK 등)가 필요할 때만 `"use client"`.
- `"use client"` 경계는 최대한 아래(잎사귀 컴포넌트)로 내린다.
- DB 접근(`getDb()`)은 `features/*/queries.ts`, `features/*/actions.ts`, `app/**/route.ts` 에서만. 컴포넌트에서 직접 쿼리하지 않는다.
- 서버 전용 파일은 맨 위에 `import "server-only";` 를 둔다.

### 데이터를 가져오고 바꾸는 방법

| 상황                                        | 방법                           |
| ------------------------------------------- | ------------------------------ |
| 서버 컴포넌트에서 조회                      | `queries.ts` 함수를 직접 호출  |
| 클라이언트에서 조회 (예: 지도 이동 시 마커) | `app/api/**/route.ts` 의 `GET` |
| 생성/수정/삭제 (폼, 버튼)                   | `actions.ts` 의 Server Action  |

- 외부에서 들어오는 값(쿼리스트링, body, Server Action 인자)은 **반드시 zod 로 검증**한다. TiDB 는 CHECK 제약을 무시할 수 있으므로 DB 에 의존하지 않는다.
- Server Action 과 Route Handler 는 외부에 공개된 API 다. 로그인·권한 확인을 각 함수 안에서 직접 한다.
- 별점이 바뀌는 작업(리뷰 작성/수정/삭제)은 같은 트랜잭션에서 `toilets.rating_sum`, `review_count` 를 함께 갱신한다.

### API 응답 형식 (`src/lib/api.ts`)

- 성공: 데이터를 그대로 반환 → `Response.json(data)`
- 실패: `{ error: { code, message } }` + HTTP 상태코드 → `apiError(...)`, `validationError(...)` 사용
- `code` 는 대문자 스네이크 (`INVALID_INPUT`, `NOT_FOUND`, `UNAUTHORIZED` …)

### Next.js 16 주의

- Cache Components 가 켜져 있다. `export const dynamic = ...`, `revalidate` 같은 예전 segment config 는 **사용 불가**.
- 요청 시점에 실행돼야 하는 코드는 `await connection()` (next/server) 또는 request/headers/cookies 접근으로 동적임을 표시한다.
- 캐시가 필요하면 `"use cache"` + `cacheLife()` 를 헬퍼 함수에 쓴다. 확실하지 않으면 `node_modules/next/dist/docs/` 문서를 먼저 확인한다.

### 이름 / 스타일

- 컴포넌트 파일·이름: `PascalCase.tsx`. 그 외 파일: `camelCase.ts`.
- DB 컬럼은 `snake_case`, TS 프로퍼티는 `camelCase` (schema.ts 에서 매핑).
- 포맷은 Prettier 가 정한다. 리뷰에서 스타일 논쟁은 하지 않는다.
- 주석은 "왜"를 쓴다. 코드를 그대로 읽어주는 주석은 쓰지 않는다.

## DB 규칙 ⚠️

- **스키마 원본은 `src/db/schema.ts` 하나.** 테이블을 바꾸려면:
  1. `schema.ts` 수정 → 2. `npm run db:generate` → 3. 생성된 `drizzle/*.sql` 확인 → 4. 같은 PR 에 포함 (커밋 타입 `db`)
- **TiDB 콘솔에서 직접 `ALTER`/`CREATE`/`DROP` 금지.** 다른 사람 환경이 깨진다.
- **개발할 때는 각자 자기 DB 를 쓴다** (예: `ddongmap_dev_semin`). 같은 클러스터에 DB 만 따로 만들고 `npm run db:migrate`.
- 이미 머지된 마이그레이션 파일은 수정하지 않는다. 고칠 게 있으면 새 마이그레이션을 만든다.
- 코드값(카테고리, 상태, 리뷰 태그 등)은 `schema.ts` 상단 상수로 관리한다.

## 환경변수

- 실제 값은 `.env.local` 에만 둔다 (git 에 안 올라감). 템플릿은 `.env.example`.
- 새 변수를 추가하면 `.env.example` 과 `src/lib/env.ts` 를 같은 PR 에서 갱신한다.
- 브라우저에 노출되는 값만 `NEXT_PUBLIC_` 접두사. 비밀번호·키에는 절대 붙이지 않는다.

## Git 규칙

### 브랜치

- `main` 은 항상 배포 가능한 상태. **직접 push 금지**, PR 로만 머지.
- 작업 브랜치: `타입/이슈번호-짧은설명` — 예: `feat/12-toilet-map`, `fix/31-review-rating`
- 머지는 **Squash merge** 만 사용 → PR 하나 = `main` 커밋 하나. 머지 후 브랜치 삭제.

### 커밋 / PR 제목 (Conventional Commits)

```
타입(범위): 설명
```

| 타입       | 용도                                        |
| ---------- | ------------------------------------------- |
| `feat`     | 새 기능                                     |
| `fix`      | 버그 수정                                   |
| `refactor` | 동작 변화 없는 코드 개선                    |
| `style`    | UI·CSS 변경 (코드 포맷팅만 바뀐 건 `chore`) |
| `db`       | 스키마·마이그레이션 변경                    |
| `docs`     | 문서                                        |
| `test`     | 테스트                                      |
| `chore`    | 설정, 패키지, 빌드                          |

- 범위: `map`, `toilet`, `review`, `community`, `report`, `bookmark`, `auth`, `common` (생략 가능)
- 타입은 영어, 설명은 한국어, 마침표 없이, 50자 안팎
- 예: `feat(review): 리뷰 작성 API 및 폼 추가`, `db(review): review_tags 테이블 추가`
- Squash merge 이므로 **PR 제목이 최종 커밋 메시지**가 된다. PR 제목은 반드시 규칙대로 (CI 가 검사).
- 커밋 템플릿: `npm install` 시 자동 설정됨 (`git config commit.template .gitmessage`).

### PR

- 이슈 먼저 만들고 작업. PR 본문에 `Closes #이슈번호`.
- 작게 (변경 400줄 안팎 넘으면 나누기). UI 변경은 스크린샷 첨부.
- **CI 통과는 필수.** 승인은 아래 기준에 따라 필요할 때만 받는다.

### 머지 규칙: 셀프 머지 + 머지 후 리뷰

머지는 작성자가 직접 한다. 승인 없이 머지해도 되는 PR 과 리뷰를 받아야 하는 PR 을 구분한다.

**셀프 머지 OK** — CI 통과하면 바로 머지

- 내가 맡은 기능 폴더(`features/내기능/`)와 그 화면·API(`app/` 의 해당 경로) 안에서만 바뀐 것
- 문서, 오타, 스타일(UI·CSS) 수정

**리뷰 1명 승인 후 머지** — PR 에 리뷰어 지정 + 팀 채널에 요청

- DB 스키마 변경 (`src/db/`, `drizzle/`)
- 공통 영역 (`src/components/`, `src/lib/`, 설정 파일, `package.json`, `.github/`)
- 로그인·권한·보안 관련 코드 (`features/auth/`, 세션, 미들웨어)
- 다른 사람이 맡은 기능을 건드린 것
- 애매하면 리뷰 받는다

**셀프 머지할 때 지킬 것**

1. 머지 전에 최신 `main` 을 내 브랜치에 받아와서(`git pull origin main`) 로컬에서 `npm run check` + 화면 확인
2. 머지하면 팀 채널에 PR 링크와 한 줄 요약 공유
3. 머지 후 문제가 생기면 머지한 사람이 바로 고치거나 되돌린다 (GitHub PR 화면의 Revert 버튼 또는 `git revert`)

**머지 후 리뷰**

- 셀프 머지된 PR 도 다른 팀원이 2~3일 안에 훑어보고 코멘트를 남긴다.
- 지적받은 내용은 다음 PR 에서 고친다 (머지된 PR 을 다시 열지 않는다).

> 실제 사용자가 생기면(정식 배포 후) 모든 PR 승인 필수로 바꾸는 것을 다시 논의한다.

### GitHub 저장소 설정 (관리자가 한 번만)

- Settings → General → Pull Requests: **Allow squash merging 만 체크**, **Automatically delete head branches** 체크
- Settings → Branches (또는 Rulesets) → `main`:
  - Require a pull request before merging — 체크, **Required approvals 는 0**
  - Require status checks to pass — `check`(CI), `lint-title`(PR 제목 검사) 선택
  - Block force pushes, 관리자 우회 금지

## AI 에이전트 작업 시 추가 규칙

- 작업을 끝내기 전에 `npm run check` 를 실행하고, 실패하면 고친 뒤 끝낸다.
- 요청받지 않은 커밋·push·PR 생성·브랜치 삭제는 하지 않는다.
- `.env*` 파일의 비밀 값을 읽어서 출력하거나 다른 파일·로그에 옮기지 않는다.
- DB 에 직접 쓰는 명령(`db:migrate`, `drizzle-kit push`, SQL 실행)은 사용자 확인 후에만 실행한다.
- 새 패키지를 추가하기 전에 이미 있는 것으로 해결되는지 먼저 확인한다.
