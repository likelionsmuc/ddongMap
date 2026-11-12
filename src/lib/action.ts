import type { z } from "zod";

import { AppError } from "./errors";

/** Server Action 반환 형식. 예외를 던지지 않고 결과 객체로 성공/실패를 알린다. */
export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: { code: string; message: string; details?: unknown } };

/**
 * Server Action 공통 처리: 입력 검증 → 실행 → AppError 를 결과 객체로 변환.
 * 예상하지 못한 에러는 내부 정보가 새지 않도록 메시지를 감추고 서버 로그에만 남긴다.
 */
export async function runAction<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  fn: (data: z.output<S>) => Promise<T>,
): Promise<ActionResult<T>> {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "INVALID_INPUT",
        message: "요청 값이 올바르지 않습니다.",
        details: parsed.error.issues,
      },
    };
  }

  try {
    return { ok: true, data: await fn(parsed.data) };
  } catch (error) {
    if (error instanceof AppError) {
      return {
        ok: false,
        error: { code: error.code, message: error.message, details: error.details },
      };
    }
    console.error("[action] 처리 중 오류", error);
    return {
      ok: false,
      error: { code: "INTERNAL_ERROR", message: "일시적인 오류가 발생했습니다." },
    };
  }
}
