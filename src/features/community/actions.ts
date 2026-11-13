"use server";

import { requireAdmin, requireUser } from "@/features/auth/session";
import { runAction, type ActionResult } from "@/lib/action";
import { assertCleanContent } from "@/lib/contentFilter";
import { forbidden, invalidState, notFound } from "@/lib/errors";
import { assertUnderLimit, RATE_LIMITS, windowStart } from "@/lib/rateLimit";

import type { ContentTargetType } from "@/db/schema";

import type { CurrentUser } from "../auth/types";
import { assertCanSeeBoard, assertVisible, writerGender } from "./access";
import { findBoardBuilding } from "./board";
import {
  addFlag,
  countCommentsSince,
  countPostsSince,
  findCommentMeta,
  findPostMeta,
  getPostDetail,
  insertComment,
  insertPost,
  listPosts,
  setLike,
  softDeleteComment,
  softDeletePost,
  unblindContent,
  type PostDetail,
  type PostListItem,
} from "./queries";
import {
  createCommentSchema,
  createPostSchema,
  deleteCommentSchema,
  deletePostSchema,
  flagContentSchema,
  moderateContentSchema,
  toggleLikeSchema,
  type CreateCommentInput,
  type CreatePostInput,
  type DeleteCommentInput,
  type DeletePostInput,
  type FlagContentInput,
  type ModerateContentInput,
  type ToggleLikeInput,
} from "./schemas";

/** 보이는(삭제·블라인드 안 된) 글이고 내 성별 게시판이어야 한다 */
async function loadAccessiblePost(user: CurrentUser, postId: number) {
  const meta = await findPostMeta(postId);
  assertVisible(meta);
  assertCanSeeBoard(user, meta!.gender);
  return meta!;
}

async function loadAccessibleComment(user: CurrentUser, commentId: number) {
  const meta = await findCommentMeta(commentId);
  const message = "댓글을 찾을 수 없습니다.";
  assertVisible(meta, message);
  assertVisible(
    meta ? { deletedAt: meta!.postDeletedAt, isBlinded: meta!.postIsBlinded } : null,
    message,
  );
  assertCanSeeBoard(user, meta!.postGender);
  return meta!;
}

/** 대상(글/댓글)의 작성자 ID — 접근 검사 포함 */
async function loadTargetOwner(user: CurrentUser, targetType: ContentTargetType, targetId: number) {
  return targetType === "POST"
    ? (await loadAccessiblePost(user, targetId)).userId
    : (await loadAccessibleComment(user, targetId)).userId;
}

/** 글쓰기 (API 명세서 8-4). 게시판 성별 = 작성자 성별 */
export async function createPost(input: CreatePostInput): Promise<ActionResult<PostListItem>> {
  return runAction(createPostSchema, input, async ({ buildingId, floor, content }) => {
    const user = await requireUser();
    const gender = writerGender(user);
    await findBoardBuilding(buildingId, floor);
    assertCleanContent(content);
    const now = new Date();
    assertUnderLimit(
      await countPostsSince(user.id, windowStart(RATE_LIMITS.post, now)),
      RATE_LIMITS.post,
    );

    const board = { buildingId, floor, gender };
    const postId = await insertPost(board, user.id, content);
    // 방금 쓴 글은 최신 글 첫 번째. 동시에 다른 글이 들어와도 ID 로 찾는다
    const items = await listPosts(board, { cursor: postId + 1, limit: 1, sort: "latest" }, user.id);
    const created = items.find((p) => p.id === postId);
    if (!created) throw notFound("게시글을 찾을 수 없습니다.");
    return created;
  });
}

/** 글 삭제 — 본인 또는 관리자 */
export async function deletePost(input: DeletePostInput): Promise<ActionResult<null>> {
  return runAction(deletePostSchema, input, async ({ postId }) => {
    const user = await requireUser();
    const meta = await loadAccessiblePost(user, postId);
    if (meta.userId !== user.id && user.role !== "ADMIN")
      throw forbidden("내 글만 지울 수 있어요.");
    await softDeletePost(postId, new Date());
    return null;
  });
}

/** 댓글 쓰기 (API 명세서 8-6) */
export async function createComment(
  input: CreateCommentInput,
): Promise<ActionResult<PostDetail["comments"][number]>> {
  return runAction(createCommentSchema, input, async ({ postId, content }) => {
    const user = await requireUser();
    writerGender(user);
    const meta = await loadAccessiblePost(user, postId);
    assertCleanContent(content);
    const now = new Date();
    assertUnderLimit(
      await countCommentsSince(user.id, windowStart(RATE_LIMITS.comment, now)),
      RATE_LIMITS.comment,
    );

    const commentId = await insertComment(postId, user.id, content);
    const detail = await getPostDetail(meta, user.id);
    const created = detail.comments.find((c) => c.id === commentId);
    if (!created) throw notFound("댓글을 찾을 수 없습니다.");
    return created;
  });
}

/** 댓글 삭제 — 본인 또는 관리자 */
export async function deleteComment(input: DeleteCommentInput): Promise<ActionResult<null>> {
  return runAction(deleteCommentSchema, input, async ({ commentId }) => {
    const user = await requireUser();
    const meta = await loadAccessibleComment(user, commentId);
    if (meta.userId !== user.id && user.role !== "ADMIN") {
      throw forbidden("내 댓글만 지울 수 있어요.");
    }
    await softDeleteComment(commentId, meta.postId, new Date());
    return null;
  });
}

/** 공감 켜기/끄기 — 멱등, 자기 글 공감 불가 (API 명세서 8-7) */
export async function toggleLike(
  input: ToggleLikeInput,
): Promise<ActionResult<{ likeCount: number; likedByMe: boolean }>> {
  return runAction(toggleLikeSchema, input, async ({ targetType, targetId, liked }) => {
    const user = await requireUser();
    const ownerId = await loadTargetOwner(user, targetType, targetId);
    if (ownerId === user.id) throw forbidden("내 글에는 공감할 수 없어요.");
    return setLike(user.id, targetType, targetId, liked);
  });
}

/** 게시글/댓글 신고 — 1인 1회, 3명이면 블라인드 (API 명세서 8-8) */
export async function flagContent(
  input: FlagContentInput,
): Promise<ActionResult<{ blinded: boolean }>> {
  return runAction(flagContentSchema, input, async ({ targetType, targetId, reason }) => {
    const user = await requireUser();
    const ownerId = await loadTargetOwner(user, targetType, targetId);
    if (ownerId === user.id) throw forbidden("내 글은 신고할 수 없어요.");
    return addFlag(user.id, targetType, targetId, reason);
  });
}

/** 관리자 검토 대상: 지워지지 않았고 블라인드된 상태여야 한다 */
function assertBlinded<T extends { deletedAt: Date | null; isBlinded: boolean }>(
  target: T | null,
  message: string,
): asserts target is T {
  if (!target || target.deletedAt) throw notFound(message);
  if (!target.isBlinded) throw invalidState("블라인드된 글·댓글만 처리할 수 있습니다.");
}

/**
 * 블라인드된 글·댓글 처리 (관리자, API 명세서 8-10).
 * 블라인드된 대상은 일반 삭제(deletePost 등)에서 404 이므로 여기서 따로 처리한다.
 */
export async function moderateContent(input: ModerateContentInput): Promise<ActionResult<null>> {
  return runAction(moderateContentSchema, input, async ({ targetType, targetId, decision }) => {
    await requireAdmin();
    const now = new Date();
    if (targetType === "POST") {
      assertBlinded(await findPostMeta(targetId), "게시글을 찾을 수 없습니다.");
      if (decision === "UNBLIND") await unblindContent("POST", targetId);
      else await softDeletePost(targetId, now);
    } else {
      const meta = await findCommentMeta(targetId);
      assertBlinded(meta, "댓글을 찾을 수 없습니다.");
      if (decision === "UNBLIND") await unblindContent("COMMENT", targetId);
      else await softDeleteComment(targetId, meta.postId, now);
    }
    return null;
  });
}
