import { NextResponse, type NextRequest } from "next/server";

import { getAuthEnv } from "@/lib/env";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/sessionToken";

/**
 * 로그인한 사람이 첫 화면(/)에 오면 바로 지도로 보낸다.
 * 쿠키 서명만 보는 "낙관적" 확인이라 DB 를 읽지 않는다. 탈퇴·정지 여부는 실제 API 가 다시 확인하고,
 * 그런 경우 지도 화면은 비로그인 상태로 보인다.
 */
export function proxy(request: NextRequest) {
  const env = getAuthEnv();
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (env && verifySessionToken(token, env.SESSION_SECRET)) {
    return NextResponse.redirect(new URL("/map", request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: "/",
};
