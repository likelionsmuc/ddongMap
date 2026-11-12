import type { NextRequest } from "next/server";

import { findToiletsInBounds } from "@/features/toilet/queries";
import { boundsSchema } from "@/features/toilet/schemas";
import { handleRoute, parseOrThrow, searchParamsToObject } from "@/lib/api";

/** GET /api/toilets?swLat=..&swLng=..&neLat=..&neLng=..[&gender=..&buildingId=..] — 지도 영역 안의 화장실 */
export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    const bounds = parseOrThrow(boundsSchema, searchParamsToObject(request.nextUrl.searchParams));
    return Response.json(await findToiletsInBounds(bounds));
  });
}
