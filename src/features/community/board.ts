import "server-only";

import { notFound } from "@/lib/errors";

import { findBuildingById } from "../map/queries";

/** 존재하는 건물·층인지 확인 (없는 게시판은 404) */
export async function findBoardBuilding(buildingId: number, floor: string) {
  const building = await findBuildingById(buildingId);
  if (!building) throw notFound("건물을 찾을 수 없습니다.");
  if (!building.floors.includes(floor)) throw notFound("그 건물에 없는 층이에요.");
  return building;
}
