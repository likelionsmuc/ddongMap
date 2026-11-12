import type { SignalLevel, SupplyStatus, ToiletGender } from "@/db/schema";

import { averageRating, effectiveSupplyStatus } from "./supplies";

export type ToiletDetailRow = {
  id: number;
  buildingId: number | null;
  buildingName: string | null;
  floor: string | null;
  gender: ToiletGender | null;
  locationNote: string | null;
  latitude: number;
  longitude: number;
  signalLevel: SignalLevel;
  signalUpdatedAt: Date | null;
  paperStatus: SupplyStatus;
  paperCheckedAt: Date | null;
  soapStatus: SupplyStatus;
  soapCheckedAt: Date | null;
  hasBidet: boolean;
  bidetWorking: boolean | null;
  bidetCheckedAt: Date | null;
  ratingSum: number;
  reviewCount: number;
  stallCount: number | null;
  isSingleRoom: boolean | null;
  partitionNote: string | null;
  nearElevator: boolean | null;
};

const BIDET_STALE_MS = 6 * 60 * 60 * 1000;

export function toSupplies(row: ToiletDetailRow, now: Date) {
  const bidetFresh =
    row.bidetCheckedAt !== null && now.getTime() - row.bidetCheckedAt.getTime() <= BIDET_STALE_MS;
  return {
    paper: {
      status: effectiveSupplyStatus(row.paperStatus, row.paperCheckedAt, now),
      lastCheckedAt: row.paperCheckedAt,
    },
    soap: {
      status: effectiveSupplyStatus(row.soapStatus, row.soapCheckedAt, now),
      lastCheckedAt: row.soapCheckedAt,
    },
    bidet: {
      hasBidet: row.hasBidet,
      // 비데가 없으면 작동 여부는 의미가 없고, 오래된 확인 값은 "모름"(null)
      working: row.hasBidet && bidetFresh ? row.bidetWorking : null,
      lastCheckedAt: row.hasBidet ? row.bidetCheckedAt : null,
    },
  };
}

/** API 명세서 5-1 응답 */
export function toToiletDetail(
  row: ToiletDetailRow,
  signal: { level: SignalLevel; openReportCount: number; updatedAt: Date | null },
  now: Date,
) {
  return {
    id: row.id,
    building: row.buildingId !== null ? { id: row.buildingId, name: row.buildingName ?? "" } : null,
    floor: row.floor,
    gender: row.gender,
    locationNote: row.locationNote,
    latitude: row.latitude,
    longitude: row.longitude,
    signal,
    supplies: toSupplies(row, now),
    cleanliness: {
      average: averageRating(row.ratingSum, row.reviewCount),
      count: row.reviewCount,
    },
    stallCount: row.stallCount,
    privacy: { isSingleRoom: row.isSingleRoom, partitionNote: row.partitionNote },
    accessibility: { isAccessible: row.gender === "ACCESSIBLE", nearElevator: row.nearElevator },
  };
}

export type ToiletDetail = ReturnType<typeof toToiletDetail>;
export type Supplies = ReturnType<typeof toSupplies>;
