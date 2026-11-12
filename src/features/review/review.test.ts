import { beforeEach, describe, expect, it, vi } from "vitest";

import { forbidden, notFound, unauthorized } from "@/lib/errors";
import { getRequest, readJson, routeContext, userFixture } from "@/test/helpers";

import { normalizeTags, ratingChange } from "./rules";
import { upsertReviewSchema } from "./schemas";

vi.mock("@/features/auth/session", () => ({ requireUser: vi.fn(), getCurrentUser: vi.fn() }));
vi.mock("@/features/toilet/queries", () => ({ findActiveToiletBasic: vi.fn() }));
vi.mock("@/features/review/queries", () => ({
  countReviewWritesSince: vi.fn(),
  deleteReview: vi.fn(),
  findMyReview: vi.fn(),
  getReviewItem: vi.fn(),
  getReviewSummary: vi.fn(),
  listReviews: vi.fn(),
  upsertReview: vi.fn(),
}));

const session = await import("@/features/auth/session");
const toiletQ = await import("@/features/toilet/queries");
const q = await import("@/features/review/queries");
const { upsertReview, deleteReview } = await import("./actions");
const { GET: getReviews } = await import("@/app/api/toilets/[toiletId]/reviews/route");

const item = (id: number) => ({
  id,
  author: { label: "익명" as const, isMine: false },
  rating: 4,
  content: null,
  tags: [],
  createdAt: new Date(),
  updatedAt: new Date(),
});
const summary = { average: 4, count: 1, tagCounts: {} };
const saved = item(90);

describe("rules", () => {
  it("중복 태그는 하나로", () => {
    expect(normalizeTags(["CLEAN", "CLEAN", "HAS_BIDET"])).toEqual(["CLEAN", "HAS_BIDET"]);
  });

  it.each([[["HAS_PAPER", "NO_PAPER"]], [["CLEAN", "LONG_LINE", "DIRTY"]]] as const)(
    "반대 태그 %j 는 400",
    (tags) => {
      expect(() => normalizeTags([...tags])).toThrow(expect.objectContaining({ status: 400 }));
    },
  );

  it("새 리뷰는 점수+개수, 수정은 차이만", () => {
    expect(ratingChange(null, 4)).toEqual({ sum: 4, count: 1 });
    expect(ratingChange(5, 2)).toEqual({ sum: -3, count: 0 });
    expect(ratingChange(3, 3)).toEqual({ sum: 0, count: 0 });
  });
});

describe("upsertReviewSchema", () => {
  it.each([0, 6, 3.5, "4"])("별점 %s 거부", (rating) => {
    expect(upsertReviewSchema.safeParse({ toiletId: 1, rating }).success).toBe(false);
  });

  it("빈 내용은 null, 300자 초과·태그 6개·없는 태그 거부", () => {
    expect(upsertReviewSchema.parse({ toiletId: 1, rating: 3, content: "  " }).content).toBeNull();
    expect(
      upsertReviewSchema.safeParse({ toiletId: 1, rating: 3, content: "a".repeat(301) }).success,
    ).toBe(false);
    expect(
      upsertReviewSchema.safeParse({
        toiletId: 1,
        rating: 3,
        tags: ["CLEAN", "HAS_BIDET", "HAS_LOCK", "HAS_PAPER", "LONG_LINE", "CLEAN"],
      }).success,
    ).toBe(false);
    expect(upsertReviewSchema.safeParse({ toiletId: 1, rating: 3, tags: ["SMELLY"] }).success).toBe(
      false,
    );
  });
});

describe("upsertReview", () => {
  beforeEach(() => {
    vi.mocked(session.requireUser).mockResolvedValue(userFixture());
    vi.mocked(toiletQ.findActiveToiletBasic).mockResolvedValue({ id: 3, hasBidet: true });
    vi.mocked(q.countReviewWritesSince).mockResolvedValue(0);
    vi.mocked(q.upsertReview).mockResolvedValue(90);
    vi.mocked(q.getReviewItem).mockResolvedValue(saved);
    vi.mocked(q.getReviewSummary).mockResolvedValue(summary);
  });

  it("저장 후 리뷰와 요약을 돌려준다", async () => {
    expect(
      await upsertReview({ toiletId: 3, rating: 4, content: " 깨끗 ", tags: ["CLEAN", "CLEAN"] }),
    ).toEqual({ ok: true, data: { review: saved, summary: { average: 4, count: 1 } } });
    expect(q.upsertReview).toHaveBeenCalledWith({
      toiletId: 3,
      userId: 7,
      rating: 4,
      content: "깨끗",
      tags: ["CLEAN"],
    });
  });

  it("반대 태그는 DB 조회 전에 400", async () => {
    expect(await upsertReview({ toiletId: 3, rating: 4, tags: ["CLEAN", "DIRTY"] })).toMatchObject({
      error: { code: "INVALID_INPUT" },
    });
    expect(q.upsertReview).not.toHaveBeenCalled();
  });

  it("비로그인 401, 없는 화장실 404", async () => {
    vi.mocked(session.requireUser).mockRejectedValueOnce(unauthorized());
    expect(await upsertReview({ toiletId: 3, rating: 4 })).toMatchObject({
      error: { code: "UNAUTHORIZED" },
    });
    vi.mocked(toiletQ.findActiveToiletBasic).mockResolvedValue(null);
    expect(await upsertReview({ toiletId: 3, rating: 4 })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("욕설 422, 1분 5회 초과 429", async () => {
    expect(await upsertReview({ toiletId: 3, rating: 1, content: "존나 더러움" })).toMatchObject({
      error: { code: "CONTENT_BLOCKED" },
    });
    vi.mocked(q.countReviewWritesSince).mockResolvedValue(5);
    expect(await upsertReview({ toiletId: 3, rating: 4 })).toMatchObject({
      error: { code: "RATE_LIMITED" },
    });
  });
});

describe("deleteReview", () => {
  beforeEach(() => {
    vi.mocked(session.requireUser).mockResolvedValue(userFixture());
    vi.mocked(q.getReviewSummary).mockResolvedValue({ average: null, count: 0, tagCounts: {} });
  });

  it("삭제 후 요약을 돌려준다 (일반 사용자는 isAdmin false)", async () => {
    vi.mocked(q.deleteReview).mockResolvedValue(3);
    expect(await deleteReview({ reviewId: 90 })).toEqual({
      ok: true,
      data: { summary: { average: null, count: 0 } },
    });
    expect(q.deleteReview).toHaveBeenCalledWith(90, { id: 7, isAdmin: false });
  });

  it("관리자는 isAdmin true 로 넘긴다", async () => {
    vi.mocked(session.requireUser).mockResolvedValue(userFixture({ role: "ADMIN" }));
    vi.mocked(q.deleteReview).mockResolvedValue(3);
    await deleteReview({ reviewId: 90 });
    expect(q.deleteReview).toHaveBeenCalledWith(90, { id: 7, isAdmin: true });
  });

  it("남의 리뷰 403, 없는 리뷰 404", async () => {
    vi.mocked(q.deleteReview).mockRejectedValueOnce(forbidden());
    expect(await deleteReview({ reviewId: 90 })).toMatchObject({ error: { code: "FORBIDDEN" } });
    vi.mocked(q.deleteReview).mockRejectedValueOnce(notFound());
    expect(await deleteReview({ reviewId: 90 })).toMatchObject({ error: { code: "NOT_FOUND" } });
  });
});

describe("GET /api/toilets/{toiletId}/reviews", () => {
  const call = (id: string, qs = "") =>
    getReviews(getRequest(`/api/toilets/${id}/reviews${qs}`), routeContext({ toiletId: id }));

  beforeEach(() => {
    vi.mocked(toiletQ.findActiveToiletBasic).mockResolvedValue({ id: 3, hasBidet: true });
    vi.mocked(q.getReviewSummary).mockResolvedValue(summary);
    vi.mocked(q.listReviews).mockResolvedValue([item(3), item(2), item(1)]);
    vi.mocked(session.getCurrentUser).mockResolvedValue(null);
  });

  it("첫 페이지: 요약 포함, 비로그인은 myReview null", async () => {
    const { status, body } = await readJson(await call("3", "?limit=2"));
    expect(status).toBe(200);
    expect(body.summary).toEqual(summary);
    expect(body.myReview).toBeNull();
    expect(body.items).toHaveLength(2);
    expect(body.nextCursor).toBe(2);
    expect(q.findMyReview).not.toHaveBeenCalled();
  });

  it("다음 페이지는 요약·내 리뷰 생략", async () => {
    vi.mocked(session.getCurrentUser).mockResolvedValue(userFixture());
    const { body } = await readJson(await call("3", "?cursor=2"));
    expect(body.summary).toBeNull();
    expect(body.myReview).toBeNull();
    expect(q.listReviews).toHaveBeenCalledWith(3, 2, 20, 7);
  });

  it("로그인했으면 내 리뷰 포함", async () => {
    vi.mocked(session.getCurrentUser).mockResolvedValue(userFixture());
    vi.mocked(q.findMyReview).mockResolvedValue({ id: 2, rating: 4, content: null, tags: [] });
    const { body } = await readJson(await call("3"));
    expect(body.myReview).toEqual({ id: 2, rating: 4, content: null, tags: [] });
  });

  it("응답에 userId 가 없다 (익명성)", async () => {
    const { body } = await readJson(await call("3"));
    expect(JSON.stringify(body)).not.toContain("userId");
  });

  it("잘못된 ID·limit 400, 없는 화장실 404", async () => {
    expect((await call("x")).status).toBe(400);
    expect((await call("3", "?limit=51")).status).toBe(400);
    vi.mocked(toiletQ.findActiveToiletBasic).mockResolvedValue(null);
    expect((await call("3")).status).toBe(404);
  });
});
