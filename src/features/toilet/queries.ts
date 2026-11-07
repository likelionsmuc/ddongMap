import "server-only";

import { and, between, eq } from "drizzle-orm";

import { getDb } from "@/db";
import { toilets } from "@/db/schema";

import type { Bounds } from "./schemas";

const MAX_TOILETS_PER_REQUEST = 500;

/** 지도 영역 안의 노출 중(ACTIVE)인 화장실 목록 */
export async function findToiletsInBounds(bounds: Bounds) {
  const rows = await getDb()
    .select({
      id: toilets.id,
      name: toilets.name,
      category: toilets.category,
      latitude: toilets.latitude,
      longitude: toilets.longitude,
      ratingSum: toilets.ratingSum,
      reviewCount: toilets.reviewCount,
    })
    .from(toilets)
    .where(
      and(
        eq(toilets.status, "ACTIVE"),
        between(toilets.latitude, bounds.swLat, bounds.neLat),
        between(toilets.longitude, bounds.swLng, bounds.neLng),
      ),
    )
    .limit(MAX_TOILETS_PER_REQUEST);

  return rows.map(({ ratingSum, reviewCount, ...rest }) => ({
    ...rest,
    reviewCount,
    rating: reviewCount > 0 ? Math.round((ratingSum / reviewCount) * 10) / 10 : null,
  }));
}

export type ToiletMarker = Awaited<ReturnType<typeof findToiletsInBounds>>[number];
