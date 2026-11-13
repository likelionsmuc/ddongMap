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
