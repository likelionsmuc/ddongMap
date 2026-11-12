import { z } from "zod";

/** 경로·쿼리·입력으로 들어오는 DB ID */
export const idSchema = z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER);

/** 층 표기: 지하 B1~B9, 지상 1~99 */
export const floorSchema = z
  .string()
  .regex(/^(B[1-9]|[1-9][0-9]?)$/, "층 형식이 올바르지 않습니다.");

/** 앞뒤 공백을 자른 뒤 길이 검사 (공백만 있는 글 방지) */
export const trimmedText = (min: number, max: number) => z.string().trim().min(min).max(max);

/** 선택 입력 텍스트: 공백뿐이거나 빈 문자열이면 null */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((v) => (v ? v : null));

export const cursorPageSchema = (defaultLimit = 20, maxLimit = 50) =>
  z.object({
    cursor: idSchema.optional(),
    limit: z.coerce.number().int().min(1).max(maxLimit).default(defaultLimit),
  });

/** 커서 페이지 결과 만들기. limit + 1 개를 조회해서 다음 페이지가 있는지 판단한다. */
export function toCursorPage<T extends { id: number }>(rows: T[], limit: number) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
}

export const latitudeSchema = z.coerce.number().min(-90).max(90);
export const longitudeSchema = z.coerce.number().min(-180).max(180);
