import "server-only";

import { and, between, eq, type SQL } from "drizzle-orm";

import { getDb } from "@/db";
import {
  buildings,
  toilets,
  type SignalLevel,
  type SupplyStatus,
  type ToiletGender,
} from "@/db/schema";

import type { Bounds } from "./schemas";
import { averageRating, effectiveSupplyStatus } from "./supplies";

const MAX_TOILETS_PER_REQUEST = 500;

const markerColumns = {
  id: toilets.id,
  buildingId: toilets.buildingId,
  buildingName: buildings.name,
  floor: toilets.floor,
  gender: toilets.gender,
  latitude: toilets.latitude,
  longitude: toilets.longitude,
  signal: toilets.signalLevel,
  paperStatus: toilets.paperStatus,
  paperCheckedAt: toilets.paperCheckedAt,
  hasBidet: toilets.hasBidet,
  ratingSum: toilets.ratingSum,
  reviewCount: toilets.reviewCount,
};

type MarkerRow = {
  id: number;
  buildingId: number | null;
  buildingName: string | null;
  floor: string | null;
  gender: ToiletGender | null;
  latitude: number;
  longitude: number;
  signal: SignalLevel;
  paperStatus: SupplyStatus;
  paperCheckedAt: Date | null;
  hasBidet: boolean;
  ratingSum: number;
  reviewCount: number;
};

function toMarker(row: MarkerRow, now: Date) {
  const { paperStatus, paperCheckedAt, ratingSum, reviewCount, ...rest } = row;
  return {
    ...rest,
    paper: effectiveSupplyStatus(paperStatus, paperCheckedAt, now),
    rating: averageRating(ratingSum, reviewCount),
  };
}

export type ToiletMarker = ReturnType<typeof toMarker>;

function markerFilters(
  box: Pick<Bounds, "swLat" | "swLng" | "neLat" | "neLng">,
  filters: { gender?: ToiletGender; buildingId?: number },
) {
  const conditions: SQL[] = [
    eq(toilets.status, "ACTIVE"),
    between(toilets.latitude, box.swLat, box.neLat),
    between(toilets.longitude, box.swLng, box.neLng),
  ];
  if (filters.gender) conditions.push(eq(toilets.gender, filters.gender));
  if (filters.buildingId) conditions.push(eq(toilets.buildingId, filters.buildingId));
  return and(...conditions);
}

/** 지도 영역 안의 노출 중(ACTIVE)인 화장실 목록 */
export async function findToiletsInBounds(bounds: Bounds, now = new Date()) {
  const rows = await getDb()
    .select(markerColumns)
    .from(toilets)
    .leftJoin(buildings, eq(buildings.id, toilets.buildingId))
    .where(markerFilters(bounds, bounds))
    .limit(MAX_TOILETS_PER_REQUEST);
  return rows.map((row) => toMarker(row, now));
}

/** 내 주변 검색 후보 (사각형 안). 거리 계산·정렬은 geo.rankByDistance 에서 */
export async function findToiletCandidates(
  box: Pick<Bounds, "swLat" | "swLng" | "neLat" | "neLng">,
  filters: { gender?: ToiletGender },
  now = new Date(),
) {
  const rows = await getDb()
    .select(markerColumns)
    .from(toilets)
    .leftJoin(buildings, eq(buildings.id, toilets.buildingId))
    .where(markerFilters(box, filters))
    .limit(MAX_TOILETS_PER_REQUEST * 2);
  return rows.map((row) => toMarker(row, now));
}
