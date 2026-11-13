import { describe, expect, it } from "vitest";

import {
  buildCampus,
  campusBounds,
  toiletQueryBounds,
  floorLabel,
  getRatingColor,
  projectToBox,
  toiletLabel,
  type Building,
  type Toilet,
} from "./campus";

const building = (overrides: Partial<Building> = {}): Building => ({
  id: 1,
  name: "본관",
  latitude: 37.5,
  longitude: 127.0,
  floors: ["B1", "1", "2"],
  ...overrides,
});

const toilet = (overrides: Partial<Toilet> = {}): Toilet => ({
  id: 10,
  buildingId: 1,
  buildingName: "본관",
  floor: "1",
  gender: "FEMALE",
  latitude: 37.5,
  longitude: 127.0,
  signal: "GREEN",
  paper: "UNKNOWN",
  hasBidet: false,
  rating: null,
  ...overrides,
});

describe("buildCampus", () => {
  it("화장실을 건물별로 묶고 평균 별점·가장 나쁜 신호등·태그를 만든다", () => {
    const [b] = buildCampus(
      [building()],
      [
        toilet({ id: 1, floor: "2", gender: "MALE", rating: 4, signal: "ORANGE", hasBidet: true }),
        toilet({ id: 2, floor: "B1", gender: "ACCESSIBLE", rating: null }),
        toilet({ id: 3, floor: "2", gender: "FEMALE", rating: 3.5, paper: "EMPTY" }),
        toilet({ id: 4, buildingId: 99 }),
        toilet({ id: 5, buildingId: null }),
      ],
      null,
    );
    expect(b.toilets.map((t) => t.id)).toEqual([2, 3, 1]);
    expect(b.rating).toBe(3.8);
    expect(b.signal).toBe("ORANGE");
    expect(b.tags).toEqual(["화장실 3곳", "비데", "장애인화장실", "휴지없음", "제보많음"]);
    expect(b.distanceM).toBeNull();
  });

  it("화장실이 없는 건물도 보여준다", () => {
    const [b] = buildCampus([building()], [], null);
    expect(b).toMatchObject({ rating: null, signal: "GREEN", tags: ["화장실 정보 없음"] });
  });

  it("내 위치가 있으면 가까운 순", () => {
    const campus = buildCampus(
      [building({ id: 1, latitude: 37.51 }), building({ id: 2, latitude: 37.501 })],
      [],
      { latitude: 37.5, longitude: 127.0 },
    );
    expect(campus.map((b) => b.id)).toEqual([2, 1]);
    expect(campus[0].distanceM).toBe(111);
  });
});

describe("campusBounds / projectToBox", () => {
  it("건물이 없으면 null, 너무 넓으면 API 제한 안으로 자른다", () => {
    expect(campusBounds([])).toBeNull();
    const wide = campusBounds([
      { latitude: 37, longitude: 127 },
      { latitude: 38, longitude: 127.1 },
    ])!;
    expect(wide.neLat - wide.swLat).toBeCloseTo(0.5);
    expect(wide.neLng - wide.swLng).toBeCloseTo(0.106);
  });

  it("화장실 조회 영역: 멀리 떨어진 지역은 따로, 가까운 건물은 하나로", () => {
    expect(toiletQueryBounds([])).toEqual([]);
    const areas = toiletQueryBounds([
      { latitude: 36.833, longitude: 127.178 }, // 천안
      { latitude: 36.835, longitude: 127.18 },
      { latitude: 37.602, longitude: 126.955 }, // 서울
    ]);
    expect(areas).toHaveLength(2);
    for (const a of areas) {
      expect(a.neLat - a.swLat).toBeLessThanOrEqual(0.5);
      expect(a.neLng - a.swLng).toBeLessThanOrEqual(0.5);
    }
    expect(areas[0]).toMatchObject({ swLat: 36.83, neLat: 36.838 });
  });

  it("북쪽 건물이 위, 동쪽 건물이 오른쪽. 건물이 하나면 가운데", () => {
    const pins = projectToBox([
      { id: 1, latitude: 37.6, longitude: 127.0 },
      { id: 2, latitude: 37.5, longitude: 127.1 },
    ]);
    expect(pins.get(1)).toEqual({ top: "15%", left: "15%" });
    expect(pins.get(2)).toEqual({ top: "85%", left: "85%" });
    expect(projectToBox([{ id: 3, latitude: 37, longitude: 127 }]).get(3)).toEqual({
      top: "50%",
      left: "50%",
    });
  });
});

describe("표기", () => {
  it("층·화장실·별점 라벨", () => {
    expect(floorLabel("B2")).toBe("지하 2층");
    expect(toiletLabel({ floor: "3", gender: "ACCESSIBLE" })).toBe("3층 장애인");
    expect(getRatingColor(null).label).toContain("리뷰 없음");
    expect(getRatingColor(4).label).toContain("좋음");
    expect(getRatingColor(2.9).label).toContain("별로");
  });
});
