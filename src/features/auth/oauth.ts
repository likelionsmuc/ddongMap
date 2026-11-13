/** 카카오 로그인 왕복 동안만 쓰는 쿠키 */
export const OAUTH_STATE_COOKIE = "ddm_oauth_state";
export const OAUTH_REDIRECT_COOKIE = "ddm_oauth_redirect";

export const oauthCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 10 * 60,
};

/** 로그인 실패 시 보낼 화면 */
export const loginErrorPath = (reason: "kakao" | "withdrawn" | "suspended" | "config") =>
  `/login?error=${reason}`;

/** 처음 가입한 사용자를 돌려보낼 때 붙이는 표시. 화면이 보고 닉네임·성별 설정 창을 띄운 뒤 지운다 */
export const WELCOME_PARAM = "welcome";

/** "/map" → "/map?welcome=1", "/toilets/3?a=b#x" → "/toilets/3?a=b&welcome=1#x" */
export function withWelcome(path: string): string {
  const url = new URL(path, "http://local");
  url.searchParams.set(WELCOME_PARAM, "1");
  return url.pathname + url.search + url.hash;
}
