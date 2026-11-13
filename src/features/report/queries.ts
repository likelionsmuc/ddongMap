import "server-only";

import { and, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";

import { getDb } from "@/db";
import {
  reportParticipants,
  reports,
  toilets,
  type ReportStatus,
  type ReportType,
  type SignalLevel,
} from "@/db/schema";
import { notFound } from "@/lib/errors";

import {
  assertStatusTransition,
  canMergeReport,
  decideResolveVote,
  OPEN_REPORT_STATUSES,
  RESOLVE_VOTES_REQUIRED,
} from "./rules";
import { computeSignal } from "./signal";

const resolveVotesColumn = sql<number>`(
  select count(*) from ${reportParticipants}
  where ${reportParticipants.reportId} = ${reports.id}
    and ${reportParticipants.kind} = 'RESOLVE_VOTE'
)`.mapWith(Number);

const reportViewColumns = {
  id: reports.id,
  toiletId: reports.toiletId,
  type: reports.type,
  content: reports.content,
  status: reports.status,
  duplicateCount: reports.duplicateCount,
  resolveVotes: resolveVotesColumn,
  createdAt: reports.createdAt,
  lastReportedAt: reports.lastReportedAt,
  resolvedAt: reports.resolvedAt,
};

function toView<T extends { toiletId: number }>({ toiletId: _toiletId, ...rest }: T) {
  return { ...rest, resolveVotesRequired: RESOLVE_VOTES_REQUIRED };
}

export async function listReports(
  toiletId: number,
  statuses: ReportStatus[],
  cursor: number | undefined,
  limit: number,
) {
  const rows = await getDb()
    .select(reportViewColumns)
    .from(reports)
    .where(
      and(
        eq(reports.toiletId, toiletId),
        inArray(reports.status, statuses),
        cursor ? lt(reports.id, cursor) : undefined,
      ),
    )
    .orderBy(desc(reports.id))
    .limit(limit + 1);
  return rows.map(toView);
}

export type ReportView = Awaited<ReturnType<typeof listReports>>[number];

/** 관리자 처리 목록: 모든 화장실의 제보 + 어느 화장실인지 (최신순) */
export async function listAllReportsForAdmin(
  statuses: ReportStatus[],
  cursor: number | undefined,
  limit: number,
) {
  const rows = await getDb()
    .select({
      ...reportViewColumns,
      toilet: {
        name: toilets.name,
        buildingId: toilets.buildingId,
        floor: toilets.floor,
        gender: toilets.gender,
        signalLevel: toilets.signalLevel,
      },
    })
    .from(reports)
    .innerJoin(toilets, eq(toilets.id, reports.toiletId))
    .where(and(inArray(reports.status, statuses), cursor ? lt(reports.id, cursor) : undefined))
    .orderBy(desc(reports.id))
    .limit(limit + 1);
  return rows.map((row) => ({ ...row, resolveVotesRequired: RESOLVE_VOTES_REQUIRED }));
}

export async function getReportView(reportId: number): Promise<ReportView | null> {
  const [row] = await getDb()
    .select(reportViewColumns)
    .from(reports)
    .where(eq(reports.id, reportId))
    .limit(1);
  return row ? toView(row) : null;
}

/** 이 사용자가 since 이후 낸(합류 포함) 제보 수 */
export async function countUserReportsSince(userId: number, since: Date) {
  const [row] = await getDb()
    .select({ n: count() })
    .from(reportParticipants)
    .where(
      and(
        eq(reportParticipants.userId, userId),
        eq(reportParticipants.kind, "REPORTER"),
        gte(reportParticipants.createdAt, since),
      ),
    );
  return row.n;
}

/** 같은 화장실·같은 유형을 since 이후 제보한 횟수 */
export async function countUserSameReportSince(
  userId: number,
  toiletId: number,
  type: ReportType,
  since: Date,
) {
  const [row] = await getDb()
    .select({ n: count() })
    .from(reportParticipants)
    .innerJoin(reports, eq(reports.id, reportParticipants.reportId))
    .where(
      and(
        eq(reportParticipants.userId, userId),
        eq(reportParticipants.kind, "REPORTER"),
        gte(reportParticipants.createdAt, since),
        eq(reports.toiletId, toiletId),
        eq(reports.type, type),
      ),
    );
  return row.n;
}

/** 제보 생성 또는 같은 화장실·유형의 열린 제보에 합류 */
export async function createOrMergeReport(input: {
  toiletId: number;
  userId: number;
  type: ReportType;
  content: string | null;
  now: Date;
}): Promise<{ reportId: number; merged: boolean }> {
  const { toiletId, userId, type, content, now } = input;

  return getDb().transaction(async (tx) => {
    let result: { reportId: number; merged: boolean } | null = null;

    if (canMergeReport(type)) {
      // FOR UPDATE: 동시에 같은 제보가 들어와도 duplicate_count 가 정확하도록 잠근다
      const [open] = await tx
        .select({ id: reports.id })
        .from(reports)
        .where(
          and(
            eq(reports.toiletId, toiletId),
            eq(reports.type, type),
            inArray(reports.status, OPEN_REPORT_STATUSES),
          ),
        )
        .orderBy(desc(reports.id))
        .limit(1)
        .for("update");

      if (open) {
        const [already] = await tx
          .select({ userId: reportParticipants.userId })
          .from(reportParticipants)
          .where(
            and(
              eq(reportParticipants.reportId, open.id),
              eq(reportParticipants.userId, userId),
              eq(reportParticipants.kind, "REPORTER"),
            ),
          )
          .limit(1);
        // 같은 사람이 다시 알려도 인원은 늘리지 않는다 (장난 신고 가중 방지)
        if (!already) {
          await tx
            .insert(reportParticipants)
            .values({ reportId: open.id, userId, kind: "REPORTER" });
          await tx
            .update(reports)
            .set({ duplicateCount: sql`${reports.duplicateCount} + 1`, lastReportedAt: now })
            .where(eq(reports.id, open.id));
        }
        result = { reportId: open.id, merged: true };
      }
    }

    if (!result) {
      const [inserted] = await tx
        .insert(reports)
        .values({ toiletId, type, content, lastReportedAt: now });
      await tx
        .insert(reportParticipants)
        .values({ reportId: inserted.insertId, userId, kind: "REPORTER" });
      result = { reportId: inserted.insertId, merged: false };
    }

    // 비품 관련 제보는 화장실 비품 상태에도 바로 반영
    if (type === "NO_PAPER") {
      await tx
        .update(toilets)
        .set({ paperStatus: "EMPTY", paperCheckedAt: now })
        .where(eq(toilets.id, toiletId));
    } else if (type === "NO_SOAP") {
      await tx
        .update(toilets)
        .set({ soapStatus: "EMPTY", soapCheckedAt: now })
        .where(eq(toilets.id, toiletId));
    } else if (type === "BIDET_BROKEN") {
      await tx
        .update(toilets)
        .set({ bidetWorking: false, bidetCheckedAt: now })
        .where(eq(toilets.id, toiletId));
    }

    return result;
  });
}

/** 이용자 해결 확인. 반환: 화장실 ID (신호등 다시 계산용) */
export async function addResolveVote(reportId: number, userId: number, now: Date) {
  return getDb().transaction(async (tx) => {
    const [report] = await tx
      .select({ id: reports.id, toiletId: reports.toiletId, status: reports.status })
      .from(reports)
      .where(eq(reports.id, reportId))
      .limit(1)
      .for("update");
    if (!report) throw notFound("제보를 찾을 수 없습니다.");

    const participants = await tx
      .select({ userId: reportParticipants.userId, kind: reportParticipants.kind })
      .from(reportParticipants)
      .where(eq(reportParticipants.reportId, reportId));

    const { resolve } = decideResolveVote({
      status: report.status,
      isReporter: participants.some((p) => p.userId === userId && p.kind === "REPORTER"),
      alreadyVoted: participants.some((p) => p.userId === userId && p.kind === "RESOLVE_VOTE"),
      currentVotes: participants.filter((p) => p.kind === "RESOLVE_VOTE").length,
    });

    await tx.insert(reportParticipants).values({ reportId, userId, kind: "RESOLVE_VOTE" });
    if (resolve) {
      await tx
        .update(reports)
        .set({ status: "RESOLVED", resolvedAt: now })
        .where(eq(reports.id, reportId));
    }
    return report.toiletId;
  });
}

/** 관리자 상태 변경. 반환: 화장실 ID */
export async function setReportStatus(reportId: number, to: ReportStatus, now: Date) {
  return getDb().transaction(async (tx) => {
    const [report] = await tx
      .select({ toiletId: reports.toiletId, status: reports.status })
      .from(reports)
      .where(eq(reports.id, reportId))
      .limit(1)
      .for("update");
    if (!report) throw notFound("제보를 찾을 수 없습니다.");
    assertStatusTransition(report.status, to);
    await tx
      .update(reports)
      .set({ status: to, resolvedAt: to === "RESOLVED" ? now : null })
      .where(eq(reports.id, reportId));
    return report.toiletId;
  });
}

/** 열린 제보 중 해당 유형 (비품 확인이 해결 확인 1표가 되는 대상) */
export async function findOpenReportIds(toiletId: number, types: ReportType[]) {
  if (types.length === 0) return [];
  const rows = await getDb()
    .select({ id: reports.id })
    .from(reports)
    .where(
      and(
        eq(reports.toiletId, toiletId),
        inArray(reports.type, types),
        inArray(reports.status, OPEN_REPORT_STATUSES),
      ),
    );
  return rows.map((r) => r.id);
}

/** 화장실들의 신호등을 열린 제보로 다시 계산해 저장한다. 반환: id → 신호 */
export async function recomputeSignals(
  toiletIds: number[],
  now = new Date(),
): Promise<Map<number, SignalLevel>> {
  const result = new Map<number, SignalLevel>();
  if (toiletIds.length === 0) return result;
  const db = getDb();

  const open = await db
    .select({
      toiletId: reports.toiletId,
      type: reports.type,
      duplicateCount: reports.duplicateCount,
      lastReportedAt: reports.lastReportedAt,
    })
    .from(reports)
    .where(
      and(inArray(reports.toiletId, toiletIds), inArray(reports.status, OPEN_REPORT_STATUSES)),
    );

  for (const id of new Set(toiletIds)) {
    const level = computeSignal(
      open.filter((r) => r.toiletId === id),
      now,
    );
    result.set(id, level);
    await db
      .update(toilets)
      .set({ signalLevel: level, signalUpdatedAt: now })
      .where(eq(toilets.id, id));
  }
  return result;
}
