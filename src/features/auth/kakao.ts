import "server-only";

import type { AuthEnv } from "@/lib/env";

import type { KakaoProfile } from "./types";

const KAKAO_AUTH_HOST = "https://kauth.kakao.com";
const KAKAO_API_HOST = "https://kapi.kakao.com";
const NICKNAME_MAX = 30;

/**
 * 카카오 인가 페이지 주소. 동의 항목(닉네임·프로필·성별)은 카카오 디벨로퍼스 콘솔 설정을 따른다.
 * (scope 를 직접 넘기면 콘솔에 없는 항목일 때 로그인이 실패하므로 넘기지 않는다)
 */
export function buildKakaoAuthorizeUrl(
  env: Pick<AuthEnv, "KAKAO_REST_API_KEY" | "KAKAO_REDIRECT_URI">,
  state: string,
) {
  const url = new URL("/oauth/authorize", KAKAO_AUTH_HOST);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", env.KAKAO_REST_API_KEY);
  url.searchParams.set("redirect_uri", env.KAKAO_REDIRECT_URI);
  url.searchParams.set("state", state);
  return url.toString();
}

export async function exchangeKakaoCode(env: AuthEnv, code: string): Promise<string> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: env.KAKAO_REST_API_KEY,
    redirect_uri: env.KAKAO_REDIRECT_URI,
    code,
  });
  if (env.KAKAO_CLIENT_SECRET) body.set("client_secret", env.KAKAO_CLIENT_SECRET);

  const res = await fetch(`${KAKAO_AUTH_HOST}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body,
    cache: "no-store",
  });
  // 실패 원인(KOE010 시크릿 불일치, KOE006 리다이렉트 URI 등)은 응답 본문에만 있다. 본문엔 키·토큰이 없다
  if (!res.ok) throw new Error(`카카오 토큰 발급 실패 (${res.status}) ${await res.text()}`);
  const json = (await res.json()) as { access_token?: unknown };
  if (typeof json.access_token !== "string") throw new Error("카카오 토큰 응답 형식 오류");
  return json.access_token;
}

export async function fetchKakaoProfile(accessToken: string): Promise<KakaoProfile> {
  const res = await fetch(`${KAKAO_API_HOST}/v2/user/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`카카오 사용자 정보 조회 실패 (${res.status}) ${await res.text()}`);
  return parseKakaoProfile(await res.json());
}

type KakaoUserResponse = {
  id?: unknown;
  properties?: { nickname?: unknown; profile_image?: unknown };
  kakao_account?: {
    profile?: { nickname?: unknown; profile_image_url?: unknown };
    gender?: unknown;
  };
};

/** 카카오 /v2/user/me 응답 → 우리 서비스 프로필. 동의하지 않은 항목은 빠져 있을 수 있다. */
export function parseKakaoProfile(raw: unknown): KakaoProfile {
  const json = (raw ?? {}) as KakaoUserResponse;
  if (typeof json.id !== "number" && typeof json.id !== "string") {
    throw new Error("카카오 사용자 ID 가 없습니다.");
  }
  const str = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);

  const nickname =
    str(json.kakao_account?.profile?.nickname) ?? str(json.properties?.nickname) ?? "카카오 사용자";
  const profileImageUrl =
    str(json.kakao_account?.profile?.profile_image_url) ?? str(json.properties?.profile_image);
  const gender = json.kakao_account?.gender;

  return {
    providerId: String(json.id),
    nickname: nickname.slice(0, NICKNAME_MAX),
    profileImageUrl: profileImageUrl && profileImageUrl.length <= 500 ? profileImageUrl : null,
    gender: gender === "male" ? "MALE" : gender === "female" ? "FEMALE" : null,
  };
}
