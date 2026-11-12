import type { NextRequest } from "next/server";

import { listReports } from "@/features/report/queries";
import { listReportsQuerySchema } from "@/features/report/schemas";
import { findActiveToiletBasic } from "@/features/toilet/queries";
import { handleRoute, parseOrThrow, searchParamsToObject } from "@/lib/api";
import { notFound } from "@/lib/errors";
import { idSchema, toCursorPage } from "@/lib/validation";

/** GET /api/toilets/{toiletId}/reports?status=RECEIVED,CHECKING&cursor=&limit= — 제보 목록 (제보자는 비공개) */
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/toilets/[toiletId]/reports">,
) {
  return handleRoute(async () => {
    const toiletId = parseOrThrow(idSchema, (await ctx.params).toiletId);
    const query = parseOrThrow(
      listReportsQuerySchema,
      searchParamsToObject(request.nextUrl.searchParams),
    );
    if (!(await findActiveToiletBasic(toiletId))) throw notFound("화장실을 찾을 수 없습니다.");

    const rows = await listReports(toiletId, query.status, query.cursor, query.limit);
    return Response.json(toCursorPage(rows, query.limit));
  });
}
