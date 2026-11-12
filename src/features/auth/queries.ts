import "server-only";

import { and, eq, isNull } from "drizzle-orm";

import { getDb } from "@/db";
import { users, type UserGender } from "@/db/schema";
import { isDuplicateKeyError } from "@/lib/errors";

import { decideKakaoLogin } from "./login";
import type { CurrentUser, KakaoProfile } from "./types";

/** 탈퇴하지 않은 사용자 */
export async function findActiveUserById(id: number): Promise<CurrentUser | null> {
  const [row] = await getDb()
    .select({ id: users.id, nickname: users.nickname, role: users.role, gender: users.gender })
    .from(users)
    .where(and(eq(users.id, id), isNull(users.deletedAt)))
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

export type KakaoLoginResult = { kind: "ok"; userId: number } | { kind: "withdrawn" };

/** 카카오 프로필로 가입 또는 로그인 */
export async function loginWithKakao(profile: KakaoProfile): Promise<KakaoLoginResult> {
  const db = getDb();
  const [existing] = await db
    .select({ id: users.id, gender: users.gender, deletedAt: users.deletedAt })
    .from(users)
    .where(and(eq(users.provider, "KAKAO"), eq(users.providerId, profile.providerId)))
    .limit(1);

  const decision = decideKakaoLogin(existing ?? null, profile);
  if (decision.kind === "withdrawn") return decision;

  if (decision.kind === "existing") {
    await db
      .update(users)
      .set({
        nickname: profile.nickname,
        profileImageUrl: profile.profileImageUrl,
        ...(decision.setGender ? { gender: decision.setGender } : {}),
      })
      .where(eq(users.id, decision.userId));
    return { kind: "ok", userId: decision.userId };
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
    return { kind: "ok", userId: inserted.insertId };
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const [row] = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.provider, "KAKAO"), eq(users.providerId, profile.providerId)))
      .limit(1);
    if (row) return { kind: "ok", userId: row.id };
    throw error;
  }
}
