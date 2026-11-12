import { beforeEach, describe, expect, it, vi } from "vitest";

import { notFound, forbidden, unauthorized } from "@/lib/errors";
import { getRequest, readJson, routeContext, userFixture } from "@/test/helpers";

import { toToiletDetail, type ToiletDetailRow } from "./detail";
import { confirmSuppliesSchema } from "./schemas";

vi.mock("@/features/auth/session", () => ({ requireUser: vi.fn(), requireAdmin: vi.fn() }));
vi.mock("@/features/toilet/queries", () => ({
  countSupplyChecksSince: vi.fn(),
  findActiveToiletBasic: vi.fn(),
  findToiletDetail: vi.fn(),
  saveSupplyCheck: vi.fn(),
}));
vi.mock("@/features/report/queries", () => ({
  addResolveVote: vi.fn(),
  findOpenReportIds: vi.fn(),
  recomputeSignals: vi.fn(),
}));

const session = await import("@/features/auth/session");
const q = await import("@/features/toilet/queries");
const reportQ = await import("@/features/report/queries");
const { confirmSupplies } = await import("./actions");
const { GET: getDetail } = await import("@/app/api/toilets/[toiletId]/route");

const now = new Date("2026-11-12T12:00:00Z");
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);

const row = (overrides: Partial<ToiletDetailRow> = {}): ToiletDetailRow => ({
  id: 12,
  buildingId: 1,
  buildingName: "본관",
  floor: "2",
  gender: "FEMALE",
  locationNote: "엘리베이터 옆",
  latitude: 37.6,
  longitude: 126.9,
  signalLevel: "GREEN",
  signalUpdatedAt: null,
  paperStatus: "EMPTY",
  paperCheckedAt: minutesAgo(5),
  soapStatus: "AVAILABLE",
  soapCheckedAt: minutesAgo(60 * 7),
  hasBidet: true,
  bidetWorking: true,
  bidetCheckedAt: minutesAgo(10),
  ratingSum: 19,
  reviewCount: 5,
  stallCount: 4,
  isSingleRoom: false,
  partitionNote: null,
  nearElevator: true,
  ...overrides,
});

const signal = { level: "GREEN" as const, openReportCount: 0, updatedAt: null };

describe("toToiletDetail", () => {
  it("명세 형식으로 바꾸고, 6시간 지난 비품은 확인 필요로", () => {
    const detail = toToiletDetail(row(), signal, now);
    expect(detail.supplies.paper).toEqual({ status: "EMPTY", lastCheckedAt: minutesAgo(5) });
    expect(detail.supplies.soap.status).toBe("UNKNOWN");
    expect(detail.supplies.bidet).toEqual({
      hasBidet: true,
      working: true,
      lastCheckedAt: minutesAgo(10),
    });
    expect(detail.cleanliness).toEqual({ average: 3.8, count: 5 });
    expect(detail.building).toEqual({ id: 1, name: "본관" });
    expect(detail.accessibility.isAccessible).toBe(false);
  });

  it("비데가 없으면 작동 여부·확인 시각은 null", () => {
    const detail = toToiletDetail(row({ hasBidet: false, bidetWorking: true }), signal, now);
    expect(detail.supplies.bidet).toEqual({ hasBidet: false, working: null, lastCheckedAt: null });
  });

  it("비데 확인이 오래됐으면 작동 여부는 모름(null)", () => {
    const detail = toToiletDetail(row({ bidetCheckedAt: minutesAgo(60 * 7) }), signal, now);
    expect(detail.supplies.bidet.working).toBeNull();
  });

  it("건물 없는 화장실(공공데이터), 리뷰 없음, 장애인 화장실", () => {
    const detail = toToiletDetail(
      row({
        buildingId: null,
        buildingName: null,
        reviewCount: 0,
        ratingSum: 0,
        gender: "ACCESSIBLE",
      }),
      signal,
      now,
    );
    expect(detail.building).toBeNull();
    expect(detail.cleanliness).toEqual({ average: null, count: 0 });
    expect(detail.accessibility.isAccessible).toBe(true);
  });
});

describe("confirmSuppliesSchema", () => {
  it("항목이 하나도 없으면 거부", () => {
    expect(confirmSuppliesSchema.safeParse({ toiletId: 1 }).success).toBe(false);
  });

  it("bidetWorking: false 도 항목으로 인정", () => {
    expect(confirmSuppliesSchema.safeParse({ toiletId: 1, bidetWorking: false }).success).toBe(
      true,
    );
  });

  it("UNKNOWN 으로 확인하는 건 불가", () => {
    expect(confirmSuppliesSchema.safeParse({ toiletId: 1, paper: "UNKNOWN" }).success).toBe(false);
  });
});

describe("confirmSupplies", () => {
  const detail = toToiletDetail(row(), signal, now);

  beforeEach(() => {
    vi.mocked(session.requireUser).mockResolvedValue(userFixture());
    vi.mocked(q.findActiveToiletBasic).mockResolvedValue({ id: 12, hasBidet: true });
    vi.mocked(q.countSupplyChecksSince).mockResolvedValue(0);
    vi.mocked(q.findToiletDetail).mockResolvedValue(detail);
    vi.mocked(reportQ.findOpenReportIds).mockResolvedValue([]);
  });

  it("비품 상태를 저장하고 최신 supplies 를 돌려준다", async () => {
    expect(await confirmSupplies({ toiletId: 12, paper: "EMPTY" })).toEqual({
      ok: true,
      data: detail.supplies,
    });
    expect(q.saveSupplyCheck).toHaveBeenCalledWith(12, 7, { paper: "EMPTY" }, expect.any(Date));
    // EMPTY 로 확인해도 제보를 만들거나 해결 처리하지 않는다
    expect(reportQ.findOpenReportIds).toHaveBeenCalledWith(12, []);
  });

  it("AVAILABLE 확인은 해당 제보에 해결 확인 1표 + 신호등 재계산", async () => {
    vi.mocked(reportQ.findOpenReportIds).mockResolvedValue([55, 56]);
    await confirmSupplies({
      toiletId: 12,
      paper: "AVAILABLE",
      soap: "AVAILABLE",
      bidetWorking: true,
    });
    expect(reportQ.findOpenReportIds).toHaveBeenCalledWith(12, [
      "NO_PAPER",
      "NO_SOAP",
      "BIDET_BROKEN",
    ]);
    expect(reportQ.addResolveVote).toHaveBeenCalledTimes(2);
    expect(reportQ.recomputeSignals).toHaveBeenCalledWith([12], expect.any(Date));
  });

  it("내가 낸 제보라 표가 거절돼도 비품 확인은 성공", async () => {
    vi.mocked(reportQ.findOpenReportIds).mockResolvedValue([55]);
    vi.mocked(reportQ.addResolveVote).mockRejectedValue(forbidden());
    expect(await confirmSupplies({ toiletId: 12, paper: "AVAILABLE" })).toMatchObject({ ok: true });
    expect(reportQ.recomputeSignals).not.toHaveBeenCalled();
  });

  it("비데 없는 화장실에 비데 상태를 보내면 400", async () => {
    vi.mocked(q.findActiveToiletBasic).mockResolvedValue({ id: 12, hasBidet: false });
    expect(await confirmSupplies({ toiletId: 12, bidetWorking: true })).toMatchObject({
      error: { code: "INVALID_INPUT" },
    });
    expect(q.saveSupplyCheck).not.toHaveBeenCalled();
  });

  it("5분 안에 다시 누르면 429", async () => {
    vi.mocked(q.countSupplyChecksSince).mockResolvedValue(1);
    expect(await confirmSupplies({ toiletId: 12, paper: "EMPTY" })).toMatchObject({
      error: { code: "RATE_LIMITED", details: { retryAfterSec: 300 } },
    });
  });

  it("비로그인 401 / 없는 화장실 404", async () => {
    vi.mocked(session.requireUser).mockRejectedValueOnce(unauthorized());
    expect(await confirmSupplies({ toiletId: 12, paper: "EMPTY" })).toMatchObject({
      error: { code: "UNAUTHORIZED" },
    });
    vi.mocked(q.findActiveToiletBasic).mockResolvedValue(null);
    expect(await confirmSupplies({ toiletId: 12, paper: "EMPTY" })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });
});

describe("GET /api/toilets/{toiletId}", () => {
  const call = (id: string) =>
    getDetail(getRequest(`/api/toilets/${id}`), routeContext({ toiletId: id }));

  it("상세를 돌려준다", async () => {
    vi.mocked(q.findToiletDetail).mockResolvedValue(toToiletDetail(row(), signal, now));
    const { status, body } = await readJson(await call("12"));
    expect(status).toBe(200);
    expect(body.supplies.paper.status).toBe("EMPTY");
  });

  it.each(["0", "abc", "1.5", "-3"])("잘못된 ID %s → 400", async (id) => {
    expect((await call(id)).status).toBe(400);
  });

  it("없거나 비활성이면 404", async () => {
    vi.mocked(q.findToiletDetail).mockResolvedValue(null);
    expect((await call("12")).status).toBe(404);
  });

  it("쿼리 내부에서 던진 AppError 도 그대로", async () => {
    vi.mocked(q.findToiletDetail).mockRejectedValue(notFound());
    expect((await call("12")).status).toBe(404);
  });
});
