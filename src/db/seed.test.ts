import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { campusSeedSchema, toToiletRows } from "./seed";

const building = (overrides = {}) => ({
  name: "공학관",
  latitude: 37.5,
  longitude: 127.1,
  floors: ["B1", "1"],
  toilets: [{ key: "ENG-1F-F", floor: "1", gender: "FEMALE" }],
  ...overrides,
});

describe("campusSeedSchema", () => {
  it("예시 파일은 올바르다", () => {
    const json = JSON.parse(readFileSync("scripts/campus.example.json", "utf8"));
    expect(campusSeedSchema.safeParse(json).success).toBe(true);
  });

  it("건물에 없는 층, 중복 key·건물 이름을 잡아낸다", () => {
    const result = campusSeedSchema.safeParse({
      buildings: [
        building({ toilets: [{ key: "A", floor: "3", gender: "MALE" }] }),
        building({ toilets: [{ key: "A", floor: "1", gender: "MALE" }] }),
      ],
    });
    expect(result.success).toBe(false);
    const messages = result.error!.issues.map((i) => i.message).join("\n");
    expect(messages).toContain("floors 에 없는 층");
    expect(messages).toContain("건물 이름 중복");
    expect(messages).toContain("key 중복");
  });
});

describe("toToiletRows", () => {
  it("이름·좌표 기본값을 채우고 SEED 출처로 만든다", () => {
    const seed = campusSeedSchema.parse({
      buildings: [
        building({
          toilets: [
            { key: "ENG-B1-A", floor: "B1", gender: "ACCESSIBLE" },
            { key: "ENG-1F-M", floor: "1", gender: "MALE", name: "직접 이름", latitude: 37.6 },
          ],
        }),
      ],
    });
    const [accessible, male] = toToiletRows(seed.buildings[0], 4);
    expect(accessible).toMatchObject({
      name: "공학관 지하 1층 장애인화장실",
      latitude: 37.5,
      longitude: 127.1,
      source: "SEED",
      externalId: "ENG-B1-A",
      status: "ACTIVE",
      buildingId: 4,
      hasBidet: false,
      hasDisabledStall: true,
    });
    expect(male).toMatchObject({ name: "직접 이름", latitude: 37.6, hasDisabledStall: null });
  });
});
