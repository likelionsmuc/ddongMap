import type { ReviewTag } from "@/db/schema";
import { badRequest } from "@/lib/errors";

/** 같이 고를 수 없는 태그 쌍 */
const CONFLICTING_TAGS: [ReviewTag, ReviewTag][] = [
  ["HAS_PAPER", "NO_PAPER"],
  ["CLEAN", "DIRTY"],
];

/** 중복 제거 + 반대 태그 동시 선택 거부 */
export function normalizeTags(tags: ReviewTag[]): ReviewTag[] {
  const unique = [...new Set(tags)];
  for (const [a, b] of CONFLICTING_TAGS) {
    if (unique.includes(a) && unique.includes(b)) {
      throw badRequest("서로 반대되는 태그는 같이 고를 수 없어요.", { tags: [a, b] });
    }
  }
  return unique;
}

/**
 * toilets.rating_sum / review_count 에 더할 값.
 * 수정이면 차이만큼만 더하고 개수는 그대로, 새 리뷰면 점수와 개수를 더한다.
 */
export function ratingChange(previousRating: number | null, nextRating: number) {
  return previousRating === null
    ? { sum: nextRating, count: 1 }
    : { sum: nextRating - previousRating, count: 0 };
}
