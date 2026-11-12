"use server";

import { requireAdmin, requireUser } from "@/features/auth/session";
import { findBuildingById } from "@/features/map/queries";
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
  countPendingRequestsByUser,
  countSupplyChecksSince,
  findActiveToiletBasic,
  findToiletAtLocation,
  findToiletDetail,
  insertToiletRequest,
  saveSupplyCheck,
} from "./queries";
import { assertNoDuplicateToilet, assertRequestLocation, toiletName } from "./registration";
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

/** 화장실 등록 요청 (API 명세서 6-1). 관리자 승인 전까지 지도에 보이지 않는다 */
export async function requestToilet(
  input: RequestToiletInput,
): Promise<ActionResult<{ id: number; status: "PENDING" }>> {
  return runAction(requestToiletSchema, input, async (data) => {
    const user = await requireUser();
    const building = await findBuildingById(data.buildingId);
    if (!building) throw notFound("건물을 찾을 수 없습니다.");
    assertRequestLocation(building, data);
    assertCleanContent(data.locationNote);
    assertNoDuplicateToilet(
      await findToiletAtLocation(data.buildingId, data.floor, data.gender, ["ACTIVE", "PENDING"]),
    );
    assertUnderLimit(await countPendingRequestsByUser(user.id), RATE_LIMITS.pendingToiletRequests);

    const id = await insertToiletRequest({
      name: toiletName(building.name, data.floor, data.gender),
      buildingId: data.buildingId,
      floor: data.floor,
      gender: data.gender,
      latitude: data.latitude,
      longitude: data.longitude,
      locationNote: data.locationNote,
      hasBidet: data.hasBidet,
      stallCount: data.stallCount ?? null,
      createdBy: user.id,
    });
    return { id, status: "PENDING" as const };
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
