import { rateLimited } from "./errors";

/**
 * 레이트 리밋 규칙 (API 명세서 11장). 별도 저장소 없이 DB 의 최근 기록 수로 판단한다.
 * windowSec 동안 limit 개까지 허용.
 */
export const RATE_LIMITS = {
  supplyCheck: { limit: 1, windowSec: 5 * 60 },
  toiletRegister: { limit: 5, windowSec: 24 * 60 * 60 },
  reviewWrite: { limit: 5, windowSec: 60 },
  post: { limit: 5, windowSec: 10 * 60 },
  comment: { limit: 10, windowSec: 60 },
  sameReport: { limit: 1, windowSec: 10 * 60 },
  reportTotal: { limit: 10, windowSec: 60 * 60 },
} as const;

export type RateLimitRule = { limit: number; windowSec: number };

/** 윈도우 시작 시각 (이 시각 이후 기록을 센다) */
export function windowStart(rule: RateLimitRule, now: Date): Date {
  return new Date(now.getTime() - rule.windowSec * 1000);
}

/** 이미 limit 개 이상이면 429 를 던진다. retryAfter 는 윈도우 길이로 보수적으로 안내 (최소 1초). */
export function assertUnderLimit(recentCount: number, rule: RateLimitRule) {
  if (recentCount >= rule.limit) {
    throw rateLimited(Math.max(rule.windowSec, 1));
  }
}
