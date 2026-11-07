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
  mysqlTable,
  primaryKey,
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
/** PUBLIC_DATA(공공데이터) / USER(유저 등록) */
export const TOILET_SOURCES = ["PUBLIC_DATA", "USER"] as const;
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
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    /** 탈퇴 시각 (soft delete) */
    deletedAt: datetime("deleted_at", { mode: "date", fsp: 6 }),
  },
  (t) => [
    primaryKey({ columns: [t.id] }),
    uniqueIndex("uk_users_provider").on(t.provider, t.providerId),
  ],
);

// ---------------------------------------------------------------------
// 화장실 (컬럼 구성은 공공데이터포털 '전국공중화장실표준데이터' 기준)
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
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    primaryKey({ columns: [t.id] }),
    uniqueIndex("uk_toilets_external").on(t.source, t.externalId),
    index("idx_toilets_lat_lng").on(t.latitude, t.longitude),
    index("idx_toilets_created_by").on(t.createdBy),
    foreignKey({
      name: "fk_toilets_created_by",
      columns: [t.createdBy],
      foreignColumns: [users.id],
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

export type User = typeof users.$inferSelect;
export type Toilet = typeof toilets.$inferSelect;
export type Review = typeof reviews.$inferSelect;
export type ReviewImage = typeof reviewImages.$inferSelect;
export type ReviewTag = (typeof REVIEW_TAGS)[number];
export type Bookmark = typeof bookmarks.$inferSelect;
