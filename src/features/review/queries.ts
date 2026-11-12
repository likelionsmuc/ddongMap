import "server-only";

import { and, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { reviews, reviewTags, toilets, type ReviewTag } from "@/db/schema";
import { forbidden, isDuplicateKeyError, notFound } from "@/lib/errors";

import { averageRating } from "../toilet/supplies";
import { ratingChange } from "./rules";

export type ReviewItem = {
  id: number;
  author: { label: "익명"; isMine: boolean };
  rating: number;
  content: string | null;
  tags: ReviewTag[];
  createdAt: Date;
  updatedAt: Date;
};

async function tagsByReview(reviewIds: number[]) {
  const map = new Map<number, ReviewTag[]>();
  if (reviewIds.length === 0) return map;
  const rows = await getDb()
    .select({ reviewId: reviewTags.reviewId, tag: reviewTags.tag })
    .from(reviewTags)
    .where(inArray(reviewTags.reviewId, reviewIds));
  for (const { reviewId, tag } of rows) map.set(reviewId, [...(map.get(reviewId) ?? []), tag]);
  return map;
}

const reviewColumns = {
  id: reviews.id,
  userId: reviews.userId,
  rating: reviews.rating,
  content: reviews.content,
  createdAt: reviews.createdAt,
  updatedAt: reviews.updatedAt,
};

async function toItems(
  rows: {
    id: number;
    userId: number;
    rating: number;
    content: string | null;
    createdAt: Date;
    updatedAt: Date;
  }[],
  viewerId: number | null,
): Promise<ReviewItem[]> {
  const tags = await tagsByReview(rows.map((r) => r.id));
  // userId 는 응답에 넣지 않는다 (익명성)
  return rows.map(({ userId, ...r }) => ({
    ...r,
    author: { label: "익명", isMine: viewerId !== null && userId === viewerId },
    tags: tags.get(r.id) ?? [],
  }));
}

/** 최신순 리뷰 (limit + 1 개 조회) */
export async function listReviews(
  toiletId: number,
  cursor: number | undefined,
  limit: number,
  viewerId: number | null,
): Promise<ReviewItem[]> {
  const rows = await getDb()
    .select(reviewColumns)
    .from(reviews)
    .where(and(eq(reviews.toiletId, toiletId), cursor ? lt(reviews.id, cursor) : undefined))
    .orderBy(desc(reviews.id))
    .limit(limit + 1);
  return toItems(rows, viewerId);
}

export async function getReviewItem(
  reviewId: number,
  viewerId: number,
): Promise<ReviewItem | null> {
  const rows = await getDb()
    .select(reviewColumns)
    .from(reviews)
    .where(eq(reviews.id, reviewId))
    .limit(1);
  const [item] = await toItems(rows, viewerId);
  return item ?? null;
}

export async function getReviewSummary(toiletId: number) {
  const db = getDb();
  const [toilet] = await db
    .select({ ratingSum: toilets.ratingSum, reviewCount: toilets.reviewCount })
    .from(toilets)
    .where(eq(toilets.id, toiletId))
    .limit(1);
  const tagRows = await db
    .select({ tag: reviewTags.tag, n: count() })
    .from(reviewTags)
    .innerJoin(reviews, eq(reviews.id, reviewTags.reviewId))
    .where(eq(reviews.toiletId, toiletId))
    .groupBy(reviewTags.tag);
  return {
    average: toilet ? averageRating(toilet.ratingSum, toilet.reviewCount) : null,
    count: toilet?.reviewCount ?? 0,
    tagCounts: Object.fromEntries(tagRows.map((r) => [r.tag, r.n])) as Partial<
      Record<ReviewTag, number>
    >,
  };
}

export async function findMyReview(toiletId: number, userId: number) {
  const [row] = await getDb()
    .select({ id: reviews.id, rating: reviews.rating, content: reviews.content })
    .from(reviews)
    .where(and(eq(reviews.toiletId, toiletId), eq(reviews.userId, userId)))
    .limit(1);
  if (!row) return null;
  return { ...row, tags: (await tagsByReview([row.id])).get(row.id) ?? [] };
}

/** 리뷰 작성·수정 (+ 같은 트랜잭션에서 화장실 별점 합계 갱신). 반환: 리뷰 ID */
export async function upsertReview(input: {
  toiletId: number;
  userId: number;
  rating: number;
  content: string | null;
  tags: ReviewTag[];
}): Promise<number> {
  const run = () =>
    getDb().transaction(async (tx) => {
      const [existing] = await tx
        .select({ id: reviews.id, rating: reviews.rating })
        .from(reviews)
        .where(and(eq(reviews.toiletId, input.toiletId), eq(reviews.userId, input.userId)))
        .limit(1)
        .for("update");

      let reviewId: number;
      if (existing) {
        await tx
          .update(reviews)
          .set({ rating: input.rating, content: input.content })
          .where(eq(reviews.id, existing.id));
        await tx.delete(reviewTags).where(eq(reviewTags.reviewId, existing.id));
        reviewId = existing.id;
      } else {
        const [inserted] = await tx.insert(reviews).values({
          toiletId: input.toiletId,
          userId: input.userId,
          rating: input.rating,
          content: input.content,
        });
        reviewId = inserted.insertId;
      }
      if (input.tags.length > 0) {
        await tx.insert(reviewTags).values(input.tags.map((tag) => ({ reviewId, tag })));
      }

      const change = ratingChange(existing?.rating ?? null, input.rating);
      await tx
        .update(toilets)
        .set({
          ratingSum: sql`${toilets.ratingSum} + ${change.sum}`,
          reviewCount: sql`${toilets.reviewCount} + ${change.count}`,
        })
        .where(eq(toilets.id, input.toiletId));
      return reviewId;
    });

  try {
    return await run();
  } catch (error) {
    // 두 요청이 동시에 "새 리뷰"로 들어오면 uk_reviews_toilet_user 에 걸린다 → 한 번 더 하면 수정으로 처리됨
    if (isDuplicateKeyError(error)) return run();
    throw error;
  }
}

/** 리뷰 삭제 (본인 또는 관리자). 반환: 화장실 ID */
export async function deleteReview(reviewId: number, actor: { id: number; isAdmin: boolean }) {
  return getDb().transaction(async (tx) => {
    const [review] = await tx
      .select({ userId: reviews.userId, toiletId: reviews.toiletId, rating: reviews.rating })
      .from(reviews)
      .where(eq(reviews.id, reviewId))
      .limit(1)
      .for("update");
    if (!review) throw notFound("리뷰를 찾을 수 없습니다.");
    if (review.userId !== actor.id && !actor.isAdmin) throw forbidden("내 리뷰만 지울 수 있어요.");

    await tx.delete(reviews).where(eq(reviews.id, reviewId));
    await tx
      .update(toilets)
      .set({
        ratingSum: sql`${toilets.ratingSum} - ${review.rating}`,
        reviewCount: sql`${toilets.reviewCount} - 1`,
      })
      .where(eq(toilets.id, review.toiletId));
    return review.toiletId;
  });
}

/** 최근 작성·수정한 리뷰 수 (레이트 리밋) */
export async function countReviewWritesSince(userId: number, since: Date) {
  const [row] = await getDb()
    .select({ n: count() })
    .from(reviews)
    .where(and(eq(reviews.userId, userId), gte(reviews.updatedAt, since)));
  return row.n;
}
