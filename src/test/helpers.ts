import { NextRequest } from "next/server";

import type { CurrentUser } from "@/features/auth/types";

/** next/headers 의 cookies() 대신 쓰는 메모리 쿠키 저장소 */
export function createCookieStore(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  const setCalls: { name: string; value: string; options?: unknown }[] = [];
  return {
    values,
    setCalls,
    get: (name: string) => (values.has(name) ? { name, value: values.get(name)! } : undefined),
    set: (name: string, value: string, options?: unknown) => {
      values.set(name, value);
      setCalls.push({ name, value, options });
    },
    delete: (name: string) => {
      values.delete(name);
    },
  };
}

export const userFixture = (overrides: Partial<CurrentUser> = {}): CurrentUser => ({
  id: 7,
  nickname: "테스터",
  role: "USER",
  gender: "FEMALE",
  ...overrides,
});

export const adminFixture = (overrides: Partial<CurrentUser> = {}) =>
  userFixture({ id: 1, role: "ADMIN", ...overrides });

export function getRequest(path: string) {
  return new NextRequest(new URL(path, "http://localhost:3000"));
}

/** 동적 라우트 context (params 는 Promise) */
export function routeContext<T extends Record<string, string>>(params: T) {
  return { params: Promise.resolve(params) };
}

export async function readJson(res: Response) {
  return { status: res.status, body: await res.json() };
}
