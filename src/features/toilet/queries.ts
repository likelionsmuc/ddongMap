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

import { recomputeSignals } from "../report/queries";
import { needsSignalRefresh } from "../report/signal";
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
  signalUpdatedAt: toilets.signalUpdatedAt,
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
  signalUpdatedAt: Date | null;
  paperStatus: SupplyStatus;
  paperCheckedAt: Date | null;
  hasBidet: boolean;
  ratingSum: number;
  reviewCount: number;
};

function toMarker(row: MarkerRow, now: Date) {
  const {
    paperStatus,
    paperCheckedAt,
    ratingSum,
    reviewCount,
    signalUpdatedAt: _signalUpdatedAt,
    ...rest
  } = row;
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

/**
 * 시간 감쇄로 신호등이 내려가야 하는 핀만 골라 다시 계산한다 (API 명세서 10장).
 * 제보가 없는 GREEN 핀은 건드리지 않으므로 보통 몇 개 안 된다.
 */
async function withFreshSignals(rows: MarkerRow[], now: Date): Promise<MarkerRow[]> {
  const staleIds = rows
    .filter((r) => needsSignalRefresh(r.signal, r.signalUpdatedAt, now))
    .map((r) => r.id);
  if (staleIds.length === 0) return rows;
  const fresh = await recomputeSignals(staleIds, now);
  return rows.map((r) => (fresh.has(r.id) ? { ...r, signal: fresh.get(r.id)! } : r));
}

/** 지도 영역 안의 노출 중(ACTIVE)인 화장실 목록 */
export async function findToiletsInBounds(bounds: Bounds, now = new Date()) {
  const rows = await getDb()
    .select(markerColumns)
    .from(toilets)
    .leftJoin(buildings, eq(buildings.id, toilets.buildingId))
    .where(markerFilters(bounds, bounds))
    .limit(MAX_TOILETS_PER_REQUEST);
  return (await withFreshSignals(rows, now)).map((row) => toMarker(row, now));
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
  return (await withFreshSignals(rows, now)).map((row) => toMarker(row, now));
}

/** 쓰기 작업 전에 확인하는 노출 중(ACTIVE)인 화장실 */
export async function findActiveToiletBasic(
  id: number,
): Promise<{ id: number; hasBidet: boolean } | null> {
  const [row] = await getDb()
    .select({ id: toilets.id, hasBidet: toilets.hasBidet })
    .from(toilets)
    .where(and(eq(toilets.id, id), eq(toilets.status, "ACTIVE")))
    .limit(1);
  return row ?? null;
}
