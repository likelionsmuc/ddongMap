import type { NextRequest } from "next/server";

import { findToiletDetail } from "@/features/toilet/queries";
import { handleRoute, parseOrThrow } from "@/lib/api";
import { notFound } from "@/lib/errors";
import { idSchema } from "@/lib/validation";

/** GET /api/toilets/{toiletId} — 화장실 상세 (비품 상태·신호등·청결도) */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/toilets/[toiletId]">) {
  return handleRoute(async () => {
    const toiletId = parseOrThrow(idSchema, (await ctx.params).toiletId);
    const detail = await findToiletDetail(toiletId);
    if (!detail) throw notFound("화장실을 찾을 수 없습니다.");
    return Response.json(detail);
  });
}
