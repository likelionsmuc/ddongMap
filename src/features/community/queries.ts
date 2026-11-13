import "server-only";

import { and, asc, count, desc, eq, gte, inArray, isNull, lt, max, sql } from "drizzle-orm";

import { getDb } from "@/db";
import {
  buildings,
  comments,
  contentFlags,
  likes,
  postAnonNames,
  posts,
  type ContentFlagReason,
  type ContentTargetType,
  type UserGender,
} from "@/db/schema";
import { alreadyExists, isDuplicateKeyError, notFound } from "@/lib/errors";

import { assertVisible } from "./access";
import { DELETED_COMMENT_AUTHOR, nextAnonNo, POST_AUTHOR_ANON_NO, toAuthor } from "./anon";
import { BLIND_FLAG_COUNT, POPULAR_WINDOW_MS } from "./schemas";

export type Board = { buildingId: number; floor: string; gender: UserGender };

const visiblePost = and(isNull(posts.deletedAt), eq(posts.isBlinded, false));

/** 게시판별 글 수·마지막 글 시각 (보이는 글만) */
export async function listBoardStats(gender: UserGender) {
  return getDb()
    .select({
      buildingId: posts.buildingId,
      floor: posts.floor,
      postCount: count(),
      lastPostAt: max(posts.createdAt),
    })
    .from(posts)
    .where(and(eq(posts.gender, gender), visiblePost))
    .groupBy(posts.buildingId, posts.floor);
}

async function likedTargets(viewerId: number, targetType: ContentTargetType, ids: number[]) {
  if (ids.length === 0) return new Set<number>();
  const rows = await getDb()
    .select({ id: likes.targetId })
    .from(likes)
    .where(
      and(
        eq(likes.userId, viewerId),
        eq(likes.targetType, targetType),
        inArray(likes.targetId, ids),
      ),
    );
  return new Set(rows.map((r) => r.id));
}

const postListColumns = {
  id: posts.id,
  userId: posts.userId,
  content: posts.content,
  likeCount: posts.likeCount,
  commentCount: posts.commentCount,
  createdAt: posts.createdAt,
};

/** 게시판 글 목록. latest 는 limit+1 개(커서), popular 는 최근 7일 공감순 limit 개 */
export async function listPosts(
  board: Board,
  opts: { cursor?: number; limit: number; sort: "latest" | "popular" },
  viewerId: number,
  now = new Date(),
) {
  const boardFilter = and(
    eq(posts.buildingId, board.buildingId),
    eq(posts.floor, board.floor),
    eq(posts.gender, board.gender),
    visiblePost,
  );
  const db = getDb();
  const rows =
    opts.sort === "popular"
      ? await db
          .select(postListColumns)
          .from(posts)
          .where(
            and(boardFilter, gte(posts.createdAt, new Date(now.getTime() - POPULAR_WINDOW_MS))),
          )
          .orderBy(desc(posts.likeCount), desc(posts.id))
          .limit(opts.limit)
      : await db
          .select(postListColumns)
          .from(posts)
          .where(and(boardFilter, opts.cursor ? lt(posts.id, opts.cursor) : undefined))
          .orderBy(desc(posts.id))
          .limit(opts.limit + 1);

  const liked = await likedTargets(
    viewerId,
    "POST",
    rows.map((r) => r.id),
  );
  return rows.map(({ userId, ...r }) => ({
    ...r,
    author: toAuthor(POST_AUTHOR_ANON_NO, userId === viewerId),
    likedByMe: liked.has(r.id),
  }));
}

export type PostListItem = Awaited<ReturnType<typeof listPosts>>[number];

/** 접근 검사용 게시글 정보 */
export async function findPostMeta(postId: number) {
  const [row] = await getDb()
    .select({
      id: posts.id,
      buildingId: posts.buildingId,
      buildingName: buildings.name,
      floor: posts.floor,
      gender: posts.gender,
      userId: posts.userId,
      deletedAt: posts.deletedAt,
      isBlinded: posts.isBlinded,
    })
    .from(posts)
    .innerJoin(buildings, eq(buildings.id, posts.buildingId))
    .where(eq(posts.id, postId))
    .limit(1);
  // 결과가 없을 수 있다 (drizzle 의 배열 구조분해 타입은 undefined 를 포함하지 않음)
  return (row as typeof row | undefined) ?? null;
}

export type PostMeta = NonNullable<Awaited<ReturnType<typeof findPostMeta>>>;

/** 접근 검사용 댓글 정보 (+ 소속 게시글) */
export async function findCommentMeta(commentId: number) {
  const [row] = await getDb()
    .select({
      id: comments.id,
      postId: comments.postId,
      userId: comments.userId,
      deletedAt: comments.deletedAt,
      isBlinded: comments.isBlinded,
      postGender: posts.gender,
      postDeletedAt: posts.deletedAt,
      postIsBlinded: posts.isBlinded,
    })
    .from(comments)
    .innerJoin(posts, eq(posts.id, comments.postId))
    .where(eq(comments.id, commentId))
    .limit(1);
  // 결과가 없을 수 있다 (drizzle 의 배열 구조분해 타입은 undefined 를 포함하지 않음)
  return (row as typeof row | undefined) ?? null;
}

export type CommentMeta = NonNullable<Awaited<ReturnType<typeof findCommentMeta>>>;

/** 게시글 + 댓글 전체 (익명 번호 포함). 접근 검사는 호출한 쪽에서 */
export async function getPostDetail(meta: PostMeta, viewerId: number) {
  const db = getDb();
  const [post] = await db
    .select({
      content: posts.content,
      likeCount: posts.likeCount,
      createdAt: posts.createdAt,
    })
    .from(posts)
    .where(eq(posts.id, meta.id))
    .limit(1);
  if (!post) throw notFound("게시글을 찾을 수 없습니다.");

  const rows = await db
    .select({
      id: comments.id,
      userId: comments.userId,
      content: comments.content,
      likeCount: comments.likeCount,
      isBlinded: comments.isBlinded,
      deletedAt: comments.deletedAt,
      createdAt: comments.createdAt,
      anonNo: postAnonNames.anonNo,
    })
    .from(comments)
    .leftJoin(
      postAnonNames,
      and(eq(postAnonNames.postId, comments.postId), eq(postAnonNames.userId, comments.userId)),
    )
    .where(eq(comments.postId, meta.id))
    .orderBy(asc(comments.id));

  const likedPost = await likedTargets(viewerId, "POST", [meta.id]);
  const likedComments = await likedTargets(
    viewerId,
    "COMMENT",
    rows.map((r) => r.id),
  );

  return {
    id: meta.id,
    board: {
      buildingId: meta.buildingId,
      buildingName: meta.buildingName,
      floor: meta.floor,
      gender: meta.gender,
    },
    author: toAuthor(POST_AUTHOR_ANON_NO, meta.userId === viewerId),
    content: post.content,
    likeCount: post.likeCount,
    likedByMe: likedPost.has(meta.id),
    createdAt: post.createdAt,
    comments: rows.map((c) => {
      const hidden = c.deletedAt !== null || c.isBlinded;
      return {
        id: c.id,
        author: hidden ? DELETED_COMMENT_AUTHOR : toAuthor(c.anonNo ?? 0, c.userId === viewerId),
        content: hidden ? null : c.content,
        likeCount: hidden ? 0 : c.likeCount,
        likedByMe: !hidden && likedComments.has(c.id),
        isDeleted: hidden,
        createdAt: c.createdAt,
      };
    }),
  };
}

export type PostDetail = Awaited<ReturnType<typeof getPostDetail>>;

/** 글쓰기 + 글쓴이 익명 번호(1) 등록. 반환: 글 ID */
export async function insertPost(board: Board, userId: number, content: string) {
  return getDb().transaction(async (tx) => {
    const [inserted] = await tx.insert(posts).values({ ...board, userId, content });
    await tx
      .insert(postAnonNames)
      .values({ postId: inserted.insertId, userId, anonNo: POST_AUTHOR_ANON_NO });
    return inserted.insertId;
  });
}

/** 댓글 쓰기. 게시글 행을 잠가서 익명 번호가 겹치지 않게 한다. 반환: 댓글 ID */
export async function insertComment(postId: number, userId: number, content: string) {
  return getDb().transaction(async (tx) => {
    const [post] = await tx
      .select({ deletedAt: posts.deletedAt, isBlinded: posts.isBlinded })
      .from(posts)
      .where(eq(posts.id, postId))
      .limit(1)
      .for("update");
    // 검사 후 잠그기 전 사이에 글이 지워졌을 수 있으므로 다시 확인
    assertVisible(post ?? null);

    const [mine] = await tx
      .select({ anonNo: postAnonNames.anonNo })
      .from(postAnonNames)
      .where(and(eq(postAnonNames.postId, postId), eq(postAnonNames.userId, userId)))
      .limit(1);
    if (!mine) {
      const [{ maxNo }] = await tx
        .select({ maxNo: max(postAnonNames.anonNo) })
        .from(postAnonNames)
        .where(eq(postAnonNames.postId, postId));
      await tx
        .insert(postAnonNames)
        .values({ postId, userId, anonNo: nextAnonNo(null, maxNo ?? null) });
    }

    const [inserted] = await tx.insert(comments).values({ postId, userId, content });
    await tx
      .update(posts)
      .set({ commentCount: sql`${posts.commentCount} + 1` })
      .where(eq(posts.id, postId));
    return inserted.insertId;
  });
}

export async function softDeletePost(postId: number, now: Date) {
  await getDb().update(posts).set({ deletedAt: now }).where(eq(posts.id, postId));
}

export async function softDeleteComment(commentId: number, postId: number, now: Date) {
  await getDb().transaction(async (tx) => {
    const [result] = await tx
      .update(comments)
      .set({ deletedAt: now })
      .where(and(eq(comments.id, commentId), isNull(comments.deletedAt)));
    // 동시에 두 번 지워도 댓글 수는 한 번만 줄인다
    if (result.affectedRows === 1) {
      await tx
        .update(posts)
        .set({ commentCount: sql`GREATEST(${posts.commentCount} - 1, 0)` })
        .where(eq(posts.id, postId));
    }
  });
}

function counterTable(targetType: ContentTargetType) {
  return targetType === "POST" ? posts : comments;
}

/** 공감 켜기/끄기 (멱등). 반환: 현재 공감 수와 내 공감 여부 */
export async function setLike(
  userId: number,
  targetType: ContentTargetType,
  targetId: number,
  liked: boolean,
) {
  const table = counterTable(targetType);
  return getDb().transaction(async (tx) => {
    let changed = false;
    if (liked) {
      try {
        await tx.insert(likes).values({ userId, targetType, targetId });
        changed = true;
      } catch (error) {
        if (!isDuplicateKeyError(error)) throw error;
      }
    } else {
      const [result] = await tx
        .delete(likes)
        .where(
          and(
            eq(likes.userId, userId),
            eq(likes.targetType, targetType),
            eq(likes.targetId, targetId),
          ),
        );
      changed = result.affectedRows === 1;
    }
    if (changed) {
      await tx
        .update(table)
        .set({
          likeCount: liked ? sql`${table.likeCount} + 1` : sql`GREATEST(${table.likeCount} - 1, 0)`,
        })
        .where(eq(table.id, targetId));
    }
    const [row] = await tx
      .select({ likeCount: table.likeCount })
      .from(table)
      .where(eq(table.id, targetId))
      .limit(1);
    return { likeCount: row?.likeCount ?? 0, likedByMe: liked };
  });
}

/** 신고 (1인 1회). 서로 다른 3명이 신고하면 블라인드. 반환: 블라인드 여부 */
export async function addFlag(
  userId: number,
  targetType: ContentTargetType,
  targetId: number,
  reason: ContentFlagReason,
) {
  const table = counterTable(targetType);
  return getDb().transaction(async (tx) => {
    try {
      await tx.insert(contentFlags).values({ userId, targetType, targetId, reason });
    } catch (error) {
      if (isDuplicateKeyError(error)) throw alreadyExists("이미 신고했어요.");
      throw error;
    }
    const [{ n }] = await tx
      .select({ n: count() })
      .from(contentFlags)
      .where(and(eq(contentFlags.targetType, targetType), eq(contentFlags.targetId, targetId)));
    const blinded = n >= BLIND_FLAG_COUNT;
    if (blinded) {
      await tx.update(table).set({ isBlinded: true }).where(eq(table.id, targetId));
    }
    return { blinded };
  });
}

export async function countPostsSince(userId: number, since: Date) {
  const [row] = await getDb()
    .select({ n: count() })
    .from(posts)
    .where(and(eq(posts.userId, userId), gte(posts.createdAt, since)));
  return row.n;
}

export async function countCommentsSince(userId: number, since: Date) {
  const [row] = await getDb()
    .select({ n: count() })
    .from(comments)
    .where(and(eq(comments.userId, userId), gte(comments.createdAt, since)));
  return row.n;
}

// ── 관리자: 신고 누적으로 블라인드된 글·댓글 검토 ─────────────

/** 대상별 신고 사유 건수. 예: { ABUSE: 2, SPAM: 1 } */
async function flagReasonCounts(targetType: ContentTargetType, targetIds: number[]) {
  const result = new Map<number, Partial<Record<ContentFlagReason, number>>>();
  if (targetIds.length === 0) return result;
  const rows = await getDb()
    .select({ targetId: contentFlags.targetId, reason: contentFlags.reason, n: count() })
    .from(contentFlags)
    .where(and(eq(contentFlags.targetType, targetType), inArray(contentFlags.targetId, targetIds)))
    .groupBy(contentFlags.targetId, contentFlags.reason);
  for (const r of rows) result.set(r.targetId, { ...result.get(r.targetId), [r.reason]: r.n });
  return result;
}

/**
 * 블라인드 검토 대기 목록 (최신 글·댓글부터).
 * 관리자 화면이라 정지 처리를 위해 작성자 ID 를 포함한다 — 일반 사용자 응답에는 절대 넣지 않는다.
 */
export async function listBlindedForAdmin(
  targetType: ContentTargetType,
  cursor: number | undefined,
  limit: number,
) {
  const db = getDb();
  const board = { buildingId: posts.buildingId, floor: posts.floor, gender: posts.gender };
  const rows =
    targetType === "POST"
      ? await db
          .select({
            id: posts.id,
            postId: posts.id,
            ...board,
            authorId: posts.userId,
            content: posts.content,
            createdAt: posts.createdAt,
          })
          .from(posts)
          .where(
            and(
              eq(posts.isBlinded, true),
              isNull(posts.deletedAt),
              cursor ? lt(posts.id, cursor) : undefined,
            ),
          )
          .orderBy(desc(posts.id))
          .limit(limit + 1)
      : await db
          .select({
            id: comments.id,
            postId: comments.postId,
            ...board,
            authorId: comments.userId,
            content: comments.content,
            createdAt: comments.createdAt,
          })
          .from(comments)
          .innerJoin(posts, eq(posts.id, comments.postId))
          // 글이 지워졌으면 댓글도 안 보이므로 검토할 필요가 없다
          .where(
            and(
              eq(comments.isBlinded, true),
              isNull(comments.deletedAt),
              isNull(posts.deletedAt),
              cursor ? lt(comments.id, cursor) : undefined,
            ),
          )
          .orderBy(desc(comments.id))
          .limit(limit + 1);
  const flags = await flagReasonCounts(
    targetType,
    rows.map((r) => r.id),
  );
  return rows.map((r) => ({ ...r, targetType, flags: flags.get(r.id) ?? {} }));
}

/** 블라인드 해제. 신고 기록도 지워서 다음 신고 한 번에 바로 다시 블라인드되지 않게 한다 */
export async function unblindContent(targetType: ContentTargetType, targetId: number) {
  const table = counterTable(targetType);
  await getDb().transaction(async (tx) => {
    await tx.update(table).set({ isBlinded: false }).where(eq(table.id, targetId));
    await tx
      .delete(contentFlags)
      .where(and(eq(contentFlags.targetType, targetType), eq(contentFlags.targetId, targetId)));
  });
}
