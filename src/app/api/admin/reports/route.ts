import type { NextRequest } from "next/server";

import { requireAdmin } from "@/features/auth/session";
import { listAllReportsForAdmin } from "@/features/report/queries";
import { listReportsQuerySchema } from "@/features/report/schemas";
import { handleRoute, parseOrThrow, searchParamsToObject } from "@/lib/api";
import { toCursorPage } from "@/lib/validation";

/** GET /api/admin/reports?status=RECEIVED,CHECKING&cursor=&limit= — 전체 화장실 제보 처리 목록 (관리자) */
export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    await requireAdmin();
    const query = parseOrThrow(
      listReportsQuerySchema,
      searchParamsToObject(request.nextUrl.searchParams),
    );
    const rows = await listAllReportsForAdmin(query.status, query.cursor, query.limit);
    return Response.json(toCursorPage(rows, query.limit));
  });
}
