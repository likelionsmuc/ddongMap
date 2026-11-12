import { connection } from "next/server";
import type { z, ZodError } from "zod";

import { AppError } from "./errors";

/**
 * API 응답 규칙
 *   성공: 데이터를 그대로 JSON 으로 반환 (Response.json(data))
 *   실패: { error: { code, message } } + 적절한 HTTP 상태코드
 */
export type ApiErrorBody = {
  error: { code: string; message: string; details?: unknown };
};

export function apiError(status: number, code: string, message: string, details?: unknown) {
  return Response.json({ error: { code, message, details } } satisfies ApiErrorBody, { status });
}

export function validationError(error: ZodError) {
  return apiError(400, "INVALID_INPUT", "요청 값이 올바르지 않습니다.", error.issues);
}

/** 검증 실패 시 400 AppError 를 던진다. handleRoute / runAction 안에서 쓴다. */
export function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    throw new AppError(400, "INVALID_INPUT", "요청 값이 올바르지 않습니다.", parsed.error.issues);
  }
  return parsed.data;
}

/** URLSearchParams → 객체. 같은 키가 여러 번 오면 마지막 값을 쓴다. */
export function searchParamsToObject(params: URLSearchParams): Record<string, string> {
  return Object.fromEntries(params);
}

/**
 * Route Handler 공통 처리.
 * - connection(): Cache Components 환경에서 빌드 때 프리렌더링되지 않고 요청 시점에 실행되도록 표시
 * - AppError 는 정해진 에러 응답으로, 그 밖의 에러는 500 으로 바꾼다
 */
export async function handleRoute(fn: () => Promise<Response>): Promise<Response> {
  await connection();
  try {
    return await fn();
  } catch (error) {
    if (error instanceof AppError) {
      return apiError(error.status, error.code, error.message, error.details);
    }
    console.error("[api] 처리 중 오류", error);
    return apiError(500, "INTERNAL_ERROR", "일시적인 오류가 발생했습니다.");
  }
}
