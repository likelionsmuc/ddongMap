"use server";

import { requireUser } from "@/features/auth/session";
import { findActiveToiletBasic } from "@/features/toilet/queries";
import { runAction, type ActionResult } from "@/lib/action";
import { assertCleanContent } from "@/lib/contentFilter";
import { notFound } from "@/lib/errors";
import { assertUnderLimit, RATE_LIMITS, windowStart } from "@/lib/rateLimit";

import {
  countReviewWritesSince,
  deleteReview as deleteReviewQuery,
  getReviewItem,
  getReviewSummary,
  upsertReview as upsertReviewQuery,
  type ReviewItem,
} from "./queries";
import { normalizeTags } from "./rules";
import {
  deleteReviewSchema,
  upsertReviewSchema,
  type DeleteReviewInput,
  type UpsertReviewInput,
} from "./schemas";

type Summary = { average: number | null; count: number };

/** 리뷰 작성·수정 — 화장실당 1인 1리뷰 (API 명세서 7-2) */
export async function upsertReview(
  input: UpsertReviewInput,
): Promise<ActionResult<{ review: ReviewItem; summary: Summary }>> {
  return runAction(upsertReviewSchema, input, async (data) => {
    const user = await requireUser();
    const tags = normalizeTags(data.tags);
    if (!(await findActiveToiletBasic(data.toiletId))) throw notFound("화장실을 찾을 수 없습니다.");
    assertCleanContent(data.content);

    const now = new Date();
    assertUnderLimit(
      await countReviewWritesSince(user.id, windowStart(RATE_LIMITS.reviewWrite, now)),
      RATE_LIMITS.reviewWrite,
    );

    const reviewId = await upsertReviewQuery({
      toiletId: data.toiletId,
      userId: user.id,
      rating: data.rating,
      content: data.content,
      tags,
    });
    const review = await getReviewItem(reviewId, user.id);
    if (!review) throw notFound("리뷰를 찾을 수 없습니다.");
    const { average, count } = await getReviewSummary(data.toiletId);
    return { review, summary: { average, count } };
  });
}

/** 리뷰 삭제 — 본인 또는 관리자 (API 명세서 7-3) */
export async function deleteReview(
  input: DeleteReviewInput,
): Promise<ActionResult<{ summary: Summary }>> {
  return runAction(deleteReviewSchema, input, async ({ reviewId }) => {
    const user = await requireUser();
    const toiletId = await deleteReviewQuery(reviewId, {
      id: user.id,
      isAdmin: user.role === "ADMIN",
    });
    const { average, count } = await getReviewSummary(toiletId);
    return { summary: { average, count } };
  });
}
