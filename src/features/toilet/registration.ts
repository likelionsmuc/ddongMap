import type { ToiletGender } from "@/db/schema";
import { alreadyExists, badRequest, invalidState } from "@/lib/errors";

import { haversineMeters, type LatLng } from "../map/geo";

/** 등록 핀이 건물에서 이보다 멀면 잘못 찍은 것으로 본다 */
export const MAX_DISTANCE_FROM_BUILDING_M = 300;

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

/** 등록 요청 위치 검증: 건물에 있는 층인지, 건물 근처인지 */
export function assertRequestLocation(
  building: LatLng & { floors: string[] },
  request: LatLng & { floor: string },
) {
  if (!building.floors.includes(request.floor)) {
    throw badRequest("그 건물에 없는 층이에요.");
  }
  if (haversineMeters(building, request) > MAX_DISTANCE_FROM_BUILDING_M) {
    throw badRequest("건물에서 너무 먼 위치예요. 핀 위치를 다시 확인해 주세요.");
  }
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
