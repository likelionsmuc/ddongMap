import { z } from "zod";

import { TOILET_GENDERS, TOILET_STATUSES } from "@/db/schema";
import {
  floorSchema,
  idSchema,
  latitudeSchema,
  longitudeSchema,
  optionalText,
  trimmedText,
} from "@/lib/validation";

/** 캠퍼스 앱이라 넓은 영역 조회는 필요 없고 DB 부하만 커진다 */
export const MAX_BOUNDS_SPAN_DEG = 0.5;

/** 지도 화면 영역 (남서쪽 ~ 북동쪽 꼭짓점) + 필터 */
export const boundsSchema = z
  .object({
    swLat: latitudeSchema,
    swLng: longitudeSchema,
    neLat: latitudeSchema,
    neLng: longitudeSchema,
    gender: z.enum(TOILET_GENDERS).optional(),
    buildingId: idSchema.optional(),
  })
  .refine((b) => b.swLat <= b.neLat && b.swLng <= b.neLng, {
    message: "남서쪽 좌표가 북동쪽 좌표보다 클 수 없습니다.",
  })
  .refine(
    (b) => b.neLat - b.swLat <= MAX_BOUNDS_SPAN_DEG && b.neLng - b.swLng <= MAX_BOUNDS_SPAN_DEG,
    { message: "지도 영역이 너무 넓습니다. 지도를 확대해 주세요." },
  );

export type Bounds = z.output<typeof boundsSchema>;

export const NEARBY_RADIUS_M = 2000;

export const nearbySchema = z.object({
  lat: latitudeSchema,
  lng: longitudeSchema,
  gender: z.enum(TOILET_GENDERS).optional(),
  limit: z.coerce.number().int().min(1).max(30).default(10),
});

export type NearbyQuery = z.output<typeof nearbySchema>;

export const confirmSuppliesSchema = z
  .object({
    toiletId: idSchema,
    paper: z.enum(["AVAILABLE", "EMPTY"]).optional(),
    soap: z.enum(["AVAILABLE", "EMPTY"]).optional(),
    bidetWorking: z.boolean().optional(),
  })
  .refine((v) => v.paper || v.soap || v.bidetWorking !== undefined, {
    message: "확인한 항목을 하나 이상 골라 주세요.",
  });
export type ConfirmSuppliesInput = z.input<typeof confirmSuppliesSchema>;

/**
 * 지도에서 찍은 위치(latitude/longitude)로 등록한다.
 * 이미 있는 건물이면 buildingId, 목록에 없는 건물이면 newBuildingName — 둘 중 하나만.
 */
export const requestToiletSchema = z
  .object({
    buildingId: idSchema.optional(),
    newBuildingName: trimmedText(2, 50).optional(),
    floor: floorSchema,
    gender: z.enum(TOILET_GENDERS),
    latitude: latitudeSchema,
    longitude: longitudeSchema,
    /** 자동으로 채운 주소를 사용자가 고친 값. 없으면 서버가 좌표로 조회한 주소를 쓴다 */
    address: optionalText(255),
    locationNote: optionalText(100),
    hasBidet: z.boolean().default(false),
    stallCount: z.number().int().min(1).max(30).optional(),
  })
  .refine((v) => (v.buildingId === undefined) !== (v.newBuildingName === undefined), {
    message: "건물을 고르거나 새 건물 이름을 적어 주세요.",
    path: ["buildingId"],
  });
export type RequestToiletInput = z.input<typeof requestToiletSchema>;

/** 등록 화면에서 핀을 옮길 때 주소·건물 이름 추천 조회 */
export const placeLookupSchema = z.object({ lat: latitudeSchema, lng: longitudeSchema });

export const reviewToiletRequestSchema = z.discriminatedUnion("decision", [
  z.object({ toiletId: idSchema, decision: z.literal("APPROVE") }),
  z.object({ toiletId: idSchema, decision: z.literal("REJECT"), reason: trimmedText(1, 200) }),
]);
export type ReviewToiletRequestInput = z.input<typeof reviewToiletRequestSchema>;

export const adminToiletListSchema = z.object({
  status: z.enum(TOILET_STATUSES).default("PENDING"),
});
