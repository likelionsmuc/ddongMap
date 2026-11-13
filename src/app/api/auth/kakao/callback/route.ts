import { cookies } from "next/headers";
import { connection, NextResponse, type NextRequest } from "next/server";

import { exchangeKakaoCode, fetchKakaoProfile } from "@/features/auth/kakao";
import {
  loginErrorPath,
  OAUTH_REDIRECT_COOKIE,
  OAUTH_STATE_COOKIE,
  withWelcome,
} from "@/features/auth/oauth";
import { loginWithKakao } from "@/features/auth/queries";
import { safeRedirectPath } from "@/features/auth/redirect";
import { startSession } from "@/features/auth/session";
import { getAuthEnv } from "@/lib/env";

/**
 * GET /api/auth/kakao/callback?code=..&state=.. — 카카오가 로그인 후 돌려보내는 주소.
 * 브라우저가 직접 오는 요청이라 JSON 대신 항상 화면 경로로 302 리다이렉트한다.
 */
export async function GET(request: NextRequest) {
  await connection();
  const go = (path: string) => NextResponse.redirect(new URL(path, request.url), 302);

  const env = getAuthEnv();
  if (!env) return go(loginErrorPath("config"));

  const cookieStore = await cookies();
  const savedState = cookieStore.get(OAUTH_STATE_COOKIE)?.value;
  const redirectTo = safeRedirectPath(cookieStore.get(OAUTH_REDIRECT_COOKIE)?.value);
  cookieStore.delete(OAUTH_STATE_COOKIE);
  cookieStore.delete(OAUTH_REDIRECT_COOKIE);

  const params = request.nextUrl.searchParams;
  const code = params.get("code");
  const state = params.get("state");
  // 사용자가 동의를 취소하면 error=access_denied 로 돌아온다
  if (params.get("error") || !code || !state || !savedState || state !== savedState) {
    // state 쿠키가 없으면 대개 로그인을 시작한 주소와 리다이렉트 URI 의 호스트가 다른 경우다
    console.error("[auth] 카카오 로그인 중단", {
      error: params.get("error"),
      description: params.get("error_description"),
      hasCode: Boolean(code),
      hasSavedState: Boolean(savedState),
      stateMatches: Boolean(state) && state === savedState,
    });
    return go(loginErrorPath("kakao"));
  }

  try {
    const profile = await fetchKakaoProfile(await exchangeKakaoCode(env, code));
    const result = await loginWithKakao(profile);
    if (result.kind !== "ok") return go(loginErrorPath(result.kind));
    await startSession(result.userId);
    // 처음 가입했으면 첫 화면에서 닉네임·성별을 정하게 한다
    return go(result.isNew ? withWelcome(redirectTo) : redirectTo);
  } catch (error) {
    console.error("[auth] 카카오 로그인 실패", error);
    return go(loginErrorPath("kakao"));
  }
}
