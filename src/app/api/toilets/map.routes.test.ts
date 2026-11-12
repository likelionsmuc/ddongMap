import { beforeEach, describe, expect, it, vi } from "vitest";

import { getRequest, readJson } from "@/test/helpers";

vi.mock("@/features/toilet/queries", () => ({
  findToiletsInBounds: vi.fn(),
  findToiletCandidates: vi.fn(),
}));
vi.mock("@/features/map/queries", () => ({ listBuildings: vi.fn() }));

const toiletQueries = await import("@/features/toilet/queries");
const mapQueries = await import("@/features/map/queries");
const { GET: getToilets } = await import("@/app/api/toilets/route");
const { GET: getNearby } = await import("@/app/api/toilets/nearby/route");
const { GET: getBuildings } = await import("@/app/api/buildings/route");

const marker = (id: number, latitude: number) => ({
  id,
  buildingId: 1,
  buildingName: "본관",
  floor: "2",
  gender: "FEMALE" as const,
  latitude,
  longitude: 126.9551,
  signal: "GREEN" as const,
  paper: "UNKNOWN" as const,
  hasBidet: true,
  rating: null,
});

beforeEach(() => {
  vi.mocked(toiletQueries.findToiletsInBounds).mockResolvedValue([]);
  vi.mocked(toiletQueries.findToiletCandidates).mockResolvedValue([]);
});

describe("GET /api/toilets", () => {
  const base = "swLat=37.60&swLng=126.95&neLat=37.61&neLng=126.96";

  it("영역 안 화장실을 돌려준다", async () => {
    vi.mocked(toiletQueries.findToiletsInBounds).mockResolvedValue([marker(1, 37.605)]);
    const { status, body } = await readJson(await getToilets(getRequest(`/api/toilets?${base}`)));
    expect(status).toBe(200);
    expect(body).toHaveLength(1);
  });

  it("필터를 쿼리에 넘긴다", async () => {
    await getToilets(getRequest(`/api/toilets?${base}&gender=ACCESSIBLE&buildingId=3`));
    expect(toiletQueries.findToiletsInBounds).toHaveBeenCalledWith(
      expect.objectContaining({ gender: "ACCESSIBLE", buildingId: 3 }),
    );
  });

  it.each([
    ["좌표 누락", "swLat=37.6&swLng=126.9&neLat=37.61"],
    ["숫자 아님", "swLat=a&swLng=126.95&neLat=37.61&neLng=126.96"],
    ["범위 밖 위도", "swLat=-91&swLng=126.95&neLat=37.61&neLng=126.96"],
    ["남서>북동", "swLat=37.62&swLng=126.95&neLat=37.61&neLng=126.96"],
    ["너무 넓은 영역", "swLat=37&swLng=126&neLat=38&neLng=127"],
    ["잘못된 성별", `${base}&gender=UNISEX`],
    ["잘못된 건물 ID", `${base}&buildingId=0`],
  ])("%s → 400", async (_, qs) => {
    const { status, body } = await readJson(await getToilets(getRequest(`/api/toilets?${qs}`)));
    expect(status).toBe(400);
    expect(body.error.code).toBe("INVALID_INPUT");
    expect(toiletQueries.findToiletsInBounds).not.toHaveBeenCalled();
  });
});

describe("GET /api/toilets/nearby", () => {
  it("거리순으로 정렬하고 distanceM 을 붙인다", async () => {
    vi.mocked(toiletQueries.findToiletCandidates).mockResolvedValue([
      marker(1, 37.61),
      marker(2, 37.6025),
    ]);
    const { status, body } = await readJson(
      await getNearby(getRequest("/api/toilets/nearby?lat=37.6024&lng=126.9551")),
    );
    expect(status).toBe(200);
    expect(body.map((t: { id: number }) => t.id)).toEqual([2, 1]);
    expect(body[0].distanceM).toBe(11);
  });

  it("2km 밖이면 빈 배열 (캠퍼스 밖)", async () => {
    vi.mocked(toiletQueries.findToiletCandidates).mockResolvedValue([marker(1, 37.7)]);
    const { body } = await readJson(
      await getNearby(getRequest("/api/toilets/nearby?lat=37.6024&lng=126.9551")),
    );
    expect(body).toEqual([]);
  });

  it("limit 기본 10, 최대 30", async () => {
    const many = Array.from({ length: 40 }, (_, i) => marker(i + 1, 37.6024 + i * 0.0001));
    vi.mocked(toiletQueries.findToiletCandidates).mockResolvedValue(many);
    const res = await getNearby(getRequest("/api/toilets/nearby?lat=37.6024&lng=126.9551"));
    expect(await res.json()).toHaveLength(10);
    const over = await getNearby(
      getRequest("/api/toilets/nearby?lat=37.6024&lng=126.9551&limit=31"),
    );
    expect(over.status).toBe(400);
  });

  it.each(["lat=37.6", "lat=91&lng=0", "lat=37&lng=abc", "lat=37&lng=127&limit=0"])(
    "잘못된 입력 %s → 400",
    async (qs) => {
      expect((await getNearby(getRequest(`/api/toilets/nearby?${qs}`))).status).toBe(400);
    },
  );
});

describe("GET /api/buildings", () => {
  it("건물 목록", async () => {
    vi.mocked(mapQueries.listBuildings).mockResolvedValue([
      { id: 1, name: "본관", latitude: 37.6, longitude: 126.9, floors: ["B1", "1"] },
    ]);
    const { status, body } = await readJson(await getBuildings());
    expect(status).toBe(200);
    expect(body[0].floors).toEqual(["B1", "1"]);
  });

  it("DB 오류는 500 (내부 메시지 숨김)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(mapQueries.listBuildings).mockRejectedValue(new Error("ECONNREFUSED 10.0.0.1"));
    const { status, body } = await readJson(await getBuildings());
    expect(status).toBe(500);
    expect(JSON.stringify(body)).not.toContain("10.0.0.1");
  });
});
