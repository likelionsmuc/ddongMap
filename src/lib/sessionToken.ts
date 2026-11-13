import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * 세션 토큰: "<userId>.<만료 epoch 초>.<HMAC-SHA256 서명>"
 * DB 세션 테이블 없이 쿠키 하나로 로그인 상태를 유지한다. 서명으로 위조를 막고, 탈퇴 여부는 매 요청 DB 에서 다시 확인한다.
 */
/** 로그인 쿠키 이름. proxy 에서도 읽으므로 DB 를 끌어오지 않는 이 파일에 둔다 */
export const SESSION_COOKIE = "ddm_session";

export const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60;

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export function createSessionToken(userId: number, secret: string, now = new Date()): string {
  const expiresAt = Math.floor(now.getTime() / 1000) + SESSION_MAX_AGE_SEC;
  const payload = `${userId}.${expiresAt}`;
  return `${payload}.${sign(payload, secret)}`;
}

/** 올바르고 만료되지 않은 토큰이면 userId, 아니면 null */
export function verifySessionToken(
  token: string | undefined,
  secret: string,
  now = new Date(),
): number | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [userIdRaw, expiresRaw, signature] = parts;
  if (!/^\d+$/.test(userIdRaw) || !/^\d+$/.test(expiresRaw)) return null;

  const expected = Buffer.from(sign(`${userIdRaw}.${expiresRaw}`, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;

  if (Number(expiresRaw) * 1000 <= now.getTime()) return null;
  const userId = Number(userIdRaw);
  return Number.isSafeInteger(userId) && userId > 0 ? userId : null;
}
