import type { NextRequest } from "next/server";

import { findToiletsInBounds } from "@/features/toilet/queries";
import { boundsSchema } from "@/features/toilet/schemas";
import { validationError } from "@/lib/api";

/** GET /api/toilets?swLat=..&swLng=..&neLat=..&neLng=.. — 지도 영역 안의 화장실 */
export async function GET(request: NextRequest) {
  const parsed = boundsSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!parsed.success) return validationError(parsed.error);

  const toilets = await findToiletsInBounds(parsed.data);
  return Response.json(toilets);
}
