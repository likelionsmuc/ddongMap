import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import { runAction } from "./action";
import { handleRoute, parseOrThrow } from "./api";
import { assertCleanContent, findBlockedContent } from "./contentFilter";
import { AppError, isDuplicateKeyError, notFound } from "./errors";
import { assertUnderLimit, RATE_LIMITS, windowStart } from "./rateLimit";
import { createSessionToken, SESSION_MAX_AGE_SEC, verifySessionToken } from "./sessionToken";
import { floorSchema, idSchema, optionalText, toCursorPage, trimmedText } from "./validation";

describe("runAction", () => {
  const schema = z.object({ n: z.number() });

  it("검증 실패면 INVALID_INPUT 을 반환하고 함수를 실행하지 않는다", async () => {
    const fn = vi.fn();
    const result = await runAction(schema, { n: "x" }, fn);
    expect(result).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
    expect(fn).not.toHaveBeenCalled();
  });

  it("성공하면 data 를 담아 반환한다", async () => {
    const result = await runAction(schema, { n: 1 }, async ({ n }) => n + 1);
    expect(result).toEqual({ ok: true, data: 2 });
  });

  it("AppError 는 code·message 를 그대로 전달한다", async () => {
    const result = await runAction(schema, { n: 1 }, async () => {
      throw notFound("없음");
    });
    expect(result).toEqual({
      ok: false,
      error: { code: "NOT_FOUND", message: "없음", details: undefined },
    });
  });

  it("예상하지 못한 에러는 내부 메시지를 숨긴다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const result = await runAction(schema, { n: 1 }, async () => {
      throw new Error("password=secret");
    });
    expect(result).toMatchObject({ ok: false, error: { code: "INTERNAL_ERROR" } });
    expect(JSON.stringify(result)).not.toContain("secret");
  });
});

describe("handleRoute / parseOrThrow", () => {
  it("AppError 를 상태코드와 error 객체로 바꾼다", async () => {
    const res = await handleRoute(async () => {
      throw new AppError(409, "ALREADY_EXISTS", "중복");
    });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: { code: "ALREADY_EXISTS", message: "중복" } });
  });

  it("알 수 없는 에러는 500", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await handleRoute(async () => {
      throw new Error("boom");
    });
    expect(res.status).toBe(500);
  });

  it("parseOrThrow 는 실패 시 400 AppError 를 던진다", () => {
    expect(() => parseOrThrow(idSchema, "abc")).toThrow(AppError);
    expect(parseOrThrow(idSchema, "12")).toBe(12);
  });
});

describe("validation", () => {
  it.each(["0", "-1", "1.5", "abc", "", "9007199254740993"])("잘못된 ID 거부: %s", (v) => {
    expect(idSchema.safeParse(v).success).toBe(false);
  });

  it.each(["B1", "B9", "1", "12", "99"])("올바른 층: %s", (v) => {
    expect(floorSchema.safeParse(v).success).toBe(true);
  });

  it.each(["B0", "0", "100", "b1", "1F", "", "B10", "01"])("잘못된 층: %s", (v) => {
    expect(floorSchema.safeParse(v).success).toBe(false);
  });

  it("trimmedText 는 공백만 있는 글을 거부한다", () => {
    expect(trimmedText(1, 10).safeParse("   ").success).toBe(false);
    expect(trimmedText(1, 10).parse("  hi  ")).toBe("hi");
    expect(trimmedText(1, 3).safeParse("abcd").success).toBe(false);
  });

  it("optionalText 는 빈 값을 null 로 바꾼다", () => {
    const s = optionalText(5);
    expect(s.parse(undefined)).toBeNull();
    expect(s.parse("   ")).toBeNull();
    expect(s.parse(" a ")).toBe("a");
    expect(s.safeParse("123456").success).toBe(false);
  });

  it("toCursorPage 는 limit+1 개를 받아 다음 커서를 정한다", () => {
    const rows = [{ id: 5 }, { id: 4 }, { id: 3 }];
    expect(toCursorPage(rows, 2)).toEqual({ items: [{ id: 5 }, { id: 4 }], nextCursor: 4 });
    expect(toCursorPage(rows, 3)).toEqual({ items: rows, nextCursor: null });
    expect(toCursorPage([], 3)).toEqual({ items: [], nextCursor: null });
  });
});

describe("contentFilter", () => {
  it.each([
    ["시발", "BANNED_WORD"],
    ["시 발 진짜", "BANNED_WORD"],
    ["시.발", "BANNED_WORD"],
    ["ㅅㅂ 휴지 없음", "BANNED_WORD"],
    ["FUCK", "BANNED_WORD"],
    ["연락주세요 010-1234-5678", "PHONE"],
    ["01012345678", "PHONE"],
    ["010 1234 5678", "PHONE"],
    ["제 학번 202312345", "STUDENT_ID"],
    ["mail me a@b.com", "EMAIL"],
  ])("차단: %s", (text, reason) => {
    expect(findBlockedContent(text)).toBe(reason);
  });

  it.each([
    "휴지 다 떨어졌어요",
    "불이 꺼져 있어요",
    "여기가 시발점이에요",
    "새끼손가락 다쳤어요",
    "3층 2번째 칸",
    "1234567 칸",
    "",
  ])("통과: %s", (text) => {
    expect(findBlockedContent(text)).toBeNull();
  });

  it("assertCleanContent 는 422 를 던지고 null 은 통과시킨다", () => {
    expect(() => assertCleanContent("병신")).toThrow(
      expect.objectContaining({ status: 422, code: "CONTENT_BLOCKED" }),
    );
    expect(() => assertCleanContent(null)).not.toThrow();
  });
});

describe("rateLimit", () => {
  it("limit 미만이면 통과, 이상이면 429", () => {
    expect(() => assertUnderLimit(4, RATE_LIMITS.post)).not.toThrow();
    expect(() => assertUnderLimit(5, RATE_LIMITS.post)).toThrow(
      expect.objectContaining({ status: 429, details: { retryAfterSec: 600 } }),
    );
  });

  it("windowStart 는 now 에서 윈도우만큼 뺀다", () => {
    const now = new Date("2026-11-12T10:00:00Z");
    expect(windowStart(RATE_LIMITS.comment, now).toISOString()).toBe("2026-11-12T09:59:00.000Z");
  });
});

describe("sessionToken", () => {
  const secret = "x".repeat(32);
  const now = new Date("2026-11-12T00:00:00Z");

  it("만든 토큰을 검증하면 userId 가 나온다", () => {
    expect(verifySessionToken(createSessionToken(7, secret, now), secret, now)).toBe(7);
  });

  it("만료되면 null", () => {
    const token = createSessionToken(7, secret, now);
    const later = new Date(now.getTime() + SESSION_MAX_AGE_SEC * 1000);
    expect(verifySessionToken(token, secret, later)).toBeNull();
  });

  it("다른 키로 서명했거나 userId 를 바꾸면 null", () => {
    const token = createSessionToken(7, secret, now);
    expect(verifySessionToken(token, "y".repeat(32), now)).toBeNull();
    const [, exp, sig] = token.split(".");
    expect(verifySessionToken(`8.${exp}.${sig}`, secret, now)).toBeNull();
  });

  it.each([undefined, "", "abc", "1.2", "a.b.c", "1.2.3.4", "-1.999999999999.x"])(
    "형식이 이상하면 null: %s",
    (token) => {
      expect(verifySessionToken(token, secret, now)).toBeNull();
    },
  );
});

describe("isDuplicateKeyError", () => {
  it("mysql2 에러와 drizzle 로 감싼 에러를 모두 알아본다", () => {
    expect(isDuplicateKeyError({ code: "ER_DUP_ENTRY" })).toBe(true);
    expect(isDuplicateKeyError({ cause: { code: "ER_DUP_ENTRY" } })).toBe(true);
    expect(isDuplicateKeyError(new Error("x"))).toBe(false);
    expect(isDuplicateKeyError(null)).toBe(false);
  });
});
