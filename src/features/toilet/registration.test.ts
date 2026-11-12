import { beforeEach, describe, expect, it, vi } from "vitest";

import { forbidden, invalidState } from "@/lib/errors";
import { adminFixture, getRequest, readJson, userFixture } from "@/test/helpers";

import {
  assertNoDuplicateToilet,
  assertRequestLocation,
  assertReviewable,
  floorLabel,
  toiletName,
} from "./registration";
import { requestToiletSchema, reviewToiletRequestSchema } from "./schemas";

vi.mock("@/features/auth/session", () => ({ requireUser: vi.fn(), requireAdmin: vi.fn() }));
vi.mock("@/features/map/queries", () => ({ findBuildingById: vi.fn() }));
vi.mock("@/features/report/queries", () => ({}));
vi.mock("@/features/toilet/queries", () => ({
  applyToiletReview: vi.fn(),
  countPendingRequestsByUser: vi.fn(),
  findToiletAtLocation: vi.fn(),
  insertToiletRequest: vi.fn(),
  listToiletRequestsByUser: vi.fn(),
  listToiletsByStatus: vi.fn(),
}));

const session = await import("@/features/auth/session");
const mapQ = await import("@/features/map/queries");
const q = await import("@/features/toilet/queries");
const { requestToilet, reviewToiletRequest } = await import("./actions");
const { GET: getMyRequests } = await import("@/app/api/me/toilet-requests/route");
const { GET: getAdminToilets } = await import("@/app/api/admin/toilets/route");

const building = {
  id: 1,
  name: "본관",
  latitude: 37.6024,
  longitude: 126.9551,
  floors: ["B1", "1", "2"],
};
const validInput = {
  buildingId: 1,
  floor: "2",
  gender: "FEMALE" as const,
  latitude: 37.6025,
  longitude: 126.9552,
};

describe("registration rules", () => {
  it("층 이름", () => {
    expect(floorLabel("B1")).toBe("지하 1층");
    expect(floorLabel("12")).toBe("12층");
    expect(toiletName("본관", "B2", "ACCESSIBLE")).toBe("본관 지하 2층 장애인 화장실");
  });

  it("건물에 없는 층은 400", () => {
    expect(() => assertRequestLocation(building, { ...validInput, floor: "5" })).toThrow(
      expect.objectContaining({ status: 400 }),
    );
  });

  it("건물에서 300m 넘으면 400, 이내면 통과", () => {
    expect(() =>
      assertRequestLocation(building, { ...validInput, latitude: 37.6024 + 0.003 }),
    ).toThrow(expect.objectContaining({ status: 400 }));
    expect(() =>
      assertRequestLocation(building, { ...validInput, latitude: 37.6024 + 0.0025 }),
    ).not.toThrow();
  });

  it("중복이면 409 + 기존 ID", () => {
    expect(() => assertNoDuplicateToilet(12)).toThrow(
      expect.objectContaining({ status: 409, details: { toiletId: 12 } }),
    );
    expect(() => assertNoDuplicateToilet(null)).not.toThrow();
  });

  it("PENDING 이 아니면 검수 불가, 승인 시 노출 중 중복이면 409, 반려는 중복 무관", () => {
    expect(() => assertReviewable("ACTIVE", "APPROVE", null)).toThrow(
      expect.objectContaining({ code: "INVALID_STATE" }),
    );
    expect(() => assertReviewable("PENDING", "APPROVE", 9)).toThrow(
      expect.objectContaining({ status: 409 }),
    );
    expect(() => assertReviewable("PENDING", "REJECT", 9)).not.toThrow();
  });
});

describe("schemas", () => {
  it("칸 수는 1~30 정수, 층 형식 검사, 비데 기본 false", () => {
    expect(requestToiletSchema.safeParse({ ...validInput, stallCount: 0 }).success).toBe(false);
    expect(requestToiletSchema.safeParse({ ...validInput, stallCount: 2.5 }).success).toBe(false);
    expect(requestToiletSchema.safeParse({ ...validInput, floor: "2층" }).success).toBe(false);
    expect(requestToiletSchema.parse(validInput).hasBidet).toBe(false);
  });

  it("반려는 사유 필수 (공백 불가)", () => {
    expect(reviewToiletRequestSchema.safeParse({ toiletId: 1, decision: "REJECT" }).success).toBe(
      false,
    );
    expect(
      reviewToiletRequestSchema.safeParse({ toiletId: 1, decision: "REJECT", reason: "  " })
        .success,
    ).toBe(false);
    expect(reviewToiletRequestSchema.safeParse({ toiletId: 1, decision: "APPROVE" }).success).toBe(
      true,
    );
  });
});

describe("requestToilet", () => {
  beforeEach(() => {
    vi.mocked(session.requireUser).mockResolvedValue(userFixture());
    vi.mocked(mapQ.findBuildingById).mockResolvedValue(building);
    vi.mocked(q.findToiletAtLocation).mockResolvedValue(null);
    vi.mocked(q.countPendingRequestsByUser).mockResolvedValue(0);
    vi.mocked(q.insertToiletRequest).mockResolvedValue(40);
  });

  it("검수 대기로 등록한다", async () => {
    expect(await requestToilet({ ...validInput, locationNote: "  복도 끝 " })).toEqual({
      ok: true,
      data: { id: 40, status: "PENDING" },
    });
    expect(q.insertToiletRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "본관 2층 여자 화장실",
        locationNote: "복도 끝",
        createdBy: 7,
        stallCount: null,
      }),
    );
  });

  it("없는 건물 404", async () => {
    vi.mocked(mapQ.findBuildingById).mockResolvedValue(null);
    expect(await requestToilet(validInput)).toMatchObject({ error: { code: "NOT_FOUND" } });
  });

  it("같은 위치 화장실이 있으면 409", async () => {
    vi.mocked(q.findToiletAtLocation).mockResolvedValue(12);
    expect(await requestToilet(validInput)).toMatchObject({
      error: { code: "ALREADY_EXISTS", details: { toiletId: 12 } },
    });
    expect(q.insertToiletRequest).not.toHaveBeenCalled();
  });

  it("대기 중 요청 5개면 429", async () => {
    vi.mocked(q.countPendingRequestsByUser).mockResolvedValue(5);
    expect(await requestToilet(validInput)).toMatchObject({ error: { code: "RATE_LIMITED" } });
  });

  it("위치 설명에 개인정보가 있으면 422", async () => {
    expect(await requestToilet({ ...validInput, locationNote: "a@b.com 문의" })).toMatchObject({
      error: { code: "CONTENT_BLOCKED" },
    });
  });
});

describe("reviewToiletRequest", () => {
  beforeEach(() => {
    vi.mocked(session.requireAdmin).mockResolvedValue(adminFixture());
  });

  it("승인 → ACTIVE, 반려 → CLOSED", async () => {
    expect(await reviewToiletRequest({ toiletId: 40, decision: "APPROVE" })).toEqual({
      ok: true,
      data: { id: 40, status: "ACTIVE" },
    });
    expect(await reviewToiletRequest({ toiletId: 40, decision: "REJECT", reason: "중복" })).toEqual(
      {
        ok: true,
        data: { id: 40, status: "CLOSED" },
      },
    );
  });

  it("관리자가 아니면 403", async () => {
    vi.mocked(session.requireAdmin).mockRejectedValue(forbidden());
    expect(await reviewToiletRequest({ toiletId: 40, decision: "APPROVE" })).toMatchObject({
      error: { code: "FORBIDDEN" },
    });
    expect(q.applyToiletReview).not.toHaveBeenCalled();
  });

  it("이미 처리된 요청은 400", async () => {
    vi.mocked(q.applyToiletReview).mockRejectedValue(invalidState("x"));
    expect(await reviewToiletRequest({ toiletId: 40, decision: "APPROVE" })).toMatchObject({
      error: { code: "INVALID_STATE" },
    });
  });
});

describe("등록 요청 조회 라우트", () => {
  it("GET /api/me/toilet-requests 는 로그인 필요", async () => {
    vi.mocked(session.requireUser).mockRejectedValue(
      Object.assign(new (await import("@/lib/errors")).AppError(401, "UNAUTHORIZED", "x")),
    );
    expect((await getMyRequests()).status).toBe(401);
  });

  it("GET /api/me/toilet-requests 는 내 요청만", async () => {
    vi.mocked(session.requireUser).mockResolvedValue(userFixture());
    vi.mocked(q.listToiletRequestsByUser).mockResolvedValue([]);
    expect((await getMyRequests()).status).toBe(200);
    expect(q.listToiletRequestsByUser).toHaveBeenCalledWith(7);
  });

  it("GET /api/admin/toilets: 관리자만, status 기본 PENDING, 잘못된 status 400", async () => {
    vi.mocked(session.requireAdmin).mockRejectedValueOnce(forbidden());
    expect((await getAdminToilets(getRequest("/api/admin/toilets"))).status).toBe(403);

    vi.mocked(session.requireAdmin).mockResolvedValue(adminFixture());
    vi.mocked(q.listToiletsByStatus).mockResolvedValue([]);
    const { status } = await readJson(await getAdminToilets(getRequest("/api/admin/toilets")));
    expect(status).toBe(200);
    expect(q.listToiletsByStatus).toHaveBeenCalledWith("PENDING");
    expect((await getAdminToilets(getRequest("/api/admin/toilets?status=DONE"))).status).toBe(400);
  });
});
