import "server-only";

import { and, desc, eq, isNotNull, isNull, lt } from "drizzle-orm";

import { getDb } from "@/db";
import { users, type UserGender } from "@/db/schema";
import { isDuplicateKeyError } from "@/lib/errors";

import { decideKakaoLogin } from "./login";
import type { CurrentUser, KakaoProfile } from "./types";

/** 탈퇴하지 않았고 정지되지 않은 사용자. 매 요청마다 확인하므로 정지·탈퇴는 즉시 반영된다. */
export async function findActiveUserById(id: number): Promise<CurrentUser | null> {
  const [row] = await getDb()
    .select({ id: users.id, nickname: users.nickname, role: users.role, gender: users.gender })
    .from(users)
    .where(and(eq(users.id, id), isNull(users.deletedAt), isNull(users.suspendedAt)))
    .limit(1);
  return row ?? null;
}

/** 성별이 비어 있을 때만 설정한다. 동시에 두 번 요청돼도 한 번만 성공한다. */
export async function setUserGenderIfEmpty(userId: number, gender: UserGender): Promise<boolean> {
  const [result] = await getDb()
    .update(users)
    .set({ gender })
    .where(and(eq(users.id, userId), isNull(users.gender), isNull(users.deletedAt)));
  return result.affectedRows === 1;
}

/** 닉네임 변경. 탈퇴한 사용자는 바꿀 수 없다 */
export async function setUserNickname(userId: number, nickname: string) {
  await getDb()
    .update(users)
    .set({ nickname })
    .where(and(eq(users.id, userId), isNull(users.deletedAt)));
}

/** isNew: 이번에 처음 가입했다 → 첫 화면에서 닉네임·성별을 정하게 한다 */
export type KakaoLoginResult =
  { kind: "ok"; userId: number; isNew: boolean } | { kind: "withdrawn" } | { kind: "suspended" };

/** 카카오 프로필로 가입 또는 로그인 */
export async function loginWithKakao(profile: KakaoProfile): Promise<KakaoLoginResult> {
  const db = getDb();
  const [existing] = await db
    .select({
      id: users.id,
      gender: users.gender,
      deletedAt: users.deletedAt,
      suspendedAt: users.suspendedAt,
    })
    .from(users)
    .where(and(eq(users.provider, "KAKAO"), eq(users.providerId, profile.providerId)))
    .limit(1);

  const decision = decideKakaoLogin(existing ?? null, profile);
  if (decision.kind === "withdrawn" || decision.kind === "suspended") return decision;

  if (decision.kind === "existing") {
    // 닉네임은 사용자가 직접 바꿀 수 있으므로 다시 로그인해도 카카오 값으로 덮어쓰지 않는다
    await db
      .update(users)
      .set({
        profileImageUrl: profile.profileImageUrl,
        ...(decision.setGender ? { gender: decision.setGender } : {}),
      })
      .where(eq(users.id, decision.userId));
    return { kind: "ok", userId: decision.userId, isNew: false };
  }

  // 같은 카카오 계정으로 동시에 두 번 로그인하면 유니크 인덱스(uk_users_provider)에 걸린다 → 다시 조회
  try {
    const [inserted] = await db.insert(users).values({
      provider: "KAKAO",
      providerId: profile.providerId,
      nickname: profile.nickname,
      profileImageUrl: profile.profileImageUrl,
      gender: decision.gender,
    });
    return { kind: "ok", userId: inserted.insertId, isNew: true };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const [row] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.provider, "KAKAO"), eq(users.providerId, profile.providerId)))
      .limit(1);
    if (row) return { kind: "ok", userId: row.id, isNew: true };
    throw error;
  }
}

export const WITHDRAWN_NICKNAME = "탈퇴한 사용자";

/**
 * 탈퇴 (soft delete). 재가입 차단(API 명세서 12장 7번)에 provider_id 가 필요해서 행은 남기고,
 * 카카오에서 받은 개인정보(닉네임·프로필 사진)만 지운다. 작성한 글·리뷰는 익명이라 그대로 둔다.
 */
export async function withdrawUser(userId: number, now: Date) {
  await getDb()
    .update(users)
    .set({ deletedAt: now, nickname: WITHDRAWN_NICKNAME, profileImageUrl: null })
    .where(and(eq(users.id, userId), isNull(users.deletedAt)));
}

// ── 관리자 ──────────────────────────────────────────────

const adminUserColumns = {
  id: users.id,
  nickname: users.nickname,
  role: users.role,
  gender: users.gender,
  createdAt: users.createdAt,
  suspendedAt: users.suspendedAt,
  suspendReason: users.suspendReason,
};

/** 탈퇴하지 않은 사용자 목록 (최신 가입순). suspended=true 면 정지된 사용자만 */
export async function listUsersForAdmin(query: {
  suspended?: boolean;
  cursor?: number;
  limit: number;
}) {
  return getDb()
    .select(adminUserColumns)
    .from(users)
    .where(
      and(
        isNull(users.deletedAt),
        query.suspended === true ? isNotNull(users.suspendedAt) : undefined,
        query.suspended === false ? isNull(users.suspendedAt) : undefined,
        query.cursor ? lt(users.id, query.cursor) : undefined,
      ),
    )
    .orderBy(desc(users.id))
    .limit(query.limit + 1);
}

export type AdminUserView = Awaited<ReturnType<typeof listUsersForAdmin>>[number];

/** 정지 대상 확인용 (탈퇴한 사용자 포함) */
export async function findUserForAdmin(userId: number) {
  const [row] = await getDb()
    .select({ ...adminUserColumns, deletedAt: users.deletedAt })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  // 결과가 없을 수 있다 (drizzle 의 배열 구조분해 타입은 undefined 를 포함하지 않음)
  return (row as typeof row | undefined) ?? null;
}

/** suspension 이 null 이면 정지 해제 */
export async function setUserSuspension(
  userId: number,
  suspension: { at: Date; reason: string } | null,
) {
  await getDb()
    .update(users)
    .set({ suspendedAt: suspension?.at ?? null, suspendReason: suspension?.reason ?? null })
    .where(eq(users.id, userId));
}
