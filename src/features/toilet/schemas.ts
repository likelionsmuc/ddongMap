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

export const requestToiletSchema = z.object({
  buildingId: idSchema,
  floor: floorSchema,
  gender: z.enum(TOILET_GENDERS),
  latitude: latitudeSchema,
  longitude: longitudeSchema,
  locationNote: optionalText(100),
  hasBidet: z.boolean().default(false),
  stallCount: z.number().int().min(1).max(30).optional(),
});
export type RequestToiletInput = z.input<typeof requestToiletSchema>;

export const reviewToiletRequestSchema = z.discriminatedUnion("decision", [
  z.object({ toiletId: idSchema, decision: z.literal("APPROVE") }),
  z.object({ toiletId: idSchema, decision: z.literal("REJECT"), reason: trimmedText(1, 200) }),
]);
export type ReviewToiletRequestInput = z.input<typeof reviewToiletRequestSchema>;

export const adminToiletListSchema = z.object({
  status: z.enum(TOILET_STATUSES).default("PENDING"),
});
