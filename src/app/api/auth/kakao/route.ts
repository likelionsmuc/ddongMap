import { randomBytes } from "node:crypto";

import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { buildKakaoAuthorizeUrl } from "@/features/auth/kakao";
import {
  OAUTH_REDIRECT_COOKIE,
  OAUTH_STATE_COOKIE,
  oauthCookieOptions,
} from "@/features/auth/oauth";
import { safeRedirectPath } from "@/features/auth/redirect";
import { apiError, handleRoute } from "@/lib/api";
import { getAuthEnv } from "@/lib/env";

/** GET /api/auth/kakao?redirect=/toilets/12 — 카카오 로그인 시작 */
export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    const env = getAuthEnv();
    if (!env) return apiError(503, "AUTH_UNAVAILABLE", "로그인 설정이 아직 준비되지 않았습니다.");

    // state: 로그인 요청을 우리가 시작했는지 콜백에서 확인하기 위한 값 (CSRF 방지)
    const state = randomBytes(16).toString("base64url");
    const cookieStore = await cookies();
    cookieStore.set(OAUTH_STATE_COOKIE, state, oauthCookieOptions);
    cookieStore.set(
      OAUTH_REDIRECT_COOKIE,
      safeRedirectPath(request.nextUrl.searchParams.get("redirect")),
      oauthCookieOptions,
    );

    return NextResponse.redirect(buildKakaoAuthorizeUrl(env, state), 302);
  });
}
