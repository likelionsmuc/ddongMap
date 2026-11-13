import type { ToiletGender } from "@/db/schema";
import { alreadyExists, badRequest, invalidState } from "@/lib/errors";

import { floorRank } from "../map/campus";
import { haversineMeters, type LatLng } from "../map/geo";

/** 등록 핀이 건물에서 이보다 멀면 잘못 찍은 것으로 본다 */
export const MAX_DISTANCE_FROM_BUILDING_M = 300;
/** 새 건물을 만들 때 이보다 가까운 건물이 있으면 같은 건물을 또 만드는 것으로 본다 */
export const MIN_GAP_BETWEEN_BUILDINGS_M = 30;

export function floorLabel(floor: string) {
  return floor.startsWith("B") ? `지하 ${floor.slice(1)}층` : `${floor}층`;
}

const GENDER_LABEL: Record<ToiletGender, string> = {
  MALE: "남자",
  FEMALE: "여자",
  ACCESSIBLE: "장애인",
};

/** 예: "본관 지하 1층 여자 화장실" */
export function toiletName(buildingName: string, floor: string, gender: ToiletGender) {
  return `${buildingName} ${floorLabel(floor)} ${GENDER_LABEL[gender]} 화장실`;
}

/**
 * 기존 건물에 등록할 때: 찍은 위치가 그 건물 근처인지.
 * 새 건물 이름이 이미 있는 건물과 같은데 멀리 있으면(byName) 다른 곳의 동명 건물이다 —
 * 건물 이름은 유일해야 해서(uk_buildings_name) 이름을 바꿔 달라고 한다.
 */
export function assertNearBuilding(
  building: LatLng & { id: number; name: string },
  point: LatLng,
  byName = false,
) {
  if (haversineMeters(building, point) <= MAX_DISTANCE_FROM_BUILDING_M) return;
  if (byName) {
    throw alreadyExists(
      `다른 곳에 '${building.name}' 건물이 이미 있어요. 동네·학교 이름을 붙여 조금 다르게 적어 주세요.`,
      { buildingId: building.id },
    );
  }
  throw badRequest("건물에서 너무 먼 위치예요. 핀 위치를 다시 확인해 주세요.");
}

/** 새 건물을 만들 때: 바로 옆에 이미 등록된 건물이 있으면 그 건물을 고르게 한다 */
export function assertNoBuildingTooClose(
  buildings: (LatLng & { id: number; name: string })[],
  point: LatLng,
) {
  const close = buildings.find((b) => haversineMeters(b, point) < MIN_GAP_BETWEEN_BUILDINGS_M);
  if (close) {
    throw alreadyExists(`바로 옆에 '${close.name}'이 이미 있어요. 그 건물을 골라 주세요.`, {
      buildingId: close.id,
    });
  }
}

/**
 * 층 목록에 등록하는 층을 넣은 새 목록 (아래층부터). 이미 있으면 null.
 * 사용자가 만든 건물은 처음에 층 정보가 없어서 등록되는 층으로 채워 간다.
 */
export function withFloor(floors: string[], floor: string): string[] | null {
  if (floors.includes(floor)) return null;
  return [...floors, floor].sort((a, b) => floorRank(a) - floorRank(b));
}

export function assertNoDuplicateToilet(existingId: number | null) {
  if (existingId !== null) {
    throw alreadyExists("이미 등록됐거나 검수 중인 화장실이에요.", { toiletId: existingId });
  }
}

/** 관리자 검수: PENDING 만 처리, 승인 시 같은 위치에 이미 노출 중인 화장실이 생겼으면 409 */
export function assertReviewable(
  status: string,
  decision: "APPROVE" | "REJECT",
  activeDuplicateId: number | null,
) {
  if (status !== "PENDING") throw invalidState("검수 대기 중인 요청이 아니에요.");
  if (decision === "APPROVE" && activeDuplicateId !== null) {
    throw alreadyExists("같은 위치에 이미 노출 중인 화장실이 있어요.", {
      toiletId: activeDuplicateId,
    });
  }
}
