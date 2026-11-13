import { describe, expect, it } from "vitest";

import { placeSearchQueries, subBuildingName, suggestBuildingNames } from "./placeNames";

// 카카오 로컬 API 실제 응답에서 가져온 이름들 (상명대 천안캠퍼스, 천안역)
const CAMPUS = "상명대학교천안캠퍼스";

describe("placeSearchQueries", () => {
  it("building_name 그대로 + 대학교 이름까지", () => {
    expect(placeSearchQueries(CAMPUS)).toEqual([CAMPUS, "상명대학교"]);
    expect(placeSearchQueries("천안역")).toEqual(["천안역"]);
    expect(placeSearchQueries(null)).toEqual([]);
  });
});

describe("subBuildingName", () => {
  const parents = placeSearchQueries(CAMPUS);

  it("큰 장소 이름을 떼고 건물 이름만", () => {
    expect(subBuildingName("상명대학교 천안캠퍼스 한누리관", parents)).toBe("한누리관");
    expect(subBuildingName("상명대학교 천안캠퍼스 대학본관", parents)).toBe("대학본관");
    expect(subBuildingName("상명대학교 종합실기관1", parents)).toBe("종합실기관1");
  });

  it("건물이 아니거나 딸린 장소가 아니면 null", () => {
    expect(subBuildingName("상명대학교 천안캠퍼스 입학처", parents)).toBeNull();
    expect(subBuildingName("상명대학교천안캠퍼스 주차장2", parents)).toBeNull();
    expect(subBuildingName("상명대학교 천안캠퍼스", parents)).toBeNull();
    expect(subBuildingName("KB국민은행ATM 상명대(천안캠퍼스)", parents)).toBeNull();
  });
});

describe("suggestBuildingNames", () => {
  it("딸린 건물이 있으면 그것만 (중복 제거, 순서 유지)", () => {
    expect(
      suggestBuildingNames(CAMPUS, [
        "상명대학교 천안캠퍼스",
        "상명대학교 천안캠퍼스 대학본관",
        "상명대학교 천안캠퍼스 학술정보관",
        "상명대학교 천안캠퍼스 대학본관",
        "CU 상명대천안점",
      ]),
    ).toEqual(["대학본관", "학술정보관"]);
  });

  it("없으면 building_name 자체, 그것도 없으면 빈 목록", () => {
    expect(suggestBuildingNames("천안역", ["서부 스토리웨이"])).toEqual(["천안역"]);
    expect(suggestBuildingNames(null, [])).toEqual([]);
  });
});
