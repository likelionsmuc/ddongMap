import type { UserGender } from "@/db/schema";
import { genderRequired, notFound } from "@/lib/errors";

import type { CurrentUser } from "../auth/types";

/**
 * 층별·성별 커뮤니티 접근 규칙 (API 명세서 8장, 팀 합의 2026-11-12)
 * - 게시판 성별은 요청 값이 아니라 로그인한 사용자의 성별로 정한다
 * - 관리자는 검토를 위해 ?gender= 로 다른 게시판도 볼 수 있다
 */
export function resolveBoardGender(viewer: CurrentUser, requested?: UserGender): UserGender {
  if (viewer.role === "ADMIN" && requested) return requested;
  if (!viewer.gender) throw genderRequired();
  return viewer.gender;
}

/** 쓰기는 관리자도 자기 성별 게시판에만 (관리자라도 성별이 없으면 글을 쓸 수 없음) */
export function writerGender(viewer: CurrentUser): UserGender {
  if (!viewer.gender) throw genderRequired();
  return viewer.gender;
}

/**
 * 다른 성별 게시판의 글은 "없는 것"으로 응답한다.
 * 403 을 주면 그 ID 의 글이 존재한다는 사실이 드러나므로 404.
 */
export function assertCanSeeBoard(viewer: CurrentUser, boardGender: UserGender) {
  if (viewer.role === "ADMIN") return;
  if (!viewer.gender) throw genderRequired();
  if (viewer.gender !== boardGender) throw notFound("게시글을 찾을 수 없습니다.");
}

/** 삭제·블라인드된 글/댓글은 없는 것으로 */
export function assertVisible(
  target: { deletedAt: Date | null; isBlinded: boolean } | null,
  message = "게시글을 찾을 수 없습니다.",
): asserts target is { deletedAt: null; isBlinded: false } {
  if (!target || target.deletedAt || target.isBlinded) throw notFound(message);
}
