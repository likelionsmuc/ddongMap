import { z } from "zod";

import { floorSchema, latitudeSchema, longitudeSchema } from "@/lib/validation";

import { TOILET_GENDERS, type ToiletGender } from "./schema";

/**
 * 캠퍼스 건물·화장실 시드 파일 형식 (scripts/seed-campus.ts 가 읽는다).
 * 예시: scripts/campus.example.json
 */
const seedToiletSchema = z.object({
  /** 화장실을 구분하는 고유 키. 다시 실행해도 같은 key 면 새로 만들지 않고 정보를 고친다 */
  key: z.string().trim().min(1).max(50),
  floor: floorSchema,
  gender: z.enum(TOILET_GENDERS),
  /** 없으면 "건물명 층 성별" 로 만든다 */
  name: z.string().trim().min(1).max(100).optional(),
  /** 없으면 건물 좌표를 쓴다 */
  latitude: latitudeSchema.optional(),
  longitude: longitudeSchema.optional(),
  locationNote: z.string().trim().max(100).optional(),
  stallCount: z.number().int().min(1).max(30).optional(),
  hasBidet: z.boolean().default(false),
  isSingleRoom: z.boolean().optional(),
  partitionNote: z.string().trim().max(100).optional(),
  nearElevator: z.boolean().optional(),
  openHours: z.string().trim().max(100).optional(),
});

const seedBuildingSchema = z
  .object({
    name: z.string().trim().min(1).max(50),
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    /** 아래층부터. 예: ["B1", "1", "2"] */
    floors: z.array(floorSchema).min(1),
    toilets: z.array(seedToiletSchema).default([]),
  })
  .superRefine((b, ctx) => {
    if (new Set(b.floors).size !== b.floors.length) {
      ctx.addIssue({ code: "custom", path: ["floors"], message: "층이 중복되었습니다." });
    }
    b.toilets.forEach((t, i) => {
      if (!b.floors.includes(t.floor)) {
        ctx.addIssue({
          code: "custom",
          path: ["toilets", i, "floor"],
          message: `${b.name} 의 floors 에 없는 층입니다: ${t.floor}`,
        });
      }
    });
  });

export const campusSeedSchema = z
  .object({ buildings: z.array(seedBuildingSchema).min(1) })
  .superRefine((seed, ctx) => {
    const names = new Set<string>();
    const keys = new Set<string>();
    seed.buildings.forEach((b, i) => {
      if (names.has(b.name)) {
        ctx.addIssue({ code: "custom", path: ["buildings", i, "name"], message: "건물 이름 중복" });
      }
      names.add(b.name);
      b.toilets.forEach((t, j) => {
        if (keys.has(t.key)) {
          ctx.addIssue({
            code: "custom",
            path: ["buildings", i, "toilets", j, "key"],
            message: `화장실 key 중복: ${t.key}`,
          });
        }
        keys.add(t.key);
      });
    });
  });

export type CampusSeed = z.output<typeof campusSeedSchema>;

const GENDER_LABEL: Record<ToiletGender, string> = {
  MALE: "남자",
  FEMALE: "여자",
  ACCESSIBLE: "장애인",
};

const floorLabel = (floor: string) => (floor.startsWith("B") ? `지하 ${floor.slice(1)}층` : `${floor}층`);

/** 건물 하나의 화장실을 toilets 테이블 값으로 바꾼다 (source = SEED, external_id = key) */
export function toToiletRows(building: CampusSeed["buildings"][number], buildingId: number) {
  return building.toilets.map((t) => ({
    name: t.name ?? `${building.name} ${floorLabel(t.floor)} ${GENDER_LABEL[t.gender]}화장실`,
    latitude: t.latitude ?? building.latitude,
    longitude: t.longitude ?? building.longitude,
    source: "SEED" as const,
    externalId: t.key,
    status: "ACTIVE" as const,
    buildingId,
    floor: t.floor,
    gender: t.gender,
    locationNote: t.locationNote ?? null,
    stallCount: t.stallCount ?? null,
    hasBidet: t.hasBidet,
    isSingleRoom: t.isSingleRoom ?? null,
    partitionNote: t.partitionNote ?? null,
    nearElevator: t.nearElevator ?? null,
    openHours: t.openHours ?? null,
    // 장애인 화장실이면 장애인 칸은 당연히 있다. 나머지는 모르는 값이라 비워 둔다
    hasDisabledStall: t.gender === "ACCESSIBLE" ? true : null,
  }));
}
