"use server";

import { requireAdmin, requireUser } from "@/features/auth/session";
import { findActiveToiletBasic } from "@/features/toilet/queries";
import { runAction, type ActionResult } from "@/lib/action";
import { assertCleanContent } from "@/lib/contentFilter";
import { notFound } from "@/lib/errors";
import { assertUnderLimit, RATE_LIMITS, windowStart } from "@/lib/rateLimit";

import type { SignalLevel } from "@/db/schema";

import {
  addResolveVote,
  countUserReportsSince,
  countUserSameReportSince,
  createOrMergeReport,
  getReportView,
  recomputeSignals,
  setReportStatus,
  type ReportView,
} from "./queries";
import { assertReportFitsToilet } from "./rules";
import {
  createReportSchema,
  resolveVoteSchema,
  updateReportStatusSchema,
  type CreateReportInput,
  type ResolveVoteInput,
  type UpdateReportStatusInput,
} from "./schemas";

async function loadView(reportId: number) {
  const view = await getReportView(reportId);
  if (!view) throw notFound("제보를 찾을 수 없습니다.");
  return view;
}

/** 3초 제보 (API 명세서 9-2) */
export async function createReport(
  input: CreateReportInput,
): Promise<ActionResult<{ report: ReportView; merged: boolean; signal: SignalLevel }>> {
  return runAction(createReportSchema, input, async ({ toiletId, type, content }) => {
    const user = await requireUser();
    const toilet = await findActiveToiletBasic(toiletId);
    if (!toilet) throw notFound("화장실을 찾을 수 없습니다.");
    assertReportFitsToilet(type, toilet);
    assertCleanContent(content);

    const now = new Date();
    assertUnderLimit(
      await countUserSameReportSince(
        user.id,
        toiletId,
        type,
        windowStart(RATE_LIMITS.sameReport, now),
      ),
      RATE_LIMITS.sameReport,
    );
    assertUnderLimit(
      await countUserReportsSince(user.id, windowStart(RATE_LIMITS.reportTotal, now)),
      RATE_LIMITS.reportTotal,
    );

    const { reportId, merged } = await createOrMergeReport({
      toiletId,
      userId: user.id,
      type,
      content,
      now,
    });
    const signals = await recomputeSignals([toiletId], now);
    return { report: await loadView(reportId), merged, signal: signals.get(toiletId)! };
  });
}

/** 이용자 해결 확인 (API 명세서 9-3) */
export async function confirmReportResolved(
  input: ResolveVoteInput,
): Promise<ActionResult<ReportView>> {
  return runAction(resolveVoteSchema, input, async ({ reportId }) => {
    const user = await requireUser();
    const now = new Date();
    const toiletId = await addResolveVote(reportId, user.id, now);
    await recomputeSignals([toiletId], now);
    return loadView(reportId);
  });
}

/** 관리자 처리 상태 변경 (API 명세서 9-4) */
export async function updateReportStatus(
  input: UpdateReportStatusInput,
): Promise<ActionResult<ReportView>> {
  return runAction(updateReportStatusSchema, input, async ({ reportId, status }) => {
    await requireAdmin();
    const now = new Date();
    const toiletId = await setReportStatus(reportId, status, now);
    await recomputeSignals([toiletId], now);
    return loadView(reportId);
  });
}
