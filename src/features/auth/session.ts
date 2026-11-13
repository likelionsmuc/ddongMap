import "server-only";

import { cookies } from "next/headers";

import { getAuthEnv } from "@/lib/env";
import { forbidden, unauthorized } from "@/lib/errors";
import {
  createSessionToken,
  SESSION_COOKIE,
  SESSION_MAX_AGE_SEC,
  verifySessionToken,
} from "@/lib/sessionToken";

import { findActiveUserById } from "./queries";
import type { CurrentUser } from "./types";

export { SESSION_COOKIE };

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
};

/** 로그인 안 했거나, 토큰이 잘못됐거나, 탈퇴했으면 null */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  const env = getAuthEnv();
  if (!env) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const userId = verifySessionToken(token, env.SESSION_SECRET);
  if (!userId) return null;
  return findActiveUserById(userId);
}

export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) throw unauthorized();
  return user;
}

export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "ADMIN") throw forbidden("관리자만 할 수 있습니다.");
  return user;
}

export async function startSession(userId: number) {
  const env = getAuthEnv();
  if (!env) throw new Error("SESSION_SECRET 이 설정되지 않았습니다.");
  (await cookies()).set(SESSION_COOKIE, createSessionToken(userId, env.SESSION_SECRET), {
    ...cookieOptions,
    maxAge: SESSION_MAX_AGE_SEC,
  });
}

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
}
