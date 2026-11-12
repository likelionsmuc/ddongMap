import type { NextRequest } from "next/server";

import { requireAdmin } from "@/features/auth/session";
import { listToiletsByStatus } from "@/features/toilet/queries";
import { adminToiletListSchema } from "@/features/toilet/schemas";
import { handleRoute, parseOrThrow, searchParamsToObject } from "@/lib/api";

/** GET /api/admin/toilets?status=PENDING — 등록 요청 검수 목록 (관리자) */
export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    await requireAdmin();
    const { status } = parseOrThrow(
      adminToiletListSchema,
      searchParamsToObject(request.nextUrl.searchParams),
    );
    return Response.json(await listToiletsByStatus(status));
  });
}
