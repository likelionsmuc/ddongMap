import type { SupplyStatus } from "@/db/schema";

/** 마지막 확인 후 이 시간이 지나면 "확인 필요(UNKNOWN)" 로 보여준다 (DB 값은 그대로) */
export const SUPPLY_STALE_MS = 6 * 60 * 60 * 1000;

export function effectiveSupplyStatus(
  status: SupplyStatus,
  checkedAt: Date | null,
  now = new Date(),
): SupplyStatus {
  if (!checkedAt) return "UNKNOWN";
  if (now.getTime() - checkedAt.getTime() > SUPPLY_STALE_MS) return "UNKNOWN";
  return status;
}

/** 평균 별점 (소수 첫째 자리). 리뷰가 없으면 null */
export function averageRating(ratingSum: number, reviewCount: number): number | null {
  if (reviewCount <= 0) return null;
  return Math.round((ratingSum / reviewCount) * 10) / 10;
}
