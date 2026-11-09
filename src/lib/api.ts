import type { ZodError } from "zod";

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
