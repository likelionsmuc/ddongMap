import type { NextRequest } from "next/server";

import { requireUser } from "@/features/auth/session";
import { resolveBoardGender } from "@/features/community/access";
import { findBoardBuilding } from "@/features/community/board";
import { listPosts } from "@/features/community/queries";
import { boardParamsSchema, listPostsQuerySchema } from "@/features/community/schemas";
import { handleRoute, parseOrThrow, searchParamsToObject } from "@/lib/api";
import { toCursorPage } from "@/lib/validation";

/** GET /api/communities/{buildingId}/{floor}/posts?sort=latest|popular&cursor=&limit= — 층 게시판 글 목록 */
export async function GET(
  request: NextRequest,
  ctx: RouteContext<"/api/communities/[buildingId]/[floor]/posts">,
) {
  return handleRoute(async () => {
    const user = await requireUser();
    const query = parseOrThrow(
      listPostsQuerySchema,
      searchParamsToObject(request.nextUrl.searchParams),
    );
    // 성별 확인을 건물 조회보다 먼저: 성별 미설정 사용자에게는 게시판 존재 여부도 알려주지 않는다
    const gender = resolveBoardGender(user, query.gender);
    const { buildingId, floor } = parseOrThrow(boardParamsSchema, await ctx.params);
    const building = await findBoardBuilding(buildingId, floor);

    const board = { buildingId, floor, gender };
    const rows = await listPosts(board, query, user.id);
    const page =
      query.sort === "popular"
        ? { items: rows, nextCursor: null }
        : toCursorPage(rows, query.limit);
    return Response.json({ board: { ...board, buildingName: building.name }, ...page });
  });
}
