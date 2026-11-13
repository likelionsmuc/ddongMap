# 💩 똥지도 API 명세서 (MVP Phase 1)

> 기준 문서: [요구사항 명세서](./요구사항%20명세서.md)
> 상태: **초안** — 팀 리뷰 후 확정. 미정 사항은 [12. 결정 필요 사항](#12-결정-필요-사항)에 정리했다.

| 기능 (팀 기능 목록) | 섹션                                                                                              |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| 지도                | [4. 지도](#4-지도), [5. 화장실 상세](#5-화장실-상세)                                              |
| 화장실 등록         | [6. 화장실 등록](#6-화장실-등록)                                                                  |
| 화장실 리뷰         | [7. 화장실 리뷰](#7-화장실-리뷰)                                                                  |
| 화장실 제보         | [9. 신고 및 제보](#9-신고-및-제보), [10. 신호등](#10-위험-신호등-계산-로직-초기값--운영하며-조정) |
| 화장실 커뮤니티     | [8. 층별·성별 익명 커뮤니티](#8-층별성별-익명-커뮤니티)                                           |

---

## 0. 공통 규칙

### 0-1. 구현 방식 (AGENTS.md 규칙 그대로)

| 구분           | 구현                                         | 이 문서의 표기                          |
| -------------- | -------------------------------------------- | --------------------------------------- |
| 조회 (`GET`)   | `src/app/api/**/route.ts`                    | `GET /api/...`                          |
| 생성/수정/삭제 | `src/features/*/actions.ts` 의 Server Action | `ACTION` + 함수 이름 (+ 대응 REST 경로) |

- Server Action 도 외부에 공개된 API 다. **로그인·권한 확인과 zod 검증을 함수 안에서 직접** 한다.
- 대응 REST 경로는 "나중에 앱/외부 클라이언트용 Route Handler 로 열 때 쓸 경로"다. MVP 에서는 Server Action 만 만든다.

### 0-2. 응답 형식

**Route Handler** (`src/lib/api.ts`)

```jsonc
// 성공: 데이터를 그대로
{ "id": 1, "name": "본관 2층 여자 화장실" }

// 실패: HTTP 상태코드 + error 객체
{ "error": { "code": "NOT_FOUND", "message": "화장실을 찾을 수 없습니다." } }
```

**Server Action** — 예외를 던지지 않고 결과 객체를 반환한다 (`src/lib/action.ts` 의 `ActionResult<T>`).

```ts
type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; details?: unknown } };
```

### 0-3. 공통 에러 코드

| HTTP | code              | 상황                                                 |
| ---- | ----------------- | ---------------------------------------------------- |
| 400  | `INVALID_INPUT`   | zod 검증 실패 (`details` 에 issues)                  |
| 400  | `INVALID_STATE`   | 지금 상태에서 할 수 없는 동작 (상태 되돌리기 등)     |
| 401  | `UNAUTHORIZED`    | 로그인 필요                                          |
| 403  | `FORBIDDEN`       | 권한 없음 (남의 글 삭제, 관리자 전용 기능 등)        |
| 403  | `GENDER_REQUIRED` | 커뮤니티 이용 전 성별 설정 필요                      |
| 404  | `NOT_FOUND`       | 대상 없음 / 삭제됨 / 블라인드됨 / 다른 성별 커뮤니티 |
| 409  | `ALREADY_EXISTS`  | 중복 (이미 신고함, 이미 해결 확인함 등)              |
| 422  | `CONTENT_BLOCKED` | 욕설·비방·신상정보 필터에 걸림                       |
| 429  | `RATE_LIMITED`    | 짧은 시간 반복 요청 (`details.retryAfterSec`)        |
| 503  | `DB_UNAVAILABLE`  | DB 연결 실패                                         |

### 0-4. 형식 규칙

- JSON 키는 `camelCase`, 날짜는 ISO 8601 UTC 문자열 (`2026-11-12T05:30:00.000Z`).
- ID 는 숫자 (`bigint` → `number`). 경로의 ID 가 양의 정수가 아니면 `400`.
- 목록은 **커서 페이지네이션**: `?cursor=<마지막 id>&limit=20` → 응답 `{ items: [...], nextCursor: number | null }`.
- 문자열 입력은 앞뒤 공백을 자르고(trim) 길이를 검사한다. 공백만 있는 글은 `400`.
- **익명성 원칙**: 어떤 응답에도 `userId`, 닉네임, 프로필, 학번을 넣지 않는다. 작성자는 `author` 객체(아래 0-5)로만 표현한다.

### 0-5. 익명 작성자 표현

게시글 하나가 스레드 하나다. 글쓴이가 `익명 01` 이고, 그 글에 처음 댓글을 다는 사람부터 순서대로 `02`, `03`… 번호를 받는다. 같은 사람은 같은 스레드에서 항상 같은 번호를 쓴다.

```jsonc
"author": {
  "label": "익명 03",      // 화면에 그대로 표시
  "isPostAuthor": false,   // 글쓴이 표시용 (예: "익명 01 (작성자)")
  "isMine": true           // 내 글/댓글이면 삭제 버튼 노출
}
```

> 번호 매핑(`post_id`, `user_id` → `anon_no`)은 DB 에만 두고 응답으로는 내보내지 않는다.
> 리뷰 작성자는 번호 없이 `"익명"` 으로만 표시한다 (`{ label: "익명", isMine }`).

---

## 1. 코드값 (`src/db/schema.ts` 상단 상수로 추가)

```ts
/** 이용자 성별 — 커뮤니티 입장 기준 */
export const USER_GENDERS = ["MALE", "FEMALE"] as const;

/** 화장실 성별 구분 */
export const TOILET_GENDERS = ["MALE", "FEMALE", "ACCESSIBLE"] as const; // ACCESSIBLE = 장애인 화장실

/** 비품 상태 */
export const SUPPLY_STATUSES = ["AVAILABLE", "EMPTY", "UNKNOWN"] as const; // 있음 / 없음 / 확인 필요

/** 위험 신호등 */
export const SIGNAL_LEVELS = ["GREEN", "YELLOW", "ORANGE", "RED"] as const; // 양호 / 주의 / 불편 / 위험

/** 제보 유형 */
export const REPORT_TYPES = [
  "NO_PAPER", // 🧻 휴지 부족
  "BIDET_BROKEN", // 🚽 비데 고장
  "DIRTY", // 🧹 청결 문제
  "FACILITY_BROKEN", // 🛠️ 시설 고장
  "NO_SOAP", // 🧼 비누 부족
  "ETC", // ✏️ 기타 (내용 필수)
] as const;

/** 제보 처리 상태 */
export const REPORT_STATUSES = ["RECEIVED", "CHECKING", "RESOLVED"] as const; // 접수됨 / 확인 중 / 해결됨

/** 게시글·댓글 신고(블라인드) 사유 */
export const CONTENT_FLAG_REASONS = ["ABUSE", "PERSONAL_INFO", "SPAM", "ETC"] as const;
```

> 리뷰 태그는 기존 `REVIEW_TAGS` 를 그대로 쓴다. 화장실 등록 요청은 기존 `TOILET_STATUSES` 의 `PENDING` 을 쓴다.

---

## 2. API 목록 한눈에 보기

| #    | 기능              | 메서드 | 경로 / 함수                                   | 로그인   | 비고                     |
| ---- | ----------------- | ------ | --------------------------------------------- | -------- | ------------------------ |
| 1    | 인증              | GET    | `/api/auth/kakao`                             | -        | 카카오 로그인 시작       |
| 2    | 인증              | GET    | `/api/auth/kakao/callback`                    | -        | 세션 쿠키 발급           |
| 3    | 인증              | ACTION | `logout()`                                    | ✅       |                          |
| 4    | 인증              | GET    | `/api/me`                                     | ✅       | 내 계정 (본인만)         |
| 5    | 인증              | ACTION | `setMyGender()`                               | ✅       | 성별 최초 1회 설정       |
| 5-1  | 인증              | ACTION | `updateMyProfile()`                           | ✅       | 닉네임 (+ 성별 최초)     |
| 6    | 지도              | GET    | `/api/buildings`                              | -        | 건물·층 목록             |
| 7    | 지도              | GET    | `/api/toilets`                                | -        | **기존 API 확장**        |
| 8    | 지도              | GET    | `/api/toilets/nearby`                         | -        | 거리순                   |
| 9    | 상세              | GET    | `/api/toilets/{toiletId}`                     | -        |                          |
| 10   | 상세              | ACTION | `confirmSupplies()`                           | ✅       | "지금 확인했어요"        |
| 11   | 등록              | ACTION | `requestToilet()`                             | ✅       | 등록 (바로 지도 노출)    |
| 11-1 | 등록              | GET    | `/api/places`                                 | ✅       | 핀 주소·건물 이름 추천   |
| 12   | 등록              | GET    | `/api/me/toilet-requests`                     | ✅       | 내 등록 요청 목록        |
| 13   | 등록 (관리자)     | GET    | `/api/admin/toilets?status=PENDING`           | ✅ ADMIN | 검수 대기 목록           |
| 14   | 등록 (관리자)     | ACTION | `reviewToiletRequest()`                       | ✅ ADMIN | 승인 / 반려              |
| 15   | 리뷰              | GET    | `/api/toilets/{toiletId}/reviews`             | -        |                          |
| 16   | 리뷰              | ACTION | `upsertReview()`                              | ✅       | 1인 1리뷰, 수정 가능     |
| 17   | 리뷰              | ACTION | `deleteReview()`                              | ✅       | 본인/관리자              |
| 18   | 커뮤니티          | GET    | `/api/communities`                            | ✅       | 내 성별의 층 게시판 목록 |
| 19   | 커뮤니티          | GET    | `/api/communities/{buildingId}/{floor}/posts` | ✅       | 층 게시판 글 목록        |
| 20   | 커뮤니티          | GET    | `/api/posts/{postId}`                         | ✅       | 댓글 포함                |
| 21   | 커뮤니티          | ACTION | `createPost()`                                | ✅       |                          |
| 22   | 커뮤니티          | ACTION | `deletePost()`                                | ✅       | 본인/관리자              |
| 23   | 커뮤니티          | ACTION | `createComment()`                             | ✅       |                          |
| 24   | 커뮤니티          | ACTION | `deleteComment()`                             | ✅       | 본인/관리자              |
| 25   | 커뮤니티          | ACTION | `toggleLike()`                                | ✅       | 공감                     |
| 26   | 커뮤니티          | ACTION | `flagContent()`                               | ✅       | 게시글/댓글 신고         |
| 27   | 제보              | GET    | `/api/toilets/{toiletId}/reports`             | -        |                          |
| 28   | 제보              | ACTION | `createReport()`                              | ✅       | 3초 제보                 |
| 29   | 제보              | ACTION | `confirmReportResolved()`                     | ✅       | 이용자 해결 확인         |
| 30   | 제보 (관리자)     | ACTION | `updateReportStatus()`                        | ✅ ADMIN |                          |
| 31   | 인증              | ACTION | `withdraw()`                                  | ✅       | 회원 탈퇴                |
| 32   | 인증 (관리자)     | GET    | `/api/admin/users`                            | ✅ ADMIN | 사용자 목록              |
| 33   | 인증 (관리자)     | ACTION | `suspendUser()` / `unsuspendUser()`           | ✅ ADMIN | 정지 / 해제              |
| 34   | 커뮤니티 (관리자) | GET    | `/api/admin/blinded`                          | ✅ ADMIN | 블라인드 검토 목록       |
| 35   | 커뮤니티 (관리자) | ACTION | `moderateContent()`                           | ✅ ADMIN | 블라인드 해제 / 삭제     |
| 36   | 제보 (관리자)     | GET    | `/api/admin/reports`                          | ✅ ADMIN | 전체 제보 처리 목록      |

---

## 3. 인증

> 이미 `users` 테이블이 카카오 로그인 기준으로 있다. **지도·상세·리뷰·제보 조회는 비로그인, 쓰기와 커뮤니티는 로그인 필수**다 (어뷰징 방지를 계정 기준으로, 커뮤니티는 성별 확인을 위해).

### 3-1. `GET /api/auth/kakao`

카카오 인가 페이지로 302 리다이렉트. `?redirect=/toilets/12` 로 로그인 후 돌아갈 경로 지정.

- `redirect` 는 `/` 로 시작하고 `//` 로 시작하지 않는 같은 출처 경로만 허용 (오픈 리다이렉트 방지). 아니면 `/` 로 보낸다.
- 동의 항목에 **성별(선택)** 을 요청한다.

### 3-2. `GET /api/auth/kakao/callback`

카카오 `code` 로 토큰 교환 → `users` upsert → httpOnly 세션 쿠키 발급 → `redirect` 경로로 302.

- 카카오가 성별을 주면 **처음 가입할 때만** `users.gender` 에 저장한다. 이미 성별이 있으면 덮어쓰지 않는다.
- `state` 값이 다르거나 `code` 가 없으면 `/login?error=kakao` 로 302.
- 탈퇴(`deleted_at`)한 계정이 다시 로그인하면 새 계정으로 취급하지 않고 `/login?error=withdrawn` 로 보낸다 → [12. 결정 필요 사항](#12-결정-필요-사항) 7번.
- 관리자가 정지(`suspended_at`)한 계정은 `/login?error=suspended` 로 보낸다 (세션 발급 안 함).
- **처음 가입한 경우** 돌아갈 경로에 `?welcome=1` 을 붙인다. 화면은 이것을 보고 닉네임·성별 설정 창(3-5-1)을 띄운 뒤 주소에서 지운다.
- 닉네임은 가입할 때만 카카오 값으로 채운다. 다시 로그인해도 사용자가 바꾼 닉네임을 덮어쓰지 않는다 (프로필 사진만 갱신).

### 3-3. `ACTION logout()`

세션 쿠키 삭제. 반환 `{ ok: true, data: null }`. 이미 로그아웃 상태여도 성공.

### 3-4. `GET /api/me`

로그인한 본인의 정보. 커뮤니티에는 절대 노출되지 않는 값이다.

```json
{ "id": 7, "nickname": "카카오닉네임", "role": "USER", "gender": "FEMALE" }
```

- `gender` 가 `null` 이면 프론트에서 닉네임·성별 설정 창(3-5-1)을 띄운다. "나중에" 를 누르면 그 방문 동안은 다시 띄우지 않는다.

| 에러 | 상황                                 |
| ---- | ------------------------------------ |
| 401  | 로그인 안 됨 / 탈퇴·정지된 계정 세션 |

### 3-5. `ACTION setMyGender(input)` — 성별 최초 설정

대응 REST: `PUT /api/me/gender`

```ts
{
  gender: "MALE" | "FEMALE";
}
```

반환: 3-4 형식.

- **처음 한 번만** 설정할 수 있다. 이미 설정돼 있으면 같은 값이어도 `409 ALREADY_EXISTS` (변경은 관리자 문의).

### 3-5-1. `ACTION updateMyProfile(input)` — 닉네임 (+ 성별 최초 설정)

대응 REST: `PATCH /api/me`

첫 로그인 설정 창과 "내 정보" 의 닉네임 변경에서 쓴다.

```ts
{
  nickname: string; // 앞뒤 공백 제거 후 2~20자. 언제든 바꿀 수 있다
  gender?: "MALE" | "FEMALE"; // 아직 없을 때만. 이미 있으면 보내지 않거나 같은 값만
}
```

반환: 3-4 형식.

- 닉네임은 본인에게만 보인다 (리뷰·커뮤니티는 익명이라 닉네임을 내보내지 않는다). 중복 검사는 하지 않는다.
- 욕설·개인정보가 들어가면 `422 CONTENT_BLOCKED`, `"탈퇴한 사용자"` 는 `400`.
- 이미 정해진 성별과 다른 값을 보내면 `409 ALREADY_EXISTS`. 동시 요청으로 성별이 먼저 정해졌으면 닉네임도 바꾸지 않고 `409`.

### 3-6. `ACTION withdraw(input)` — 회원 탈퇴

대응 REST: `DELETE /api/me`

```ts
{
  confirm: true; // 실수로 호출되지 않도록 필수
}
```

반환 `{ ok: true, data: null }`. 세션 쿠키도 지운다.

- `users.deleted_at` 을 채우고 닉네임은 `"탈퇴한 사용자"`, 프로필 사진은 `null` 로 지운다.
- 행 자체는 남긴다: 같은 카카오 계정의 재가입을 막는 데 `provider_id` 가 필요하다 (12장 7번). 작성한 글·리뷰는 익명이라 그대로 둔다.

### 3-7. `GET /api/admin/users` — 사용자 목록 (관리자)

**Query**: `suspended`(`true`/`false`, 없으면 전체), `cursor`, `limit`. 탈퇴한 사용자는 빼고 최신 가입순.

```json
{
  "items": [
    {
      "id": 9,
      "nickname": "카카오닉네임",
      "role": "USER",
      "gender": "MALE",
      "createdAt": "…",
      "suspendedAt": null,
      "suspendReason": null
    }
  ],
  "nextCursor": null
}
```

### 3-8. `ACTION suspendUser(input)` / `ACTION unsuspendUser(input)` — 정지 / 해제 (관리자)

대응 REST: `POST /api/admin/users/{userId}/suspension`, `DELETE …/suspension`

```ts
suspendUser({ userId: number; reason: string /* 1~200자 */ })
unsuspendUser({ userId: number })
```

반환 `{ id, suspendedAt, suspendReason }`.

- 정지되면 **기존 세션도 바로 막힌다** (요청마다 DB 에서 확인). 로그인도 `/login?error=suspended`.
- 관리자는 정지할 수 없다 (`403`). 없는/탈퇴한 사용자 `404`. 이미 정지됐거나 정지 안 된 사용자를 해제하면 `400 INVALID_STATE`.
- 정지할 사용자 ID 는 8-9 블라인드 목록의 `authorId` 나 3-7 목록에서 찾는다.

---

## 4. 지도

### 4-1. `GET /api/buildings`

교내 건물과 층 목록 (지도 필터, 커뮤니티 층 선택에 같이 쓴다).

```json
[
  {
    "id": 1,
    "name": "본관",
    "latitude": 37.6024,
    "longitude": 126.9551,
    "floors": ["B1", "1", "2", "3"]
  }
]
```

- 층 표기는 문자열: 지하는 `B1`, `B2`…, 지상은 `1`, `2`… (정규식 `^(B[1-9]|[1-9][0-9]?)$`).

### 4-2. `GET /api/toilets` — 지도 영역 안의 화장실 (기존 API 확장)

**Query**

| 이름         | 타입   | 필수 | 설명                             |
| ------------ | ------ | ---- | -------------------------------- |
| `swLat`      | number | ✅   | 남서쪽 위도 (기존)               |
| `swLng`      | number | ✅   | 남서쪽 경도 (기존)               |
| `neLat`      | number | ✅   | 북동쪽 위도 (기존)               |
| `neLng`      | number | ✅   | 북동쪽 경도 (기존)               |
| `gender`     | enum   | -    | `MALE` / `FEMALE` / `ACCESSIBLE` |
| `buildingId` | number | -    | 특정 건물만                      |

**Response 200** — 핀을 그리는 데 필요한 최소 정보만 (최대 500개, 기존과 동일)

```json
[
  {
    "id": 12,
    "buildingId": 1,
    "buildingName": "본관",
    "floor": "2",
    "gender": "FEMALE",
    "latitude": 37.6024,
    "longitude": 126.9551,
    "signal": "YELLOW",
    "paper": "EMPTY",
    "hasBidet": true,
    "rating": 3.8
  }
]
```

**엣지 케이스**

- 좌표 4개 중 하나라도 없음 / 숫자 아님 / 범위 밖 / 남서>북동 → `400`.
- 영역이 너무 넓으면(위도·경도 차이 0.5도 초과) `400` — 캠퍼스 앱이라 넓은 조회가 필요 없고 DB 부하를 막는다.
- `PENDING`, `CLOSED` 화장실은 내려주지 않는다.
- 리뷰가 없으면 `rating: null`.

### 4-3. `GET /api/toilets/nearby` — 내 주변 화장실 (거리순)

**Query**

| 이름     | 타입   | 필수 | 설명          |
| -------- | ------ | ---- | ------------- |
| `lat`    | number | ✅   | 현재 위도     |
| `lng`    | number | ✅   | 현재 경도     |
| `gender` | enum   | -    |               |
| `limit`  | number | -    | 기본 10, 1~30 |

**Response 200** — 4-2 항목에 `distanceM`(직선 거리, m, 정수) 추가, 가까운 순.

```json
[
  {
    "id": 12,
    "buildingId": 1,
    "buildingName": "본관",
    "floor": "2",
    "gender": "FEMALE",
    "signal": "GREEN",
    "distanceM": 84
  }
]
```

- 반경 2km 안에서만 찾는다. 없으면 빈 배열 `[]` (캠퍼스 밖에서 열었을 때).
- 거리가 같으면 `id` 오름차순.

> 🔒 **위치 데이터 최소화**: `lat`/`lng` 는 계산에만 쓰고 **DB·로그에 남기지 않는다.**
> TiDB 는 GIS 미지원 → 위경도 범위로 후보를 줄인 뒤 하버사인 공식으로 거리 계산.

---

## 5. 화장실 상세

### 5-1. `GET /api/toilets/{toiletId}`

**Response 200**

```json
{
  "id": 12,
  "building": { "id": 1, "name": "본관" },
  "floor": "2",
  "gender": "FEMALE",
  "locationNote": "엘리베이터 오른쪽 복도 끝",
  "latitude": 37.6024,
  "longitude": 126.9551,
  "signal": {
    "level": "YELLOW",
    "openReportCount": 2,
    "updatedAt": "2026-11-12T05:30:00.000Z"
  },
  "supplies": {
    "paper": { "status": "EMPTY", "lastCheckedAt": "2026-11-12T05:25:00.000Z" },
    "soap": { "status": "AVAILABLE", "lastCheckedAt": "2026-11-12T03:10:00.000Z" },
    "bidet": { "hasBidet": true, "working": true, "lastCheckedAt": null }
  },
  "cleanliness": { "average": 3.8, "count": 41 },
  "stallCount": 4,
  "privacy": { "isSingleRoom": false, "partitionNote": "칸막이 바닥까지 막힘" },
  "accessibility": { "isAccessible": false, "nearElevator": true }
}
```

- `lastCheckedAt` 은 화면에서 "5분 전 확인됨"처럼 상대 시간으로 보여준다. 한 번도 확인 안 됐으면 `null` 이고 상태는 `UNKNOWN`.
- 비품 상태가 마지막 확인 후 **6시간이 지나면** 응답에서 `UNKNOWN` (확인 필요)으로 내려준다. DB 값은 그대로 둔다.
- 커뮤니티 링크는 `building.id` + `floor` 로 만든다 (8-2).

| 에러 | 상황                           |
| ---- | ------------------------------ |
| 400  | `toiletId` 가 양의 정수가 아님 |
| 404  | 없음 또는 `status != ACTIVE`   |

### 5-2. `ACTION confirmSupplies(input)` — "지금 확인했어요"

대응 REST: `POST /api/toilets/{toiletId}/supply-checks`

```ts
{
  toiletId: number;
  paper?: "AVAILABLE" | "EMPTY";
  soap?: "AVAILABLE" | "EMPTY";
  bidetWorking?: boolean;
} // 셋 중 최소 1개 필수
```

반환: 갱신된 `supplies` 객체 (5-1 형식).

- 현장에서 비품 상태를 한 번에 갱신하는 버튼. `lastCheckedAt` 을 최신으로 유지하는 주된 수단이다.
- `EMPTY` 로 확인해도 제보를 자동 생성하지 **않는다** (중복 가중 방지).
- `AVAILABLE`(또는 `bidetWorking: true`) 로 확인하면 해당 유형(`NO_PAPER`/`NO_SOAP`/`BIDET_BROKEN`)의 열린 제보에 "해결 확인" 1표를 더한다 (9-3 규칙 그대로).
- 비데가 없는 화장실에 `bidetWorking` 을 보내면 `400`.

| 에러 | 상황                                       |
| ---- | ------------------------------------------ |
| 400  | 항목이 하나도 없음 / 비데 없는데 비데 상태 |
| 401  | 비로그인                                   |
| 404  | 화장실 없음                                |
| 429  | 같은 사용자·같은 화장실 5분에 1회 초과     |

---

## 6. 화장실 등록

> **MVP: 검수 없이 바로 등록한다** (`status: ACTIVE`, 등록 즉시 지도에 보임). 기존 스키마의 `source: USER`, `created_by` 를 그대로 쓴다. 관리자 검수 API(6-3 이후)는 남겨 두었지만 MVP 화면에서는 쓰지 않는다.

### 6-1. `ACTION requestToilet(input)` — 등록

대응 REST: `POST /api/toilets`

등록 화면은 배달 앱처럼 **가운데 핀을 고정하고 지도를 끌어서** 화장실 위치를 맞춘다. 처음 위치는 내 위치, 없으면 기본 위치(상명대 천안캠퍼스)다. **지역 제한은 없다.**
핀 근처(80m) 건물을 고르거나, 목록에 없으면 새 건물 이름을 적는다. 주소와 건물 이름은 6-1-1 로 **자동으로 채우고 사용자가 고칠 수 있다.** 층은 숫자로 적고 "지하" 를 체크하면 지하층이다.

**빠른 추가:** 지도에서 건물 상세를 열면 층·구분만 골라 같은 건물에 화장실을 더할 수 있다. 이때는 `buildingId` + 건물 좌표를 그대로 보낸다 (주소 칸 없음).

```ts
{
  buildingId?: number; // 이미 있는 건물
  newBuildingName?: string; // 목록에 없는 건물 (2~50자) — buildingId 와 둘 중 하나만
  floor: string; // "B1"~"B9", "1"~"99"
  gender: "MALE" | "FEMALE" | "ACCESSIBLE";
  latitude: number; // 핀 위치
  longitude: number;
  address?: string; // 0~255자. 사용자가 자동 주소를 고친 경우만 보낸다
  locationNote?: string; // 0~100자
  hasBidet?: boolean;
  stallCount?: number; // 1~30
}
```

반환: `{ id: number; buildingId: number; status: "ACTIVE" }`

**처리 규칙**

- `newBuildingName` 과 같은 이름의 건물이 이미 있으면 새로 만들지 않고 그 건물에 등록한다. 단 그 건물이 핀에서 **300m 넘게** 떨어져 있으면 다른 곳의 같은 이름 건물이므로 `409` (`details.buildingId`) — 동네·학교 이름을 붙여 다르게 적게 한다 (건물 이름은 전체에서 유일).
- 새 건물은 핀 위치에 만든다. 단, 핀 **30m 안에 다른 건물**이 있으면 `409` (`details.buildingId` — 그 건물을 고르게 한다).
- 기존 건물이면 핀이 건물에서 **300m 넘게** 떨어져 있을 때 `400` (잘못 찍은 핀 방지).
- 건물 `floors` 에 없는 층이면 등록하면서 층 목록에 추가한다 (아래층부터 정렬).
- 주소(`road_address`, `lot_address`)는 서버가 핀 좌표로 카카오 로컬 API 에 조회해 저장한다 (실패하면 null). `address` 를 보냈으면 그 값을 `road_address` 자리에 저장한다.
- 같은 건물·층·성별 화장실이 이미 `ACTIVE` 또는 `PENDING` 이면 `409 ALREADY_EXISTS` (`details.toiletId` 에 기존 ID).
- 한 사람이 24시간 동안 등록할 수 있는 화장실은 5개까지 (`429`).

| 에러 | 상황                                                     |
| ---- | -------------------------------------------------------- |
| 400  | 검증 실패 / 건물에서 너무 멂                             |
| 401  | 비로그인                                                 |
| 404  | `buildingId` 건물 없음                                   |
| 409  | 같은 위치 화장실 이미 있음 / 새 건물 바로 옆에 건물 있음 |
| 409  | 같은 이름 건물이 다른 곳(300m 밖)에 있음                 |
| 429  | 24시간 안에 5개 넘게 등록                                |

### 6-1-1. `GET /api/places?lat=..&lng=..` — 핀 위치 주소 + 건물 이름 추천

등록 화면에서 지도가 멈추면(0.5초 뒤) 호출한다. 로그인 필요, 좌표가 잘못되면 `400`. 좌표는 조회에만 쓰고 저장하지 않는다.

```ts
{
  roadAddress: string | null;
  lotAddress: string | null;
  suggestions: string[]; // 건물 이름 추천, 가까운 순 최대 5개 (첫 번째 값을 이름 칸에 미리 채운다)
}
```

- 이름 추천: 좌표→주소 결과의 `building_name` 이 캠퍼스·단지처럼 큰 곳 이름이면(예: "상명대학교천안캠퍼스") 그 이름(과 "OO대학교")으로 핀 80m 안 장소를 검색해, 그 이름 뒤에 붙은 "…관/홀/센터/동/빌딩…" 건물 이름을 뽑는다 (예: "한누리관"). 못 찾으면 `building_name` 자체(예: "천안역"), 그것도 없으면 빈 배열.

- 서버 환경변수 `KAKAO_REST_API_KEY` 로 카카오 로컬 API(`coord2address`, `search/keyword`)를 부른다. 키가 없거나 카카오가 실패하면 빈 값으로 응답한다 (등록은 계속 가능).

### 6-2. `GET /api/me/toilet-requests` — 내 등록 요청

```json
[
  {
    "id": 40,
    "buildingName": "본관",
    "floor": "3",
    "gender": "MALE",
    "status": "PENDING",
    "rejectReason": null,
    "createdAt": "2026-11-12T05:30:00.000Z"
  }
]
```

- 반려된 요청은 `status: "CLOSED"` + `rejectReason`.

### 6-3. `GET /api/admin/toilets?status=PENDING` — 검수 대기 목록 (관리자)

`status` 기본 `PENDING`. 오래된 순. 응답 항목은 6-2 형식 + 좌표·`locationNote`.

| 에러 | 상황       |
| ---- | ---------- |
| 401  | 비로그인   |
| 403  | ADMIN 아님 |

### 6-4. `ACTION reviewToiletRequest(input)` — 승인 / 반려 (관리자)

대응 REST: `PATCH /api/admin/toilets/{toiletId}`

```ts
{ toiletId: number; decision: "APPROVE" } | { toiletId: number; decision: "REJECT"; reason: string /* 1~200자 */ }
```

- `PENDING` 이 아닌 화장실이면 `400 INVALID_STATE`.
- 승인하면 `ACTIVE`, 신호등 `GREEN`, 비품 `UNKNOWN` 으로 시작.

---

## 7. 화장실 리뷰

> 기존 `reviews`, `review_tags` 테이블을 쓴다. **화장실당 1인 1리뷰**, 다시 쓰면 수정된다. `rating` 이 곧 청결도 점수(1~5)이고, 상세의 `cleanliness` 는 `toilets.rating_sum / review_count` 로 계산한다.
> 사진(`review_images`)은 스토리지가 정해지지 않아 MVP 에서 뺀다.

### 7-1. `GET /api/toilets/{toiletId}/reviews`

**Query**: `cursor`, `limit`(기본 20, 1~50)

```json
{
  "summary": {
    "average": 3.8,
    "count": 41,
    "tagCounts": { "HAS_PAPER": 12, "CLEAN": 20, "DIRTY": 3 }
  },
  "myReview": { "id": 88, "rating": 4, "content": "깨끗해요", "tags": ["CLEAN"] },
  "items": [
    {
      "id": 90,
      "author": { "label": "익명", "isMine": false },
      "rating": 5,
      "content": "비데 따뜻함",
      "tags": ["HAS_BIDET", "CLEAN"],
      "createdAt": "2026-11-12T05:30:00.000Z",
      "updatedAt": "2026-11-12T05:30:00.000Z"
    }
  ],
  "nextCursor": null
}
```

- 최신순. `myReview` 는 로그인 + 작성한 경우만, 아니면 `null`. `summary` 는 첫 페이지(`cursor` 없음)에만 넣는다.
- 리뷰가 없으면 `average: null`, `count: 0`, `items: []`.

| 에러 | 상황        |
| ---- | ----------- |
| 404  | 화장실 없음 |

### 7-2. `ACTION upsertReview(input)` — 작성 / 수정

대응 REST: `PUT /api/toilets/{toiletId}/reviews/me`

```ts
{
  toiletId: number;
  rating: 1 | 2 | 3 | 4 | 5;
  content?: string; // trim 후 0~300자, 빈 문자열은 null 로 저장
  tags?: ReviewTag[]; // 최대 5개, 중복 제거
}
```

반환: `{ review: 리뷰 항목; summary: { average; count } }`

**엣지 케이스**

- 서로 반대되는 태그를 같이 고르면 `400`: `HAS_PAPER` + `NO_PAPER`, `CLEAN` + `DIRTY`.
- 수정이면 `rating_sum` 에 **차이만큼**만 더한다 (`review_count` 는 그대로). 새 리뷰면 `rating_sum += rating`, `review_count += 1`. 같은 트랜잭션.
- 동시에 두 번 눌러도 `(toilet_id, user_id)` 유니크 인덱스로 리뷰는 하나만 남는다.
- `content` 는 커뮤니티와 같은 금칙어·신상정보 필터를 거친다 (`422`).

| 에러 | 상황                            |
| ---- | ------------------------------- |
| 400  | 검증 실패 / 반대 태그 동시 선택 |
| 401  | 비로그인                        |
| 404  | 화장실 없음 / 비활성            |
| 422  | 필터에 걸림                     |
| 429  | 1분에 5회 초과 수정             |

### 7-3. `ACTION deleteReview(input)`

대응 REST: `DELETE /api/reviews/{reviewId}`

```ts
{
  reviewId: number;
}
```

- 본인 또는 ADMIN. 실제 삭제 (태그는 cascade). 같은 트랜잭션에서 `rating_sum -= rating`, `review_count -= 1`.
- 없는 리뷰면 `404`, 남의 리뷰면 `403`.

---

## 8. 층별·성별 익명 커뮤니티

> 📌 **팀 합의 (2026-11-12):** 커뮤니티는 **건물 층 × 성별(남/여)** 단위로 나눈다. 다른 성별 커뮤니티는 읽기·쓰기 모두 불가.
> 1단계는 비실시간 게시글/댓글. 댓글은 1단계 깊이(대댓글 없음).

**접근 규칙 (모든 커뮤니티 API 공통)**

1. 로그인 안 됨 → `401 UNAUTHORIZED`
2. `users.gender` 가 없음 → `403 GENDER_REQUIRED` (프론트는 3-5 성별 설정으로 보냄)
3. 다른 성별 게시판의 글·댓글 → **`404 NOT_FOUND`** (`403` 을 주면 글이 있다는 사실이 드러나므로)
4. 성별은 **요청 값이 아니라 세션 사용자의 `gender`** 로 정한다. 클라이언트가 성별을 보내는 파라미터는 없다.
5. `ADMIN` 은 검토를 위해 모든 게시판을 볼 수 있다 (`?gender=` 로 지정, ADMIN 이 아니면 무시).

### 8-1. `GET /api/communities` — 층 게시판 목록

**Query**: `buildingId` (선택)

```json
[
  {
    "buildingId": 1,
    "buildingName": "본관",
    "floor": "2",
    "gender": "FEMALE",
    "postCount": 18,
    "lastPostAt": "2026-11-12T05:20:00.000Z"
  }
]
```

- 모든 건물·층을 내 성별 기준으로 내려준다. 글이 없는 층도 `postCount: 0`, `lastPostAt: null` 로 포함 (층별 입장 화면에서 빈 층도 보여야 하므로).

### 8-2. `GET /api/communities/{buildingId}/{floor}/posts` — 층 게시판 글 목록

**Query**: `cursor`, `limit`(기본 20, 1~50), `sort` = `latest`(기본) | `popular`

```json
{
  "board": { "buildingId": 1, "buildingName": "본관", "floor": "2", "gender": "FEMALE" },
  "items": [
    {
      "id": 301,
      "author": { "label": "익명 01", "isPostAuthor": true, "isMine": false },
      "content": "혹시 여기 휴지 다 떨어졌나요?",
      "likeCount": 3,
      "likedByMe": false,
      "commentCount": 3,
      "createdAt": "2026-11-12T05:20:00.000Z"
    }
  ],
  "nextCursor": 288
}
```

- `popular` 는 최근 7일 글을 `likeCount` 내림차순(같으면 최신순)으로. `popular` 에서는 커서 대신 `limit` 만 쓴다.

| 에러 | 상황                                |
| ---- | ----------------------------------- |
| 400  | `floor` 형식 오류 / `limit` 범위 밖 |
| 401  | 비로그인                            |
| 403  | `GENDER_REQUIRED`                   |
| 404  | 건물 없음 / 그 건물에 없는 층       |

### 8-3. `GET /api/posts/{postId}` — 게시글 + 댓글 전체

```json
{
  "id": 301,
  "board": { "buildingId": 1, "buildingName": "본관", "floor": "2", "gender": "FEMALE" },
  "author": { "label": "익명 01", "isPostAuthor": true, "isMine": false },
  "content": "혹시 여기 휴지 다 떨어졌나요?",
  "likeCount": 3,
  "likedByMe": false,
  "createdAt": "2026-11-12T05:20:00.000Z",
  "comments": [
    {
      "id": 9001,
      "author": { "label": "익명 02", "isPostAuthor": false, "isMine": false },
      "content": "네 ㅠㅠ 마지막 칸도 없어요.",
      "likeCount": 1,
      "likedByMe": false,
      "isDeleted": false,
      "createdAt": "2026-11-12T05:22:00.000Z"
    }
  ]
}
```

- 댓글은 오래된 순. 삭제·블라인드된 댓글은 순서 유지를 위해 `isDeleted: true`, `content: null`, `author.label: "삭제된 댓글"`, `likeCount: 0` 으로 내려준다.

| 에러 | 상황                                              |
| ---- | ------------------------------------------------- |
| 401  | 비로그인                                          |
| 403  | `GENDER_REQUIRED`                                 |
| 404  | 없음 / 삭제됨 / 블라인드됨 / **다른 성별 게시판** |

### 8-4. `ACTION createPost(input)`

대응 REST: `POST /api/communities/{buildingId}/{floor}/posts`

```ts
{
  buildingId: number;
  floor: string;
  content: string; // trim 후 1~500자
}
```

반환: 8-2 의 게시글 항목 1개. 게시판 성별은 작성자의 `gender`.

| 에러 | 상황                            |
| ---- | ------------------------------- |
| 400  | 검증 실패                       |
| 401  | 비로그인                        |
| 403  | `GENDER_REQUIRED`               |
| 404  | 건물 없음 / 없는 층             |
| 422  | `CONTENT_BLOCKED` — 필터에 걸림 |
| 429  | 10분에 5개 초과                 |

### 8-5. `ACTION deletePost(input)` / `ACTION deleteComment(input)`

대응 REST: `DELETE /api/posts/{postId}`, `DELETE /api/comments/{commentId}`

```ts
{ postId: number } / { commentId: number }
```

- 본인 또는 `ADMIN` 만 (`403`). soft delete (`deleted_at`). 이미 삭제됐으면 `404`.
- 게시글을 지우면 댓글도 목록에서 사라진다 (DB 에는 남김). 댓글을 지우면 `comment_count - 1`.

### 8-6. `ACTION createComment(input)`

대응 REST: `POST /api/posts/{postId}/comments`

```ts
{
  postId: number;
  content: string; // trim 후 1~300자
}
```

반환: 8-3 의 댓글 항목 1개 (익명 번호가 정해진 상태).

- 다른 성별 게시판 글이면 `404` (8장 접근 규칙).
- 익명 번호는 트랜잭션 안에서 "이 스레드에 내 번호가 있으면 재사용, 없으면 최대값+1" 로 정한다. 동시 요청 대비 `(post_id, user_id)` 와 `(post_id, anon_no)` 에 유니크 인덱스, 충돌 시 1회 재시도.
- 레이트 리밋: 1분에 10개. 나머지 에러는 8-4 와 같다.

### 8-7. `ACTION toggleLike(input)` — 공감

대응 REST: `PUT` / `DELETE /api/{posts|comments}/{id}/like`

```ts
{
  targetType: "POST" | "COMMENT";
  targetId: number;
  liked: boolean;
}
```

반환 `{ likeCount: number; likedByMe: boolean }`

- 멱등 동작: 이미 공감한 상태에서 `liked: true` 를 보내도 에러 없이 현재 상태를 반환한다.
- 자기 글·댓글에는 공감 불가 (`403`).
- 삭제된 글·댓글, 다른 성별 게시판은 `404`.

### 8-8. `ACTION flagContent(input)` — 게시글/댓글 신고

대응 REST: `POST /api/{posts|comments}/{id}/flags`

```ts
{
  targetType: "POST" | "COMMENT";
  targetId: number;
  reason: "ABUSE" | "PERSONAL_INFO" | "SPAM" | "ETC";
}
```

- 1인 1회 (`409 ALREADY_EXISTS`). 자기 글은 신고 불가 (`403`).
- **서로 다른 사용자 3명** 이상 신고하면 자동 블라인드 → 관리자 검토 대기 (8-9, 8-10).
- 작성 시점 자동 필터: 금칙어 목록 + 전화번호·학번(숫자 8~10자리)·이메일 패턴이 들어가면 `422 CONTENT_BLOCKED` 로 저장 자체를 막는다.

### 8-9. `GET /api/admin/blinded` — 블라인드 검토 목록 (관리자)

**Query**: `targetType`(`POST`/`COMMENT`, 기본 `POST`), `cursor`, `limit`. 지워진 것과, 글이 지워진 댓글은 빠진다.

```json
{
  "items": [
    {
      "targetType": "POST",
      "id": 31,
      "postId": 31,
      "buildingId": 1,
      "floor": "2",
      "gender": "FEMALE",
      "authorId": 9,
      "content": "…",
      "createdAt": "…",
      "flags": { "ABUSE": 2, "SPAM": 1 }
    }
  ],
  "nextCursor": null
}
```

- `authorId` 는 정지 처리를 위해 **관리자 응답에만** 넣는다. 일반 사용자 응답에는 절대 넣지 않는다 (0-5).

### 8-10. `ACTION moderateContent(input)` — 블라인드 처리 (관리자)

```ts
{
  targetType: "POST" | "COMMENT";
  targetId: number;
  decision: "UNBLIND" | "DELETE";
}
```

반환 `{ ok: true, data: null }`.

- `UNBLIND`: 블라인드를 풀고 **신고 기록도 지운다** (그대로 두면 다음 신고 한 번에 다시 블라인드되므로).
- `DELETE`: 삭제(soft delete). 댓글이면 글의 댓글 수도 줄인다.
- 블라인드되지 않은 대상은 `400 INVALID_STATE` (일반 삭제는 8-5). 없거나 지워졌으면 `404`.

---

## 9. 신고 및 제보

> 제보와 신호등은 성별과 관계없이 모두에게 공개한다 (시설 정보이므로).

### 9-1. `GET /api/toilets/{toiletId}/reports`

**Query**: `status`(쉼표로 여러 개, 기본 `RECEIVED,CHECKING`), `cursor`, `limit`

```json
{
  "items": [
    {
      "id": 55,
      "type": "NO_PAPER",
      "content": null,
      "status": "RECEIVED",
      "duplicateCount": 4,
      "resolveVotes": 1,
      "resolveVotesRequired": 2,
      "createdAt": "2026-11-12T05:10:00.000Z",
      "lastReportedAt": "2026-11-12T05:28:00.000Z",
      "resolvedAt": null
    }
  ],
  "nextCursor": null
}
```

- 제보자는 노출하지 않는다. `duplicateCount` = 이 제보에 "나도 겪었어요"로 합쳐진 인원 수.

### 9-2. `ACTION createReport(input)` — 3초 제보

대응 REST: `POST /api/toilets/{toiletId}/reports`

```ts
{ toiletId: number; type: ReportType; content?: string } // type = "ETC" 면 content 1~200자 필수
```

반환

```ts
{
  report: Report; // 9-1 항목
  merged: boolean;
  signal: SignalLevel;
}
```

- **중복 합치기**: 같은 화장실·같은 유형의 열린 제보(`RECEIVED`/`CHECKING`)가 있으면 기존 제보에 합친다 (`merged: true`, `duplicateCount + 1`). `ETC` 는 내용이 제각각이라 합치지 않는다.
- 같은 사용자가 같은 제보에 다시 합치면 카운트를 올리지 않는다 (`merged: true` 로 성공 응답만).
- 비데가 없는 화장실에 `BIDET_BROKEN` → `400`.
- `NO_PAPER`/`NO_SOAP` 제보는 해당 비품 상태를 `EMPTY` 로 바꾸고 `lastCheckedAt` 을 갱신한다.
- 응답에 바뀐 신호등 `signal` 을 같이 돌려줘서 지도 핀을 바로 갱신한다.

| 에러 | 상황                                                            |
| ---- | --------------------------------------------------------------- |
| 400  | `ETC` 인데 `content` 없음 / 비데 없는데 비데 고장               |
| 401  | 비로그인                                                        |
| 404  | 화장실 없음 / 비활성                                            |
| 422  | `content` 가 필터에 걸림                                        |
| 429  | 같은 화장실·같은 유형 10분 내 재제보 / 1시간에 10건 초과 (전체) |

### 9-3. `ACTION confirmReportResolved(input)` — 이용자 해결 확인

대응 REST: `POST /api/reports/{reportId}/resolve-votes`

```ts
{
  reportId: number;
}
```

반환: 갱신된 제보 (9-1 항목).

- **서로 다른 사용자 2명**이 확인하면 `RESOLVED` 로 바뀌고 신호등을 다시 계산한다.
- 그 제보를 낸(또는 합친) 사람은 확인할 수 없다 (`403`).
- 이미 확인했으면 `409`, 이미 해결됐으면 `400 INVALID_STATE`.

### 9-4. `ACTION updateReportStatus(input)` — 관리자

대응 REST: `PATCH /api/admin/reports/{reportId}`

```ts
{
  reportId: number;
  status: "CHECKING" | "RESOLVED";
}
```

- `role = ADMIN` 만 (`403`). 관리자는 표 없이 바로 `RESOLVED` 로 바꿀 수 있다.
- 상태는 앞으로만 간다: `RECEIVED → CHECKING → RESOLVED` (`RECEIVED → RESOLVED` 도 허용). 같은 상태로 바꾸거나 되돌리면 `400 INVALID_STATE`.

### 9-5. `GET /api/admin/reports` — 전체 제보 처리 목록 (관리자)

**Query**: 9-1 과 같음 (`status` 기본 `RECEIVED,CHECKING`, `cursor`, `limit`). 모든 화장실의 제보를 최신순으로.

응답 항목은 9-1 형식에 `toiletId` 와 `toilet: { name, buildingId, floor, gender, signalLevel }` 이 더해진다.

---

## 10. 위험 신호등 계산 로직 (초기값 — 운영하며 조정)

화장실마다 **열린 제보**(`RECEIVED`, `CHECKING`)로 점수를 계산한다.

```
점수 = Σ  유형 가중치 × 인원 보정 × 시간 감쇄

인원 보정 = 1 + 0.5 × min(duplicateCount − 1, 4)   // 같은 문제를 여러 명이 알릴수록 ↑, 최대 3배
시간 감쇄 = 0.5 ^ (마지막 제보 후 경과 시간 / 3시간)    // 3시간마다 절반
```

| 유형              | 가중치 |
| ----------------- | ------ |
| `FACILITY_BROKEN` | 3      |
| `DIRTY`           | 2      |
| `BIDET_BROKEN`    | 2      |
| `NO_PAPER`        | 1.5    |
| `NO_SOAP`         | 1      |
| `ETC`             | 1      |

| 점수          | 신호             |
| ------------- | ---------------- |
| 1 미만        | 🟢 `GREEN` 양호  |
| 1 이상 3 미만 | 🟡 `YELLOW` 주의 |
| 3 이상 6 미만 | 🟠 `ORANGE` 불편 |
| 6 이상        | 🔴 `RED` 위험    |

- **악의적 반복 방지**: 한 사람은 같은 제보에 1명으로만 센다 (`duplicateCount` 가 곧 서로 다른 사람 수).
- **24시간 넘게** 새 합류가 없는 열린 제보는 점수에서 뺀다.
- 경과 시간이 음수(서버 시계 차이)면 0 으로 본다.
- 계산 시점: 제보 생성·합류·해결 때 다시 계산해 `toilets.signal_level`, `signal_updated_at` 에 저장한다. 시간 감쇄가 반영되도록 조회 때 `signal_updated_at` 이 15분보다 오래됐으면 다시 계산한다.

---

## 11. 레이트 리밋 정리

| 동작           | 한도                                       |
| -------------- | ------------------------------------------ |
| 비품 확인      | 같은 화장실 5분 1회                        |
| 화장실 등록    | 24시간 5개                                 |
| 리뷰 작성·수정 | 1분 5회                                    |
| 게시글         | 10분 5개                                   |
| 댓글           | 1분 10개                                   |
| 제보           | 같은 화장실·유형 10분 1회, 전체 1시간 10건 |

- 기준은 **사용자 ID**. DB 의 최근 기록 수로 센다 (별도 Redis 없이 시작).

---

## 12. 결정 필요 사항

| #   | 질문                                                  | 이 문서의 제안                                                                |
| --- | ----------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | 학교 인증(학교 메일 등)을 할까?                       | MVP 에서는 안 함. Phase 2 에서 검토.                                          |
| 2   | 대상 학교는 하나뿐인가?                               | 하나로 가정 (`campus` 테이블 없이 `buildings` 만).                            |
| 3   | 장애인 화장실(`ACCESSIBLE`) 이용자는 어느 커뮤니티로? | 따로 만들지 않음. 각자 자기 성별의 층 게시판 이용.                            |
| 4   | 성별을 거짓으로 고르는 경우는?                        | 완벽히 막을 수 없음. 변경 불가 + 신고 3회 블라인드 + 관리자 정지(3-8)로 대응. |
| 5   | 건물 데이터는 누가 넣나?                              | 관리자 시드 스크립트(14장). 화장실은 시드 + 이용자 등록 요청.                 |
| 6   | 기존 `review_images`, `bookmarks` 는?                 | MVP 범위 밖 → 테이블은 두되 API 는 만들지 않음.                               |
| 7   | 탈퇴 후 재가입 허용?                                  | 일단 막음. 정책 정해지면 수정.                                                |

---

## 13. 필요한 DB 변경 (실제 작업은 `db` 타입 PR 로)

| 대상                         | 변경                                                                                                                                                                                                                                                                                                |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users` (컬럼 추가)          | `gender` (`MALE`/`FEMALE`, null 허용), `suspended_at`, `suspend_reason` (관리자 정지 — 마이그레이션 0002)                                                                                                                                                                                           |
| `buildings` (신규)           | `id`, `name`, `latitude`, `longitude`, `floors`(JSON 문자열 배열)                                                                                                                                                                                                                                   |
| `toilets` (컬럼 추가)        | `building_id`, `floor`, `gender`, `location_note`, `stall_count`, `has_bidet`, `bidet_working`, `bidet_checked_at`, `paper_status`, `paper_checked_at`, `soap_status`, `soap_checked_at`, `is_single_room`, `partition_note`, `near_elevator`, `signal_level`, `signal_updated_at`, `reject_reason` |
| `reviews` (그대로)           | 청결도 = `rating`. `toilets.rating_sum/review_count` 그대로                                                                                                                                                                                                                                         |
| `posts` (신규)               | `id`, `building_id`, `floor`, `gender`, `user_id`, `content`, `like_count`, `comment_count`, `is_blinded`, `created_at`, `deleted_at` — 인덱스 `(building_id, floor, gender, id)`                                                                                                                   |
| `comments` (신규)            | `id`, `post_id`, `user_id`, `content`, `like_count`, `is_blinded`, `created_at`, `deleted_at`                                                                                                                                                                                                       |
| `post_anon_names` (신규)     | `post_id`, `user_id`, `anon_no` — 유니크 `(post_id, user_id)`, `(post_id, anon_no)`                                                                                                                                                                                                                 |
| `likes` (신규)               | `user_id`, `target_type`, `target_id` — PK 세 컬럼                                                                                                                                                                                                                                                  |
| `content_flags` (신규)       | `user_id`, `target_type`, `target_id`, `reason`, `created_at` — 유니크 `(user_id, target_type, target_id)`                                                                                                                                                                                          |
| `reports` (신규)             | `id`, `toilet_id`, `type`, `content`, `status`, `duplicate_count`, `last_reported_at`, `resolved_at`, `created_at`                                                                                                                                                                                  |
| `report_participants` (신규) | `report_id`, `user_id`, `kind`(`REPORTER`/`RESOLVE_VOTE`), `created_at` — PK `(report_id, user_id, kind)`                                                                                                                                                                                           |
| `supply_checks` (신규)       | `toilet_id`, `user_id`, `created_at` — 비품 확인 레이트 리밋용                                                                                                                                                                                                                                      |

> `features/` 폴더: `map`, `toilet`, `review`, `community`, `report`, `auth`. AGENTS.md 의 기능·커밋 범위 목록에 `community`, `report` 를 추가한다.

---

## 14. 운영 스크립트

API 로 만들지 않고 터미널에서 실행하는 관리 작업. **둘 다 `.env.local` 의 DB 에 바로 쓰므로** 실행 전에 출력되는 `대상 DB` 를 확인한다.

| 명령                                       | 하는 일                                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| `npm run make-admin -- <userId>`           | 관리자로 지정 (`--revoke` 를 붙이면 해제). `userId` 는 그 사람이 로그인 후 `GET /api/me` 로 확인 |
| `npm run db:seed -- <파일.json> --dry-run` | 건물·화장실 시드 파일 검증만                                                                     |
| `npm run db:seed -- <파일.json>`           | 건물(이름 기준)·화장실(`key` 기준) 추가 또는 정보 수정                                           |

- 관리자를 만드는 API 는 일부러 두지 않는다 (첫 관리자는 API 로 만들 수 없고, 권한 상승 경로를 줄이기 위해).
- 시드 파일 형식은 `scripts/campus.example.json` 참고. 화장실은 `source = SEED`, `external_id = key` 로 저장된다.
- 시드를 다시 실행해도 별점·비품 상태·신호등·운영 상태(`status`)는 덮어쓰지 않는다. 파일에서 뺀 건물·화장실도 지우지 않는다 (필요하면 관리자가 `CLOSED` 처리).
