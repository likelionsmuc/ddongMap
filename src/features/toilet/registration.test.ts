import { beforeEach, describe, expect, it, vi } from "vitest";

import { CAMPUS_CENTER } from "@/features/map/campusArea";
import { forbidden, invalidState } from "@/lib/errors";
import { adminFixture, getRequest, readJson, userFixture } from "@/test/helpers";

import {
  assertNearBuilding,
  assertNoBuildingTooClose,
  assertNoDuplicateToilet,
  assertReviewable,
  floorLabel,
  toiletName,
  withFloor,
} from "./registration";
import { requestToiletSchema, reviewToiletRequestSchema } from "./schemas";

vi.mock("@/features/auth/session", () => ({ requireUser: vi.fn(), requireAdmin: vi.fn() }));
vi.mock("@/features/map/queries", () => ({
  findBuildingById: vi.fn(),
  findBuildingByName: vi.fn(),
  listBuildings: vi.fn(),
}));
vi.mock("@/features/map/kakaoLocal", () => ({ lookupPlace: vi.fn() }));
vi.mock("@/features/report/queries", () => ({}));
vi.mock("@/features/toilet/queries", () => ({
  applyToiletReview: vi.fn(),
  countToiletsCreatedSince: vi.fn(),
  findToiletAtLocation: vi.fn(),
  insertUserToilet: vi.fn(),
  listToiletRequestsByUser: vi.fn(),
  listToiletsByStatus: vi.fn(),
}));

const session = await import("@/features/auth/session");
const mapQ = await import("@/features/map/queries");
const kakaoLocal = await import("@/features/map/kakaoLocal");
const q = await import("@/features/toilet/queries");
const { requestToilet, reviewToiletRequest } = await import("./actions");
const { GET: getMyRequests } = await import("@/app/api/me/toilet-requests/route");
const { GET: getAdminToilets } = await import("@/app/api/admin/toilets/route");
const { GET: getPlaces } = await import("@/app/api/places/route");

// 상명대 천안캠퍼스 안쪽 좌표
const { latitude: LAT, longitude: LNG } = CAMPUS_CENTER;
const SEOUL = { latitude: 37.6024, longitude: 126.9551 };
const building = {
  id: 1,
  name: "한누리관",
  latitude: LAT,
  longitude: LNG,
  floors: ["B1", "1", "2"],
};
const validInput = {
  buildingId: 1,
  floor: "2",
  gender: "FEMALE" as const,
  latitude: LAT + 0.0001,
  longitude: LNG + 0.0001,
};
const newBuildingInput = {
  newBuildingName: "청록관",
  floor: "3",
  gender: "MALE" as const,
  latitude: LAT + 0.002,
  longitude: LNG,
};
const place = { roadAddress: "충남 천안시 동남구 상명대길 31", lotAddress: null, suggestions: [] };

describe("registration rules", () => {
  it("층 이름", () => {
    expect(floorLabel("B1")).toBe("지하 1층");
    expect(floorLabel("12")).toBe("12층");
    expect(toiletName("본관", "B2", "ACCESSIBLE")).toBe("본관 지하 2층 장애인 화장실");
  });

  it("건물에서 300m 넘으면 400, 이내면 통과", () => {
    expect(() => assertNearBuilding(building, { latitude: LAT + 0.003, longitude: LNG })).toThrow(
      expect.objectContaining({ status: 400 }),
    );
    expect(() =>
      assertNearBuilding(building, { latitude: LAT + 0.0025, longitude: LNG }),
    ).not.toThrow();
  });

  it("새 건물 바로 옆(30m 안)에 건물이 있으면 409 + 그 건물 ID", () => {
    expect(() =>
      assertNoBuildingTooClose([building], { latitude: LAT + 0.0001, longitude: LNG }),
    ).toThrow(expect.objectContaining({ status: 409, details: { buildingId: 1 } }));
    expect(() =>
      assertNoBuildingTooClose([building], { latitude: LAT + 0.001, longitude: LNG }),
    ).not.toThrow();
  });

  it("층 목록은 아래층부터, 이미 있으면 null", () => {
    expect(withFloor(["1", "3"], "B1")).toEqual(["B1", "1", "3"]);
    expect(withFloor(["1", "3"], "2")).toEqual(["1", "2", "3"]);
    expect(withFloor(["1"], "1")).toBeNull();
  });

  it("새 건물 이름이 다른 곳의 동명 건물과 같으면 409 (이름을 바꾸게 한다)", () => {
    expect(() => assertNearBuilding(building, SEOUL, true)).toThrow(
      expect.objectContaining({ status: 409, details: { buildingId: 1 } }),
    );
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

  it("건물 ID 와 새 건물 이름은 둘 중 하나만", () => {
    expect(requestToiletSchema.safeParse(newBuildingInput).success).toBe(true);
    expect(requestToiletSchema.safeParse({ ...newBuildingInput, buildingId: 1 }).success).toBe(
      false,
    );
    expect(requestToiletSchema.safeParse({ ...validInput, buildingId: undefined }).success).toBe(
      false,
    );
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
    vi.mocked(mapQ.findBuildingByName).mockResolvedValue(null);
    vi.mocked(mapQ.listBuildings).mockResolvedValue([building]);
    vi.mocked(kakaoLocal.lookupPlace).mockResolvedValue(place);
    vi.mocked(q.findToiletAtLocation).mockResolvedValue(null);
    vi.mocked(q.countToiletsCreatedSince).mockResolvedValue(0);
    vi.mocked(q.insertUserToilet).mockResolvedValue({ id: 40, buildingId: 1 });
  });

  it("기존 건물에 찍은 좌표 + 서버가 조회한 주소로 바로 등록한다", async () => {
    expect(await requestToilet({ ...validInput, locationNote: "  복도 끝 " })).toEqual({
      ok: true,
      data: { id: 40, buildingId: 1, status: "ACTIVE" },
    });
    expect(q.insertUserToilet).toHaveBeenCalledWith(
      // 2층은 이미 있으니 층 목록은 그대로
      { kind: "existing", id: 1, floors: null },
      expect.objectContaining({
        name: "한누리관 2층 여자 화장실",
        latitude: validInput.latitude,
        longitude: validInput.longitude,
        roadAddress: place.roadAddress,
        locationNote: "복도 끝",
        createdBy: 7,
        stallCount: null,
      }),
    );
  });

  it("기존 건물에 없던 층이면 층 목록에 넣는다", async () => {
    await requestToilet({ ...validInput, floor: "5" });
    expect(q.insertUserToilet).toHaveBeenCalledWith(
      { kind: "existing", id: 1, floors: ["B1", "1", "2", "5"] },
      expect.anything(),
    );
  });

  it("목록에 없는 건물이면 핀 위치에 건물을 새로 만든다", async () => {
    vi.mocked(q.insertUserToilet).mockResolvedValue({ id: 41, buildingId: 9 });
    expect(await requestToilet(newBuildingInput)).toEqual({
      ok: true,
      data: { id: 41, buildingId: 9, status: "ACTIVE" },
    });
    expect(q.insertUserToilet).toHaveBeenCalledWith(
      {
        kind: "new",
        name: "청록관",
        latitude: newBuildingInput.latitude,
        longitude: newBuildingInput.longitude,
        floors: ["3"],
      },
      expect.objectContaining({ name: "청록관 3층 남자 화장실" }),
    );
  });

  it("새 건물 이름이 이미 있으면 그 건물에 붙인다", async () => {
    vi.mocked(mapQ.findBuildingByName).mockResolvedValue(building);
    await requestToilet({ ...newBuildingInput, newBuildingName: "한누리관" });
    expect(q.insertUserToilet).toHaveBeenCalledWith(
      { kind: "existing", id: 1, floors: ["B1", "1", "2", "3"] },
      expect.objectContaining({ name: "한누리관 3층 남자 화장실" }),
    );
  });

  it("새 건물인데 바로 옆에 건물이 있으면 409", async () => {
    expect(
      await requestToilet({ ...newBuildingInput, latitude: LAT, longitude: LNG }),
    ).toMatchObject({ error: { code: "ALREADY_EXISTS", details: { buildingId: 1 } } });
    expect(q.insertUserToilet).not.toHaveBeenCalled();
  });

  it("캠퍼스 밖에도 새 건물로 등록할 수 있다", async () => {
    expect(await requestToilet({ ...newBuildingInput, ...SEOUL })).toMatchObject({ ok: true });
    expect(q.insertUserToilet).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "new", ...SEOUL }),
      expect.anything(),
    );
  });

  it("다른 곳에 같은 이름 건물이 있으면 409", async () => {
    vi.mocked(mapQ.findBuildingByName).mockResolvedValue(building);
    expect(
      await requestToilet({ ...newBuildingInput, ...SEOUL, newBuildingName: "한누리관" }),
    ).toMatchObject({ error: { code: "ALREADY_EXISTS", details: { buildingId: 1 } } });
  });

  it("주소를 고쳐 보냈으면 그 값을 저장하고, 안 고쳤으면 조회한 주소", async () => {
    await requestToilet({ ...validInput, address: " 상명대길 31 한누리관 " });
    expect(q.insertUserToilet).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ roadAddress: "상명대길 31 한누리관" }),
    );
    await requestToilet({ ...validInput, address: "  " });
    expect(q.insertUserToilet).toHaveBeenLastCalledWith(
      expect.anything(),
      expect.objectContaining({ roadAddress: place.roadAddress }),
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
    expect(q.insertUserToilet).not.toHaveBeenCalled();
  });

  it("하루 5개 등록했으면 429", async () => {
    vi.mocked(q.countToiletsCreatedSince).mockResolvedValue(5);
    expect(await requestToilet(validInput)).toMatchObject({ error: { code: "RATE_LIMITED" } });
  });

  it("위치 설명에 개인정보가 있으면 422", async () => {
    expect(await requestToilet({ ...validInput, locationNote: "a@b.com 문의" })).toMatchObject({
      error: { code: "CONTENT_BLOCKED" },
    });
  });
});

describe("GET /api/places", () => {
  beforeEach(() => {
    vi.mocked(session.requireUser).mockResolvedValue(userFixture());
    vi.mocked(kakaoLocal.lookupPlace).mockResolvedValue({ ...place, suggestions: ["한누리관"] });
  });

  it("좌표의 주소와 건물 이름 추천 (캠퍼스 밖도 된다)", async () => {
    const { status, body } = await readJson(
      await getPlaces(getRequest(`/api/places?lat=${LAT}&lng=${LNG}`)),
    );
    expect(status).toBe(200);
    expect(body).toMatchObject({ suggestions: ["한누리관"] });
    expect((await getPlaces(getRequest("/api/places?lat=37.6&lng=126.95"))).status).toBe(200);
  });

  it("잘못된 좌표는 400 (카카오 API 를 부르지 않는다)", async () => {
    expect((await getPlaces(getRequest("/api/places?lat=abc&lng=1"))).status).toBe(400);
    expect((await getPlaces(getRequest("/api/places?lat=91&lng=1"))).status).toBe(400);
    expect(kakaoLocal.lookupPlace).not.toHaveBeenCalled();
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
