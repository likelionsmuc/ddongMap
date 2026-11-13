import { z } from "zod";

import { USER_GENDERS } from "@/db/schema";
import { cursorPageSchema, idSchema, trimmedText } from "@/lib/validation";

export const setGenderSchema = z.object({ gender: z.enum(USER_GENDERS) });
export type SetGenderInput = z.input<typeof setGenderSchema>;

export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 20;

/** 닉네임(언제든) + 성별(비어 있을 때 한 번만). 첫 로그인 화면과 내 정보에서 쓴다 */
export const updateProfileSchema = z.object({
  nickname: trimmedText(NICKNAME_MIN, NICKNAME_MAX),
  gender: z.enum(USER_GENDERS).optional(),
});
export type UpdateProfileInput = z.input<typeof updateProfileSchema>;

/** 실수로 호출되지 않도록 confirm: true 를 함께 보내야 한다 */
export const withdrawSchema = z.object({ confirm: z.literal(true) });
export type WithdrawInput = z.input<typeof withdrawSchema>;

export const suspendUserSchema = z.object({
  userId: idSchema,
  reason: trimmedText(1, 200),
});
export type SuspendUserInput = z.input<typeof suspendUserSchema>;

export const unsuspendUserSchema = z.object({ userId: idSchema });
export type UnsuspendUserInput = z.input<typeof unsuspendUserSchema>;

/** GET /api/admin/users?suspended=true */
export const adminUserListSchema = cursorPageSchema().extend({
  suspended: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
});
