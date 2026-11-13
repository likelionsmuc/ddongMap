/**
 * ddongMap DB 스키마 (TiDB / MySQL 8 호환)
 *
 * ⚠️ 이 파일을 수정했다면 반드시 `npm run db:generate` 로 마이그레이션을 만들고
 *    생성된 drizzle/*.sql 파일을 같은 PR 에 포함할 것. (콘솔에서 직접 ALTER 금지)
 *
 * TiDB 참고
 *   - 공간(GIS) 타입 미지원 → 위도/경도는 DECIMAL, 범위 조회로 검색
 *   - CHECK 제약이 무시될 수 있음 → 값 검증은 zod 로 서버에서도 반드시 할 것
 *   - AUTO_INCREMENT 값은 연속적이지 않을 수 있음 (정상)
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  datetime,
  decimal,
  foreignKey,
  index,
  int,
  json,
  mysqlTable,
  primaryKey,
  smallint,
  tinyint,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

// ---------------------------------------------------------------------
// 코드값 (DB 에는 VARCHAR 로 저장, 허용 값은 여기서 관리)
// ---------------------------------------------------------------------
export const AUTH_PROVIDERS = ["KAKAO"] as const;
export const USER_ROLES = ["USER", "ADMIN"] as const;

/** PUBLIC(공중화장실) / OPEN(개방화장실) / ETC */
export const TOILET_CATEGORIES = ["PUBLIC", "OPEN", "ETC"] as const;
/** PUBLIC_DATA(공공데이터) / USER(유저 등록) / SEED(관리자 시드 스크립트 — 캠퍼스 화장실) */
export const TOILET_SOURCES = ["PUBLIC_DATA", "USER", "SEED"] as const;
/** ACTIVE(지도 노출) / PENDING(검수 대기) / CLOSED(폐쇄) */
export const TOILET_STATUSES = ["ACTIVE", "PENDING", "CLOSED"] as const;

/** 리뷰 빠른 선택 태그 */
export const REVIEW_TAGS = [
  "HAS_PAPER", // 휴지 있음
  "NO_PAPER", // 휴지 없음
  "HAS_BIDET", // 비데
  "CLEAN", // 깨끗함
  "DIRTY", // 더러움
  "LONG_LINE", // 줄 김
  "HAS_LOCK", // 잠금 잘 됨
] as const;

/** 이용자 성별 — 커뮤니티 입장 기준 (층별·성별 커뮤니티) */
export const USER_GENDERS = ["MALE", "FEMALE"] as const;

/** 화장실 성별 구분. ACCESSIBLE = 장애인 화장실 */
export const TOILET_GENDERS = ["MALE", "FEMALE", "ACCESSIBLE"] as const;

/** 비품 상태: 있음 / 없음 / 확인 필요 */
export const SUPPLY_STATUSES = ["AVAILABLE", "EMPTY", "UNKNOWN"] as const;

/** 위험 신호등: 양호 / 주의 / 불편 / 위험 */
export const SIGNAL_LEVELS = ["GREEN", "YELLOW", "ORANGE", "RED"] as const;

/** 제보 유형 */
export const REPORT_TYPES = [
  "NO_PAPER", // 휴지 부족
  "BIDET_BROKEN", // 비데 고장
  "DIRTY", // 청결 문제
  "FACILITY_BROKEN", // 시설 고장
  "NO_SOAP", // 비누 부족
  "ETC", // 기타 (내용 필수)
] as const;

/** 제보 처리 상태: 접수됨 / 확인 중 / 해결됨 */
export const REPORT_STATUSES = ["RECEIVED", "CHECKING", "RESOLVED"] as const;

/** REPORTER = 제보(또는 합류)한 사람, RESOLVE_VOTE = 해결 확인한 사람 */
export const REPORT_PARTICIPANT_KINDS = ["REPORTER", "RESOLVE_VOTE"] as const;

/** 공감·신고 대상 */
export const CONTENT_TARGET_TYPES = ["POST", "COMMENT"] as const;

/** 게시글·댓글 신고 사유 */
export const CONTENT_FLAG_REASONS = ["ABUSE", "PERSONAL_INFO", "SPAM", "ETC"] as const;

// ---------------------------------------------------------------------
// 공통 컬럼
// ---------------------------------------------------------------------
const id = () => bigint("id", { mode: "number" }).autoincrement().notNull();

const createdAt = () =>
  datetime("created_at", { mode: "date", fsp: 6 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(6)`);

// drizzle 의 onUpdateNow() 는 정밀도(6)를 붙이지 않아 DATETIME(6) 에서 오류가 나므로 직접 지정
const updatedAt = () =>
  datetime("updated_at", { mode: "date", fsp: 6 })
    .notNull()
    .default(sql`CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6)`);

// ---------------------------------------------------------------------
// 회원
// ---------------------------------------------------------------------
export const users = mysqlTable(
  "users",
  {
    id: id(),
    provider: varchar("provider", { length: 20, enum: AUTH_PROVIDERS }).notNull(),
    providerId: varchar("provider_id", { length: 100 }).notNull(),
    nickname: varchar("nickname", { length: 30 }).notNull(),
    profileImageUrl: varchar("profile_image_url", { length: 500 }),
    role: varchar("role", { length: 20, enum: USER_ROLES }).notNull().default("USER"),
    /** 처음 한 번만 설정 (카카오 동의 또는 직접 선택). 이후 변경은 관리자만 */
    gender: varchar("gender", { length: 10, enum: USER_GENDERS }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    /** 탈퇴 시각 (soft delete) */
    deletedAt: datetime("deleted_at", { mode: "date", fsp: 6 }),
    /** 관리자 정지 시각. 정지되면 로그인·모든 로그인 기능이 막힌다 (API 명세서 12장 4번) */
    suspendedAt: datetime("suspended_at", { mode: "date", fsp: 6 }),
    suspendReason: varchar("suspend_reason", { length: 200 }),
  },
  (t) => [
    primaryKey({ columns: [t.id] }),
    uniqueIndex("uk_users_provider").on(t.provider, t.providerId),
  ],
);

// ---------------------------------------------------------------------
// 교내 건물
// ---------------------------------------------------------------------
export const buildings = mysqlTable(
  "buildings",
  {
    id: id(),
    name: varchar("name", { length: 50 }).notNull(),
    latitude: decimal("latitude", { precision: 10, scale: 7, mode: "number" }).notNull(),
    longitude: decimal("longitude", { precision: 10, scale: 7, mode: "number" }).notNull(),
    /** 층 목록 (아래층부터). 예: ["B1", "1", "2"] */
    floors: json("floors").$type<string[]>().notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.id] }), uniqueIndex("uk_buildings_name").on(t.name)],
);

// ---------------------------------------------------------------------
// 화장실 (컬럼 구성은 공공데이터포털 '전국공중화장실표준데이터' 기준 + 캠퍼스 정보)
// ---------------------------------------------------------------------
export const toilets = mysqlTable(
  "toilets",
  {
    id: id(),
    name: varchar("name", { length: 100 }).notNull(),
    category: varchar("category", { length: 20, enum: TOILET_CATEGORIES }),
    roadAddress: varchar("road_address", { length: 255 }),
    lotAddress: varchar("lot_address", { length: 255 }),
    latitude: decimal("latitude", { precision: 10, scale: 7, mode: "number" }).notNull(),
    longitude: decimal("longitude", { precision: 10, scale: 7, mode: "number" }).notNull(),
    /** 개방시간 원문 (예: 09:00~18:00, 24시간) */
    openHours: varchar("open_hours", { length: 100 }),
    isUnisex: boolean("is_unisex"),
    hasDisabledStall: boolean("has_disabled_stall"),
    hasDiaperTable: boolean("has_diaper_table"),
    hasEmergencyBell: boolean("has_emergency_bell"),
    hasCctv: boolean("has_cctv"),
    manageAgency: varchar("manage_agency", { length: 100 }),
    phone: varchar("phone", { length: 30 }),
    source: varchar("source", { length: 20, enum: TOILET_SOURCES }).notNull(),
    /** 공공데이터 관리번호 (재수집 시 중복 방지) */
    externalId: varchar("external_id", { length: 50 }),
    /** 유저가 등록한 경우 등록자 */
    createdBy: bigint("created_by", { mode: "number" }),
    status: varchar("status", { length: 20, enum: TOILET_STATUSES }).notNull().default("ACTIVE"),
    /** 별점 합계 (평균 = ratingSum / reviewCount) — 리뷰 변경 시 같은 트랜잭션에서 갱신 */
    ratingSum: int("rating_sum").notNull().default(0),
    reviewCount: int("review_count").notNull().default(0),

    // ── 캠퍼스 화장실 정보 ──
    buildingId: bigint("building_id", { mode: "number" }),
    /** "B1", "2" 처럼 buildings.floors 의 값 */
    floor: varchar("floor", { length: 5 }),
    gender: varchar("gender", { length: 20, enum: TOILET_GENDERS }),
    locationNote: varchar("location_note", { length: 100 }),
    stallCount: tinyint("stall_count"),
    isSingleRoom: boolean("is_single_room"),
    partitionNote: varchar("partition_note", { length: 100 }),
    nearElevator: boolean("near_elevator"),

    // ── 비품 상태 (마지막 확인 시각과 함께) ──
    hasBidet: boolean("has_bidet").notNull().default(false),
    bidetWorking: boolean("bidet_working"),
    bidetCheckedAt: datetime("bidet_checked_at", { mode: "date", fsp: 6 }),
    paperStatus: varchar("paper_status", { length: 20, enum: SUPPLY_STATUSES })
      .notNull()
      .default("UNKNOWN"),
    paperCheckedAt: datetime("paper_checked_at", { mode: "date", fsp: 6 }),
    soapStatus: varchar("soap_status", { length: 20, enum: SUPPLY_STATUSES })
      .notNull()
      .default("UNKNOWN"),
    soapCheckedAt: datetime("soap_checked_at", { mode: "date", fsp: 6 }),

    // ── 위험 신호등 (제보 변경 시 다시 계산해 저장) ──
    signalLevel: varchar("signal_level", { length: 10, enum: SIGNAL_LEVELS })
      .notNull()
      .default("GREEN"),
    signalUpdatedAt: datetime("signal_updated_at", { mode: "date", fsp: 6 }),

    /** 등록 요청 반려 사유 (status = CLOSED) */
    rejectReason: varchar("reject_reason", { length: 200 }),

    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.id] }),
    uniqueIndex("uk_toilets_external").on(t.source, t.externalId),
    index("idx_toilets_lat_lng").on(t.latitude, t.longitude),
    index("idx_toilets_created_by").on(t.createdBy),
    index("idx_toilets_building_floor").on(t.buildingId, t.floor, t.gender),
    foreignKey({
      name: "fk_toilets_created_by",
      columns: [t.createdBy],
      foreignColumns: [users.id],
    }),
    foreignKey({
      name: "fk_toilets_building",
      columns: [t.buildingId],
      foreignColumns: [buildings.id],
    }),
  ],
);

// ---------------------------------------------------------------------
// 리뷰 (화장실당 1인 1리뷰, 수정 가능)
// ---------------------------------------------------------------------
export const reviews = mysqlTable(
  "reviews",
  {
    id: id(),
    toiletId: bigint("toilet_id", { mode: "number" }).notNull(),
    userId: bigint("user_id", { mode: "number" }).notNull(),
    /** 1~5 */
    rating: tinyint("rating").notNull(),
    content: varchar("content", { length: 1000 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.id] }),
    uniqueIndex("uk_reviews_toilet_user").on(t.toiletId, t.userId),
    index("idx_reviews_toilet_created").on(t.toiletId, t.createdAt),
    index("idx_reviews_user").on(t.userId),
    check("chk_reviews_rating", sql`${t.rating} BETWEEN 1 AND 5`),
    foreignKey({ name: "fk_reviews_toilet", columns: [t.toiletId], foreignColumns: [toilets.id] }),
    foreignKey({ name: "fk_reviews_user", columns: [t.userId], foreignColumns: [users.id] }),
  ],
);

// ---------------------------------------------------------------------
// 리뷰 사진 (파일은 외부 스토리지, DB 에는 URL 만)
// ---------------------------------------------------------------------
export const reviewImages = mysqlTable(
  "review_images",
  {
    id: id(),
    reviewId: bigint("review_id", { mode: "number" }).notNull(),
    url: varchar("url", { length: 500 }).notNull(),
    sortOrder: tinyint("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.id] }),
    index("idx_review_images_review").on(t.reviewId, t.sortOrder),
    foreignKey({
      name: "fk_review_images_review",
      columns: [t.reviewId],
      foreignColumns: [reviews.id],
    }).onDelete("cascade"),
  ],
);

// ---------------------------------------------------------------------
// 리뷰 태그
// ---------------------------------------------------------------------
export const reviewTags = mysqlTable(
  "review_tags",
  {
    reviewId: bigint("review_id", { mode: "number" }).notNull(),
    tag: varchar("tag", { length: 30, enum: REVIEW_TAGS }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.reviewId, t.tag] }),
    index("idx_review_tags_tag").on(t.tag),
    foreignKey({
      name: "fk_review_tags_review",
      columns: [t.reviewId],
      foreignColumns: [reviews.id],
    }).onDelete("cascade"),
  ],
);

// ---------------------------------------------------------------------
// 즐겨찾기
// ---------------------------------------------------------------------
export const bookmarks = mysqlTable(
  "bookmarks",
  {
    userId: bigint("user_id", { mode: "number" }).notNull(),
    toiletId: bigint("toilet_id", { mode: "number" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.toiletId] }),
    index("idx_bookmarks_toilet").on(t.toiletId),
    foreignKey({ name: "fk_bookmarks_user", columns: [t.userId], foreignColumns: [users.id] }),
    foreignKey({
      name: "fk_bookmarks_toilet",
      columns: [t.toiletId],
      foreignColumns: [toilets.id],
    }),
  ],
);

// ---------------------------------------------------------------------
// 층별·성별 익명 커뮤니티 — 게시판 = (building_id, floor, gender)
// ---------------------------------------------------------------------
export const posts = mysqlTable(
  "posts",
  {
    id: id(),
    buildingId: bigint("building_id", { mode: "number" }).notNull(),
    floor: varchar("floor", { length: 5 }).notNull(),
    gender: varchar("gender", { length: 10, enum: USER_GENDERS }).notNull(),
    userId: bigint("user_id", { mode: "number" }).notNull(),
    content: varchar("content", { length: 500 }).notNull(),
    likeCount: int("like_count").notNull().default(0),
    commentCount: int("comment_count").notNull().default(0),
    /** 신고 누적으로 자동 블라인드 */
    isBlinded: boolean("is_blinded").notNull().default(false),
    createdAt: createdAt(),
    deletedAt: datetime("deleted_at", { mode: "date", fsp: 6 }),
  },
  (t) => [
    primaryKey({ columns: [t.id] }),
    index("idx_posts_board").on(t.buildingId, t.floor, t.gender, t.id),
    index("idx_posts_user_created").on(t.userId, t.createdAt),
    foreignKey({ name: "fk_posts_building", columns: [t.buildingId], foreignColumns: [buildings.id] }),
    foreignKey({ name: "fk_posts_user", columns: [t.userId], foreignColumns: [users.id] }),
  ],
);

export const comments = mysqlTable(
  "comments",
  {
    id: id(),
    postId: bigint("post_id", { mode: "number" }).notNull(),
    userId: bigint("user_id", { mode: "number" }).notNull(),
    content: varchar("content", { length: 300 }).notNull(),
    likeCount: int("like_count").notNull().default(0),
    isBlinded: boolean("is_blinded").notNull().default(false),
    createdAt: createdAt(),
    deletedAt: datetime("deleted_at", { mode: "date", fsp: 6 }),
  },
  (t) => [
    primaryKey({ columns: [t.id] }),
    index("idx_comments_post").on(t.postId, t.id),
    index("idx_comments_user_created").on(t.userId, t.createdAt),
    foreignKey({ name: "fk_comments_post", columns: [t.postId], foreignColumns: [posts.id] }),
    foreignKey({ name: "fk_comments_user", columns: [t.userId], foreignColumns: [users.id] }),
  ],
);

/** 게시글 스레드 안에서의 익명 번호 (글쓴이 = 1). 응답으로 user_id 를 내보내지 않기 위한 매핑 */
export const postAnonNames = mysqlTable(
  "post_anon_names",
  {
    postId: bigint("post_id", { mode: "number" }).notNull(),
    userId: bigint("user_id", { mode: "number" }).notNull(),
    anonNo: smallint("anon_no").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.postId, t.userId] }),
    uniqueIndex("uk_post_anon_names_no").on(t.postId, t.anonNo),
    foreignKey({
      name: "fk_post_anon_names_post",
      columns: [t.postId],
      foreignColumns: [posts.id],
    }),
  ],
);

export const likes = mysqlTable(
  "likes",
  {
    userId: bigint("user_id", { mode: "number" }).notNull(),
    targetType: varchar("target_type", { length: 10, enum: CONTENT_TARGET_TYPES }).notNull(),
    targetId: bigint("target_id", { mode: "number" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.targetType, t.targetId] }),
    index("idx_likes_target").on(t.targetType, t.targetId),
  ],
);

export const contentFlags = mysqlTable(
  "content_flags",
  {
    userId: bigint("user_id", { mode: "number" }).notNull(),
    targetType: varchar("target_type", { length: 10, enum: CONTENT_TARGET_TYPES }).notNull(),
    targetId: bigint("target_id", { mode: "number" }).notNull(),
    reason: varchar("reason", { length: 20, enum: CONTENT_FLAG_REASONS }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.targetType, t.targetId] }),
    index("idx_content_flags_target").on(t.targetType, t.targetId),
  ],
);

// ---------------------------------------------------------------------
// 제보 — 같은 화장실·같은 유형의 열린 제보는 하나로 합친다
// ---------------------------------------------------------------------
export const reports = mysqlTable(
  "reports",
  {
    id: id(),
    toiletId: bigint("toilet_id", { mode: "number" }).notNull(),
    type: varchar("type", { length: 20, enum: REPORT_TYPES }).notNull(),
    content: varchar("content", { length: 200 }),
    status: varchar("status", { length: 20, enum: REPORT_STATUSES }).notNull().default("RECEIVED"),
    /** 합쳐진 서로 다른 제보자 수 */
    duplicateCount: int("duplicate_count").notNull().default(1),
    lastReportedAt: datetime("last_reported_at", { mode: "date", fsp: 6 }).notNull(),
    resolvedAt: datetime("resolved_at", { mode: "date", fsp: 6 }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.id] }),
    index("idx_reports_toilet_status").on(t.toiletId, t.status, t.type),
    foreignKey({ name: "fk_reports_toilet", columns: [t.toiletId], foreignColumns: [toilets.id] }),
  ],
);

export const reportParticipants = mysqlTable(
  "report_participants",
  {
    reportId: bigint("report_id", { mode: "number" }).notNull(),
    userId: bigint("user_id", { mode: "number" }).notNull(),
    kind: varchar("kind", { length: 20, enum: REPORT_PARTICIPANT_KINDS }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.reportId, t.userId, t.kind] }),
    index("idx_report_participants_user").on(t.userId, t.kind, t.createdAt),
    foreignKey({
      name: "fk_report_participants_report",
      columns: [t.reportId],
      foreignColumns: [reports.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "fk_report_participants_user",
      columns: [t.userId],
      foreignColumns: [users.id],
    }),
  ],
);

/** "지금 확인했어요" 기록 — 레이트 리밋 판단용 */
export const supplyChecks = mysqlTable(
  "supply_checks",
  {
    id: id(),
    toiletId: bigint("toilet_id", { mode: "number" }).notNull(),
    userId: bigint("user_id", { mode: "number" }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.id] }),
    index("idx_supply_checks_user").on(t.userId, t.toiletId, t.createdAt),
    foreignKey({
      name: "fk_supply_checks_toilet",
      columns: [t.toiletId],
      foreignColumns: [toilets.id],
    }),
  ],
);

export type User = typeof users.$inferSelect;
export type Toilet = typeof toilets.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type ReviewImage = typeof reviewImages.$inferSelect;
export type ReviewTag = (typeof REVIEW_TAGS)[number];
export type Bookmark = typeof bookmarks.$inferSelect;
export type Building = typeof buildings.$inferSelect;
export type UserGender = (typeof USER_GENDERS)[number];
export type ToiletGender = (typeof TOILET_GENDERS)[number];
export type SupplyStatus = (typeof SUPPLY_STATUSES)[number];
export type SignalLevel = (typeof SIGNAL_LEVELS)[number];
export type ReportType = (typeof REPORT_TYPES)[number];
export type ReportStatus = (typeof REPORT_STATUSES)[number];
export type ContentTargetType = (typeof CONTENT_TARGET_TYPES)[number];
export type ContentFlagReason = (typeof CONTENT_FLAG_REASONS)[number];
