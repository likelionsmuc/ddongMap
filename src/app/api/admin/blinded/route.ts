import type { NextRequest } from "next/server";

import { requireAdmin } from "@/features/auth/session";
import { listBlindedForAdmin } from "@/features/community/queries";
import { adminBlindedListSchema } from "@/features/community/schemas";
import { handleRoute, parseOrThrow, searchParamsToObject } from "@/lib/api";
import { toCursorPage } from "@/lib/validation";

/** GET /api/admin/blinded?targetType=POST|COMMENT&cursor=&limit= — 신고 누적 블라인드 검토 목록 (관리자) */
export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    await requireAdmin();
    const query = parseOrThrow(
      adminBlindedListSchema,
      searchParamsToObject(request.nextUrl.searchParams),
    );
    const rows = await listBlindedForAdmin(query.targetType, query.cursor, query.limit);
    return Response.json(toCursorPage(rows, query.limit));
  });
}
