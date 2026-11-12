import { z } from "zod";

import { REPORT_STATUSES, REPORT_TYPES } from "@/db/schema";
import { cursorPageSchema, idSchema, optionalText } from "@/lib/validation";

import { OPEN_REPORT_STATUSES } from "./rules";

export const createReportSchema = z
  .object({
    toiletId: idSchema,
    type: z.enum(REPORT_TYPES),
    content: optionalText(200),
  })
  .refine((v) => v.type !== "ETC" || v.content, {
    message: "기타 제보는 내용을 적어 주세요.",
    path: ["content"],
  });
export type CreateReportInput = z.input<typeof createReportSchema>;

export const resolveVoteSchema = z.object({ reportId: idSchema });
export type ResolveVoteInput = z.input<typeof resolveVoteSchema>;

export const updateReportStatusSchema = z.object({
  reportId: idSchema,
  status: z.enum(["CHECKING", "RESOLVED"]),
});
export type UpdateReportStatusInput = z.input<typeof updateReportStatusSchema>;

/** ?status=RECEIVED,CHECKING (쉼표 구분, 중복 제거) */
export const listReportsQuerySchema = cursorPageSchema().extend({
  status: z
    .string()
    .optional()
    .transform((v) =>
      v ? [...new Set(v.split(",").map((s) => s.trim()))] : [...OPEN_REPORT_STATUSES],
    )
    .pipe(z.array(z.enum(REPORT_STATUSES)).min(1)),
});
