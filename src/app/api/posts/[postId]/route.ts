import type { NextRequest } from "next/server";

import { requireUser } from "@/features/auth/session";
import { assertCanSeeBoard, assertVisible } from "@/features/community/access";
import { findPostMeta, getPostDetail } from "@/features/community/queries";
import { handleRoute, parseOrThrow } from "@/lib/api";
import { idSchema } from "@/lib/validation";

/** GET /api/posts/{postId} — 게시글 + 댓글. 다른 성별 게시판 글은 404 */
export async function GET(_request: NextRequest, ctx: RouteContext<"/api/posts/[postId]">) {
  return handleRoute(async () => {
    const user = await requireUser();
    const postId = parseOrThrow(idSchema, (await ctx.params).postId);
    const meta = await findPostMeta(postId);
    assertVisible(meta);
    assertCanSeeBoard(user, meta!.gender);
    return Response.json(await getPostDetail(meta!, user.id));
  });
}
