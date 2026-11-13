import type { UserGender } from "@/db/schema";

import type { KakaoProfile } from "./types";

type ExistingUser = {
  id: number;
  gender: UserGender | null;
  deletedAt: Date | null;
  suspendedAt: Date | null;
};

export type KakaoLoginDecision =
  | { kind: "withdrawn" }
  | { kind: "suspended" }
  | { kind: "existing"; userId: number; setGender: UserGender | null }
  | { kind: "new"; gender: UserGender | null };

/**
 * 카카오 로그인 결과를 어떻게 처리할지 정한다.
 * - 탈퇴한 계정은 막는다 (재가입 정책 미정 — API 명세서 12장 7번)
 * - 관리자가 정지한 계정도 막는다. 세션을 새로 주지 않아야 정지가 실제로 효과가 있다.
 * - 성별은 비어 있을 때만 카카오 값으로 채운다. 이미 있는 성별을 덮어쓰면 커뮤니티를 옮겨 다닐 수 있으므로.
 */
export function decideKakaoLogin(
  existing: ExistingUser | null,
  profile: KakaoProfile,
): KakaoLoginDecision {
  if (!existing) return { kind: "new", gender: profile.gender };
  if (existing.deletedAt) return { kind: "withdrawn" };
  if (existing.suspendedAt) return { kind: "suspended" };
  return {
    kind: "existing",
    userId: existing.id,
    setGender: existing.gender === null ? profile.gender : null,
  };
}
