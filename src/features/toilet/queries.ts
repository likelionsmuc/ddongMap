import "server-only";

import { and, between, count, eq, gte, inArray, type SQL } from "drizzle-orm";

import { getDb } from "@/db";
import {
  buildings,
  reports,
  supplyChecks,
  toilets,
  type SignalLevel,
  type SupplyStatus,
  type ToiletGender,
} from "@/db/schema";

import { recomputeSignals } from "../report/queries";
import { OPEN_REPORT_STATUSES } from "../report/rules";
import { needsSignalRefresh } from "../report/signal";
import { toToiletDetail, type ToiletDetail } from "./detail";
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

const detailColumns = {
  id: toilets.id,
  buildingId: toilets.buildingId,
  buildingName: buildings.name,
  floor: toilets.floor,
  gender: toilets.gender,
  locationNote: toilets.locationNote,
  latitude: toilets.latitude,
  longitude: toilets.longitude,
  signalLevel: toilets.signalLevel,
  signalUpdatedAt: toilets.signalUpdatedAt,
  paperStatus: toilets.paperStatus,
  paperCheckedAt: toilets.paperCheckedAt,
  soapStatus: toilets.soapStatus,
  soapCheckedAt: toilets.soapCheckedAt,
  hasBidet: toilets.hasBidet,
  bidetWorking: toilets.bidetWorking,
  bidetCheckedAt: toilets.bidetCheckedAt,
  ratingSum: toilets.ratingSum,
  reviewCount: toilets.reviewCount,
  stallCount: toilets.stallCount,
  isSingleRoom: toilets.isSingleRoom,
  partitionNote: toilets.partitionNote,
  nearElevator: toilets.nearElevator,
};

/** 노출 중인 화장실 상세. 신호등이 오래됐으면 다시 계산해서 돌려준다 */
export async function findToiletDetail(id: number, now = new Date()): Promise<ToiletDetail | null> {
  const db = getDb();
  const [row] = await db
    .select(detailColumns)
    .from(toilets)
    .leftJoin(buildings, eq(buildings.id, toilets.buildingId))
    .where(and(eq(toilets.id, id), eq(toilets.status, "ACTIVE")))
    .limit(1);
  if (!row) return null;

  let level = row.signalLevel;
  let updatedAt = row.signalUpdatedAt;
  if (needsSignalRefresh(level, updatedAt, now)) {
    level = (await recomputeSignals([id], now)).get(id) ?? level;
    updatedAt = now;
  }
  const [{ n }] = await db
    .select({ n: count() })
    .from(reports)
    .where(and(eq(reports.toiletId, id), inArray(reports.status, OPEN_REPORT_STATUSES)));

  return toToiletDetail(row, { level, openReportCount: n, updatedAt }, now);
}

/** 이 사용자가 since 이후 이 화장실에서 "지금 확인했어요"를 누른 횟수 */
export async function countSupplyChecksSince(userId: number, toiletId: number, since: Date) {
  const [row] = await getDb()
    .select({ n: count() })
    .from(supplyChecks)
    .where(
      and(
        eq(supplyChecks.userId, userId),
        eq(supplyChecks.toiletId, toiletId),
        gte(supplyChecks.createdAt, since),
      ),
    );
  return row.n;
}

export type SupplyUpdate = {
  paper?: "AVAILABLE" | "EMPTY";
  soap?: "AVAILABLE" | "EMPTY";
  bidetWorking?: boolean;
};

/** 비품 상태 갱신 + 확인 기록 */
export async function saveSupplyCheck(
  toiletId: number,
  userId: number,
  update: SupplyUpdate,
  now: Date,
) {
  await getDb().transaction(async (tx) => {
    await tx
      .update(toilets)
      .set({
        ...(update.paper ? { paperStatus: update.paper, paperCheckedAt: now } : {}),
        ...(update.soap ? { soapStatus: update.soap, soapCheckedAt: now } : {}),
        ...(update.bidetWorking !== undefined
          ? { bidetWorking: update.bidetWorking, bidetCheckedAt: now }
          : {}),
      })
      .where(eq(toilets.id, toiletId));
    await tx.insert(supplyChecks).values({ toiletId, userId, createdAt: now });
  });
}
