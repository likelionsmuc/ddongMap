import type { NextRequest } from "next/server";

import { boundingBox, rankByDistance } from "@/features/map/geo";
import { findToiletCandidates } from "@/features/toilet/queries";
import { NEARBY_RADIUS_M, nearbySchema } from "@/features/toilet/schemas";
import { handleRoute, parseOrThrow, searchParamsToObject } from "@/lib/api";

/**
 * GET /api/toilets/nearby?lat=..&lng=..[&gender=..&limit=..] — 내 주변 화장실 (거리순)
 * 위치 데이터 최소화: lat/lng 는 계산에만 쓰고 DB·로그에 남기지 않는다.
 */
export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    const query = parseOrThrow(nearbySchema, searchParamsToObject(request.nextUrl.searchParams));
    const origin = { latitude: query.lat, longitude: query.lng };
    const candidates = await findToiletCandidates(boundingBox(origin, NEARBY_RADIUS_M), {
      gender: query.gender,
    });
    return Response.json(rankByDistance(candidates, origin, query.limit, NEARBY_RADIUS_M));
  });
}
