import { z } from "zod";

import { REVIEW_TAGS } from "@/db/schema";
import { cursorPageSchema, idSchema, optionalText } from "@/lib/validation";

export const upsertReviewSchema = z.object({
  toiletId: idSchema,
  rating: z.number().int().min(1).max(5),
  content: optionalText(300),
  tags: z.array(z.enum(REVIEW_TAGS)).max(5).default([]),
});
export type UpsertReviewInput = z.input<typeof upsertReviewSchema>;

export const deleteReviewSchema = z.object({ reviewId: idSchema });
export type DeleteReviewInput = z.input<typeof deleteReviewSchema>;

export const listReviewsQuerySchema = cursorPageSchema();
