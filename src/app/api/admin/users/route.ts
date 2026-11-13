import type { NextRequest } from "next/server";

import { listUsersForAdmin } from "@/features/auth/queries";
import { adminUserListSchema } from "@/features/auth/schemas";
import { requireAdmin } from "@/features/auth/session";
import { handleRoute, parseOrThrow, searchParamsToObject } from "@/lib/api";
import { toCursorPage } from "@/lib/validation";

/** GET /api/admin/users?suspended=true&cursor=&limit= — 사용자 목록 (관리자, 탈퇴자 제외) */
export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    await requireAdmin();
    const query = parseOrThrow(
      adminUserListSchema,
      searchParamsToObject(request.nextUrl.searchParams),
    );
    return Response.json(toCursorPage(await listUsersForAdmin(query), query.limit));
  });
}
