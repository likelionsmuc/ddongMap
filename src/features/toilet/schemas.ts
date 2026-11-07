import { z } from "zod";

/** 지도 화면 영역 (남서쪽 ~ 북동쪽 꼭짓점) */
export const boundsSchema = z
  .object({
    swLat: z.coerce.number().min(-90).max(90),
    swLng: z.coerce.number().min(-180).max(180),
    neLat: z.coerce.number().min(-90).max(90),
    neLng: z.coerce.number().min(-180).max(180),
  })
  .refine((b) => b.swLat <= b.neLat && b.swLng <= b.neLng, {
    message: "남서쪽 좌표가 북동쪽 좌표보다 클 수 없습니다.",
  });

export type Bounds = z.infer<typeof boundsSchema>;
