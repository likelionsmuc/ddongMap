import type { NextRequest } from "next/server";

import { requireUser } from "@/features/auth/session";
import { resolveBoardGender } from "@/features/community/access";
import { listBoardStats } from "@/features/community/queries";
import { listCommunitiesQuerySchema } from "@/features/community/schemas";
import { listBuildings } from "@/features/map/queries";
import { handleRoute, parseOrThrow, searchParamsToObject } from "@/lib/api";
import { notFound } from "@/lib/errors";

/**
 * GET /api/communities[?buildingId=] — 내 성별의 층 게시판 목록.
 * 글이 없는 층도 postCount 0 으로 포함 (층별 입장 화면에서 빈 층도 보여야 하므로)
 */
export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    const user = await requireUser();
    const query = parseOrThrow(
      listCommunitiesQuerySchema,
      searchParamsToObject(request.nextUrl.searchParams),
    );
    const gender = resolveBoardGender(user, query.gender);

    const all = await listBuildings();
    const targets = query.buildingId ? all.filter((b) => b.id === query.buildingId) : all;
    if (query.buildingId && targets.length === 0) throw notFound("건물을 찾을 수 없습니다.");

    const stats = await listBoardStats(gender);
    const key = (buildingId: number, floor: string) => `${buildingId}:${floor}`;
    const byBoard = new Map(stats.map((s) => [key(s.buildingId, s.floor), s]));

    return Response.json(
      targets.flatMap((b) =>
        b.floors.map((floor) => {
          const stat = byBoard.get(key(b.id, floor));
          return {
            buildingId: b.id,
            buildingName: b.name,
            floor,
            gender,
            postCount: stat?.postCount ?? 0,
            lastPostAt: stat?.lastPostAt ?? null,
          };
        }),
      ),
    );
  });
}
