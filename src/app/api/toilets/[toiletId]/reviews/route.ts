import type { NextRequest } from "next/server";

import { getCurrentUser } from "@/features/auth/session";
import { findMyReview, getReviewSummary, listReviews } from "@/features/review/queries";
import { listReviewsQuerySchema } from "@/features/review/schemas";
import { findActiveToiletBasic } from "@/features/toilet/queries";
import { handleRoute, parseOrThrow, searchParamsToObject } from "@/lib/api";
import { notFound } from "@/lib/errors";
import { idSchema, toCursorPage } from "@/lib/validation";

/** GET /api/toilets/{toiletId}/reviews?cursor=&limit= — 리뷰 목록 (첫 페이지에 요약·내 리뷰 포함) */
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/toilets/[toiletId]/reviews">,
) {
  return handleRoute(async () => {
    const toiletId = parseOrThrow(idSchema, (await ctx.params).toiletId);
    const { cursor, limit } = parseOrThrow(
      listReviewsQuerySchema,
      searchParamsToObject(request.nextUrl.searchParams),
    );
    if (!(await findActiveToiletBasic(toiletId))) throw notFound("화장실을 찾을 수 없습니다.");

    const viewer = await getCurrentUser();
    const page = toCursorPage(
      await listReviews(toiletId, cursor, limit, viewer?.id ?? null),
      limit,
    );
    const firstPage = cursor === undefined;
    return Response.json({
      summary: firstPage ? await getReviewSummary(toiletId) : null,
      myReview: viewer && firstPage ? await findMyReview(toiletId, viewer.id) : null,
      ...page,
    });
  });
}
