import { z } from "zod";

import { CONTENT_FLAG_REASONS, CONTENT_TARGET_TYPES, USER_GENDERS } from "@/db/schema";
import { cursorPageSchema, floorSchema, idSchema, trimmedText } from "@/lib/validation";

/** ?gender= 는 관리자만 의미가 있다 (일반 사용자는 무시) */
const adminGender = z.enum(USER_GENDERS).optional();

export const listCommunitiesQuerySchema = z.object({
  buildingId: idSchema.optional(),
  gender: adminGender,
});

export const boardParamsSchema = z.object({ buildingId: idSchema, floor: floorSchema });

export const listPostsQuerySchema = cursorPageSchema().extend({
  sort: z.enum(["latest", "popular"]).default("latest"),
  gender: adminGender,
});

export const createPostSchema = z.object({
  buildingId: idSchema,
  floor: floorSchema,
  content: trimmedText(1, 500),
});
export type CreatePostInput = z.input<typeof createPostSchema>;

export const deletePostSchema = z.object({ postId: idSchema });
export type DeletePostInput = z.input<typeof deletePostSchema>;

export const deleteCommentSchema = z.object({ commentId: idSchema });
export type DeleteCommentInput = z.input<typeof deleteCommentSchema>;

export const createCommentSchema = z.object({
  postId: idSchema,
  content: trimmedText(1, 300),
});
export type CreateCommentInput = z.input<typeof createCommentSchema>;

const target = { targetType: z.enum(CONTENT_TARGET_TYPES), targetId: idSchema };

export const toggleLikeSchema = z.object({ ...target, liked: z.boolean() });
export type ToggleLikeInput = z.input<typeof toggleLikeSchema>;

export const flagContentSchema = z.object({ ...target, reason: z.enum(CONTENT_FLAG_REASONS) });
export type FlagContentInput = z.input<typeof flagContentSchema>;

/** 서로 다른 사용자 이만큼 신고하면 자동 블라인드 */
export const BLIND_FLAG_COUNT = 3;
/** 인기순은 최근 7일 글만 */
export const POPULAR_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/** GET /api/admin/blinded?targetType=POST|COMMENT */
export const adminBlindedListSchema = cursorPageSchema().extend({
  targetType: z.enum(CONTENT_TARGET_TYPES).default("POST"),
});

/** 블라인드된 글·댓글 처리: 문제없으면 UNBLIND(신고 기록 초기화), 문제 있으면 DELETE */
export const moderateContentSchema = z.object({
  ...target,
  decision: z.enum(["UNBLIND", "DELETE"]),
});
export type ModerateContentInput = z.input<typeof moderateContentSchema>;
