/**
 * 서버 로직에서 "예상된 실패"를 던질 때 쓰는 에러.
 * Route Handler 는 handleRoute(), Server Action 은 runAction() 이 받아서 { error: { code, message } } 로 바꾼다.
 */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, "INVALID_INPUT", message, details);

export const invalidState = (message: string) => new AppError(400, "INVALID_STATE", message);

export const unauthorized = (message = "로그인이 필요합니다.") =>
  new AppError(401, "UNAUTHORIZED", message);

export const forbidden = (message = "권한이 없습니다.") => new AppError(403, "FORBIDDEN", message);

export const genderRequired = () =>
  new AppError(403, "GENDER_REQUIRED", "커뮤니티를 이용하려면 먼저 성별을 설정해 주세요.");

export const notFound = (message = "대상을 찾을 수 없습니다.") =>
  new AppError(404, "NOT_FOUND", message);

export const alreadyExists = (message: string, details?: unknown) =>
  new AppError(409, "ALREADY_EXISTS", message, details);

export const contentBlocked = (message = "부적절한 표현이나 개인정보가 포함되어 있습니다.") =>
  new AppError(422, "CONTENT_BLOCKED", message);

export const rateLimited = (retryAfterSec: number) =>
  new AppError(429, "RATE_LIMITED", "잠시 후 다시 시도해 주세요.", { retryAfterSec });

/** MySQL 중복 키 에러 (동시 요청으로 유니크 인덱스에 걸린 경우) */
export function isDuplicateKeyError(error: unknown): boolean {
  const e = error as { code?: string; cause?: { code?: string } } | null;
  return e?.code === "ER_DUP_ENTRY" || e?.cause?.code === "ER_DUP_ENTRY";
}
