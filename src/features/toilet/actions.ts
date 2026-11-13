"use server";

import { requireAdmin, requireUser } from "@/features/auth/session";
import { lookupPlace } from "@/features/map/kakaoLocal";
import { findBuildingById, findBuildingByName, listBuildings } from "@/features/map/queries";
import { addResolveVote, findOpenReportIds, recomputeSignals } from "@/features/report/queries";
import { SUPPLY_REPORT_TYPES } from "@/features/report/rules";
import { runAction, type ActionResult } from "@/lib/action";
import { assertCleanContent } from "@/lib/contentFilter";
import { AppError, badRequest, notFound } from "@/lib/errors";
import { assertUnderLimit, RATE_LIMITS, windowStart } from "@/lib/rateLimit";

import type { ReportType } from "@/db/schema";

import type { Supplies } from "./detail";
import {
  applyToiletReview,
  countToiletsCreatedSince,
  countSupplyChecksSince,
  findActiveToiletBasic,
  findToiletAtLocation,
  findToiletDetail,
  insertUserToilet,
  saveSupplyCheck,
  type BuildingTarget,
} from "./queries";
import {
  assertNearBuilding,
  assertNoBuildingTooClose,
  assertNoDuplicateToilet,
  toiletName,
  withFloor,
} from "./registration";
import {
  confirmSuppliesSchema,
  requestToiletSchema,
  reviewToiletRequestSchema,
  type ConfirmSuppliesInput,
  type RequestToiletInput,
  type ReviewToiletRequestInput,
} from "./schemas";

/**
 * "지금 확인했어요" (API 명세서 5-2).
 * 비품이 있다고 확인하면 그 비품의 열린 제보에 해결 확인 1표를 더한다.
 */
export async function confirmSupplies(
  input: ConfirmSuppliesInput,
): Promise<ActionResult<Supplies>> {
  return runAction(confirmSuppliesSchema, input, async ({ toiletId, ...update }) => {
    const user = await requireUser();
    const toilet = await findActiveToiletBasic(toiletId);
    if (!toilet) throw notFound("화장실을 찾을 수 없습니다.");
    if (update.bidetWorking !== undefined && !toilet.hasBidet) {
      throw badRequest("비데가 없는 화장실이에요.");
    }

    const now = new Date();
    assertUnderLimit(
      await countSupplyChecksSince(user.id, toiletId, windowStart(RATE_LIMITS.supplyCheck, now)),
      RATE_LIMITS.supplyCheck,
    );
    await saveSupplyCheck(toiletId, user.id, update, now);

    const resolvedTypes: ReportType[] = [];
    if (update.paper === "AVAILABLE") resolvedTypes.push(SUPPLY_REPORT_TYPES.paper);
    if (update.soap === "AVAILABLE") resolvedTypes.push(SUPPLY_REPORT_TYPES.soap);
    if (update.bidetWorking === true) resolvedTypes.push(SUPPLY_REPORT_TYPES.bidet);

    let voted = false;
    for (const reportId of await findOpenReportIds(toiletId, resolvedTypes)) {
      try {
        await addResolveVote(reportId, user.id, now);
        voted = true;
      } catch (error) {
        // 내가 낸 제보이거나 이미 확인한 제보면 표만 건너뛴다 (비품 확인 자체는 성공)
        if (!(error instanceof AppError)) throw error;
      }
    }
    if (voted) await recomputeSignals([toiletId], now);

    const detail = await findToiletDetail(toiletId, now);
    if (!detail) throw notFound("화장실을 찾을 수 없습니다.");
    return detail.supplies;
  });
}

/**
 * 화장실 등록 (API 명세서 6-1). MVP 에서는 검수 없이 바로 지도에 노출한다.
 * 지도에서 찍은 위치로 등록하고, 목록에 없는 건물이면 그 위치에 건물도 함께 만든다.
 */
export async function requestToilet(
  input: RequestToiletInput,
): Promise<ActionResult<{ id: number; buildingId: number; status: "ACTIVE" }>> {
  return runAction(requestToiletSchema, input, async (data) => {
    const user = await requireUser();
    const point = { latitude: data.latitude, longitude: data.longitude };
    assertCleanContent(data.locationNote);
    assertCleanContent(data.address);

    // 새 건물이라고 했어도 같은 이름이 있으면 그 건물에 붙인다
    const building =
      data.buildingId !== undefined
        ? await findBuildingById(data.buildingId)
        : await findBuildingByName(data.newBuildingName!);
    if (data.buildingId !== undefined && !building) throw notFound("건물을 찾을 수 없습니다.");

    let target: BuildingTarget;
    if (building) {
      assertNearBuilding(building, point, data.buildingId === undefined);
      assertNoDuplicateToilet(
        await findToiletAtLocation(building.id, data.floor, data.gender, ["ACTIVE", "PENDING"]),
      );
      target = {
        kind: "existing",
        id: building.id,
        floors: withFloor(building.floors, data.floor),
      };
    } else {
      assertCleanContent(data.newBuildingName);
      assertNoBuildingTooClose(await listBuildings(), point);
      target = { kind: "new", name: data.newBuildingName!, ...point, floors: [data.floor] };
    }

    // 검수가 없으니 하루 등록 수로 도배를 막는다
    const now = new Date();
    assertUnderLimit(
      await countToiletsCreatedSince(user.id, windowStart(RATE_LIMITS.toiletRegister, now)),
      RATE_LIMITS.toiletRegister,
    );

    // 주소는 서버가 좌표로 조회한 값이 기본. 사용자가 고쳤으면 그 값을 도로명 주소 자리에 둔다
    const place = await lookupPlace(point);
    const edited = data.address !== null && data.address !== place.lotAddress;
    const { id, buildingId } = await insertUserToilet(target, {
      name: toiletName(building?.name ?? data.newBuildingName!, data.floor, data.gender),
      floor: data.floor,
      gender: data.gender,
      ...point,
      roadAddress: edited ? data.address : place.roadAddress,
      lotAddress: place.lotAddress,
      locationNote: data.locationNote,
      hasBidet: data.hasBidet,
      stallCount: data.stallCount ?? null,
      createdBy: user.id,
    });
    return { id, buildingId, status: "ACTIVE" as const };
  });
}

/** 관리자 승인/반려 (API 명세서 6-4) */
export async function reviewToiletRequest(
  input: ReviewToiletRequestInput,
): Promise<ActionResult<{ id: number; status: "ACTIVE" | "CLOSED" }>> {
  return runAction(reviewToiletRequestSchema, input, async (data) => {
    await requireAdmin();
    await applyToiletReview(data.toiletId, data, new Date());
    return {
      id: data.toiletId,
      status: data.decision === "APPROVE" ? ("ACTIVE" as const) : ("CLOSED" as const),
    };
  });
}
