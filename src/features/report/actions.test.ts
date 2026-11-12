import { beforeEach, describe, expect, it, vi } from "vitest";

import { unauthorized, forbidden, notFound } from "@/lib/errors";
import { adminFixture, getRequest, readJson, routeContext, userFixture } from "@/test/helpers";

vi.mock("@/features/auth/session", () => ({ requireUser: vi.fn(), requireAdmin: vi.fn() }));
vi.mock("@/features/toilet/queries", () => ({ findActiveToiletBasic: vi.fn() }));
vi.mock("@/features/report/queries", () => ({
  addResolveVote: vi.fn(),
  countUserReportsSince: vi.fn(),
  countUserSameReportSince: vi.fn(),
  createOrMergeReport: vi.fn(),
  getReportView: vi.fn(),
  listReports: vi.fn(),
  recomputeSignals: vi.fn(),
  setReportStatus: vi.fn(),
}));

const session = await import("@/features/auth/session");
const toiletQueries = await import("@/features/toilet/queries");
const q = await import("@/features/report/queries");
const { createReport, confirmReportResolved, updateReportStatus } = await import("./actions");
const { GET: getReports } = await import("@/app/api/toilets/[toiletId]/reports/route");

const view = {
  id: 55,
  type: "NO_PAPER" as const,
  content: null,
  status: "RECEIVED" as const,
  duplicateCount: 1,
  resolveVotes: 0,
  resolveVotesRequired: 2,
  createdAt: new Date(),
  lastReportedAt: new Date(),
  resolvedAt: null,
};

beforeEach(() => {
  vi.mocked(session.requireUser).mockResolvedValue(userFixture());
  vi.mocked(session.requireAdmin).mockResolvedValue(adminFixture());
  vi.mocked(toiletQueries.findActiveToiletBasic).mockResolvedValue({ id: 3, hasBidet: true });
  vi.mocked(q.countUserReportsSince).mockResolvedValue(0);
  vi.mocked(q.countUserSameReportSince).mockResolvedValue(0);
  vi.mocked(q.createOrMergeReport).mockResolvedValue({ reportId: 55, merged: false });
  vi.mocked(q.recomputeSignals).mockResolvedValue(new Map([[3, "YELLOW"]]));
  vi.mocked(q.getReportView).mockResolvedValue(view);
});

describe("createReport", () => {
  it("제보하면 제보·합류 여부·바뀐 신호등을 돌려준다", async () => {
    const result = await createReport({ toiletId: 3, type: "NO_PAPER" });
    expect(result).toEqual({ ok: true, data: { report: view, merged: false, signal: "YELLOW" } });
    expect(q.createOrMergeReport).toHaveBeenCalledWith(
      expect.objectContaining({ toiletId: 3, userId: 7, type: "NO_PAPER", content: null }),
    );
  });

  it("비로그인은 401", async () => {
    vi.mocked(session.requireUser).mockRejectedValue(unauthorized());
    expect(await createReport({ toiletId: 3, type: "NO_PAPER" })).toMatchObject({
      ok: false,
      error: { code: "UNAUTHORIZED" },
    });
  });

  it("없는/비활성 화장실은 404", async () => {
    vi.mocked(toiletQueries.findActiveToiletBasic).mockResolvedValue(null);
    expect(await createReport({ toiletId: 3, type: "NO_PAPER" })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("비데 없는 화장실의 비데 고장 제보는 400", async () => {
    vi.mocked(toiletQueries.findActiveToiletBasic).mockResolvedValue({ id: 3, hasBidet: false });
    expect(await createReport({ toiletId: 3, type: "BIDET_BROKEN" })).toMatchObject({
      error: { code: "INVALID_INPUT" },
    });
    expect(q.createOrMergeReport).not.toHaveBeenCalled();
  });

  it("ETC 인데 내용 없으면 400", async () => {
    expect(await createReport({ toiletId: 3, type: "ETC" })).toMatchObject({
      error: { code: "INVALID_INPUT" },
    });
  });

  it("내용에 욕설·개인정보가 있으면 422", async () => {
    expect(
      await createReport({ toiletId: 3, type: "ETC", content: "관리인 010-1111-2222" }),
    ).toMatchObject({ error: { code: "CONTENT_BLOCKED" } });
  });

  it("같은 화장실·같은 유형 10분 내 재제보는 429", async () => {
    vi.mocked(q.countUserSameReportSince).mockResolvedValue(1);
    expect(await createReport({ toiletId: 3, type: "NO_PAPER" })).toMatchObject({
      error: { code: "RATE_LIMITED", details: { retryAfterSec: 600 } },
    });
    expect(q.createOrMergeReport).not.toHaveBeenCalled();
  });

  it("1시간 10건 넘으면 429", async () => {
    vi.mocked(q.countUserReportsSince).mockResolvedValue(10);
    expect(await createReport({ toiletId: 3, type: "DIRTY" })).toMatchObject({
      error: { code: "RATE_LIMITED" },
    });
  });

  it("합쳐지면 merged: true", async () => {
    vi.mocked(q.createOrMergeReport).mockResolvedValue({ reportId: 55, merged: true });
    expect(await createReport({ toiletId: 3, type: "NO_PAPER" })).toMatchObject({
      ok: true,
      data: { merged: true },
    });
  });
});

describe("confirmReportResolved", () => {
  it("한 표를 넣고 신호등을 다시 계산한다", async () => {
    vi.mocked(q.addResolveVote).mockResolvedValue(3);
    expect(await confirmReportResolved({ reportId: 55 })).toEqual({ ok: true, data: view });
    expect(q.addResolveVote).toHaveBeenCalledWith(55, 7, expect.any(Date));
    expect(q.recomputeSignals).toHaveBeenCalledWith([3], expect.any(Date));
  });

  it("DB 단계의 판단(제보자 본인 403 등)을 그대로 전달한다", async () => {
    vi.mocked(q.addResolveVote).mockRejectedValue(forbidden("본인"));
    expect(await confirmReportResolved({ reportId: 55 })).toMatchObject({
      error: { code: "FORBIDDEN" },
    });
    expect(q.recomputeSignals).not.toHaveBeenCalled();
  });

  it("잘못된 ID 는 400", async () => {
    expect(await confirmReportResolved({ reportId: -1 })).toMatchObject({
      error: { code: "INVALID_INPUT" },
    });
  });
});

describe("updateReportStatus", () => {
  it("관리자가 아니면 403", async () => {
    vi.mocked(session.requireAdmin).mockRejectedValue(forbidden());
    expect(await updateReportStatus({ reportId: 55, status: "RESOLVED" })).toMatchObject({
      error: { code: "FORBIDDEN" },
    });
    expect(q.setReportStatus).not.toHaveBeenCalled();
  });

  it("RECEIVED 로 되돌리는 요청은 입력 단계에서 400", async () => {
    // @ts-expect-error 잘못된 입력 테스트
    expect(await updateReportStatus({ reportId: 55, status: "RECEIVED" })).toMatchObject({
      error: { code: "INVALID_INPUT" },
    });
  });

  it("없는 제보는 404", async () => {
    vi.mocked(q.setReportStatus).mockRejectedValue(notFound());
    expect(await updateReportStatus({ reportId: 55, status: "CHECKING" })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("성공하면 바뀐 제보", async () => {
    vi.mocked(q.setReportStatus).mockResolvedValue(3);
    expect(await updateReportStatus({ reportId: 55, status: "RESOLVED" })).toEqual({
      ok: true,
      data: view,
    });
  });
});

describe("GET /api/toilets/{toiletId}/reports", () => {
  const call = (id: string, qs = "") =>
    getReports(getRequest(`/api/toilets/${id}/reports${qs}`), routeContext({ toiletId: id }));

  it("커서 페이지로 돌려준다", async () => {
    vi.mocked(q.listReports).mockResolvedValue([view, { ...view, id: 54 }, { ...view, id: 53 }]);
    const { status, body } = await readJson(await call("3", "?limit=2"));
    expect(status).toBe(200);
    expect(body.items).toHaveLength(2);
    expect(body.nextCursor).toBe(54);
    expect(q.listReports).toHaveBeenCalledWith(3, ["RECEIVED", "CHECKING"], undefined, 2);
  });

  it("잘못된 ID 는 400, 없는 화장실은 404", async () => {
    expect((await call("abc")).status).toBe(400);
    vi.mocked(toiletQueries.findActiveToiletBasic).mockResolvedValue(null);
    expect((await call("3")).status).toBe(404);
  });

  it("잘못된 status 는 400", async () => {
    expect((await call("3", "?status=OPEN")).status).toBe(400);
  });
});
