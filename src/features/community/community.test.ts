import { beforeEach, describe, expect, it, vi } from "vitest";

import { alreadyExists, notFound, unauthorized } from "@/lib/errors";
import { adminFixture, getRequest, readJson, routeContext, userFixture } from "@/test/helpers";

import { assertCanSeeBoard, assertVisible, resolveBoardGender, writerGender } from "./access";
import { anonLabel, nextAnonNo, toAuthor } from "./anon";
import { createPostSchema, listPostsQuerySchema } from "./schemas";

vi.mock("@/features/auth/session", () => ({ requireUser: vi.fn() }));
vi.mock("@/features/map/queries", () => ({ findBuildingById: vi.fn(), listBuildings: vi.fn() }));
vi.mock("@/features/community/queries", () => ({
  addFlag: vi.fn(),
  countCommentsSince: vi.fn(),
  countPostsSince: vi.fn(),
  findCommentMeta: vi.fn(),
  findPostMeta: vi.fn(),
  getPostDetail: vi.fn(),
  insertComment: vi.fn(),
  insertPost: vi.fn(),
  listBoardStats: vi.fn(),
  listPosts: vi.fn(),
  setLike: vi.fn(),
  softDeleteComment: vi.fn(),
  softDeletePost: vi.fn(),
}));

const session = await import("@/features/auth/session");
const mapQ = await import("@/features/map/queries");
const q = await import("@/features/community/queries");
const actions = await import("./actions");
const { GET: getCommunities } = await import("@/app/api/communities/route");
const { GET: getBoardPosts } =
  await import("@/app/api/communities/[buildingId]/[floor]/posts/route");
const { GET: getPost } = await import("@/app/api/posts/[postId]/route");

const female = userFixture({ id: 7, gender: "FEMALE" });
const male = userFixture({ id: 8, gender: "MALE" });
const noGender = userFixture({ id: 9, gender: null });
const building = {
  id: 1,
  name: "본관",
  latitude: 37.6,
  longitude: 126.9,
  floors: ["B1", "1", "2"],
};

const postMeta = (overrides = {}) => ({
  id: 301,
  buildingId: 1,
  buildingName: "본관",
  floor: "2",
  gender: "FEMALE" as const,
  userId: 7,
  deletedAt: null,
  isBlinded: false,
  ...overrides,
});
const commentMeta = (overrides = {}) => ({
  id: 9001,
  postId: 301,
  userId: 7,
  deletedAt: null,
  isBlinded: false,
  postGender: "FEMALE" as const,
  postDeletedAt: null,
  postIsBlinded: false,
  ...overrides,
});
const listItem = (id: number) => ({
  id,
  content: "휴지 없어요",
  likeCount: 0,
  commentCount: 0,
  createdAt: new Date(),
  author: toAuthor(1, true),
  likedByMe: false,
});

describe("익명 번호", () => {
  it("두 자리로 표시", () => {
    expect(anonLabel(1)).toBe("익명 01");
    expect(anonLabel(12)).toBe("익명 12");
    expect(anonLabel(105)).toBe("익명 105");
  });

  it("내 번호가 있으면 재사용, 없으면 최대+1, 첫 댓글은 2", () => {
    expect(nextAnonNo(3, 9)).toBe(3);
    expect(nextAnonNo(null, 1)).toBe(2);
    expect(nextAnonNo(null, 4)).toBe(5);
    expect(nextAnonNo(null, null)).toBe(1);
  });

  it("글쓴이는 1번", () => {
    expect(toAuthor(1, false)).toEqual({ label: "익명 01", isPostAuthor: true, isMine: false });
    expect(toAuthor(2, true).isPostAuthor).toBe(false);
  });
});

describe("성별 접근 규칙 (팀 합의)", () => {
  it("게시판 성별은 내 성별. 일반 사용자가 ?gender 를 보내도 무시", () => {
    expect(resolveBoardGender(female)).toBe("FEMALE");
    expect(resolveBoardGender(female, "MALE")).toBe("FEMALE");
  });

  it("관리자는 ?gender 로 다른 게시판 조회 가능", () => {
    expect(resolveBoardGender(adminFixture({ gender: "MALE" }), "FEMALE")).toBe("FEMALE");
  });

  it("성별 미설정이면 GENDER_REQUIRED (관리자도 ?gender 없으면)", () => {
    expect(() => resolveBoardGender(noGender)).toThrow(
      expect.objectContaining({ status: 403, code: "GENDER_REQUIRED" }),
    );
    expect(() => resolveBoardGender(adminFixture({ gender: null }))).toThrow(
      expect.objectContaining({ code: "GENDER_REQUIRED" }),
    );
  });

  it("다른 성별 게시판 글은 403 이 아니라 404 (존재 여부 숨김)", () => {
    expect(() => assertCanSeeBoard(male, "FEMALE")).toThrow(
      expect.objectContaining({ status: 404 }),
    );
    expect(() => assertCanSeeBoard(female, "FEMALE")).not.toThrow();
    expect(() => assertCanSeeBoard(adminFixture({ gender: "MALE" }), "FEMALE")).not.toThrow();
  });

  it("쓰기는 관리자도 자기 성별이 있어야", () => {
    expect(() => writerGender(adminFixture({ gender: null }))).toThrow(
      expect.objectContaining({ code: "GENDER_REQUIRED" }),
    );
  });

  it("삭제·블라인드·없음은 404", () => {
    expect(() => assertVisible(null)).toThrow(expect.objectContaining({ status: 404 }));
    expect(() => assertVisible({ deletedAt: new Date(), isBlinded: false })).toThrow();
    expect(() => assertVisible({ deletedAt: null, isBlinded: true })).toThrow();
    expect(() => assertVisible({ deletedAt: null, isBlinded: false })).not.toThrow();
  });
});

describe("schemas", () => {
  it("본문 공백만·500자 초과·잘못된 층 거부", () => {
    expect(createPostSchema.safeParse({ buildingId: 1, floor: "2", content: "   " }).success).toBe(
      false,
    );
    expect(
      createPostSchema.safeParse({ buildingId: 1, floor: "2", content: "a".repeat(501) }).success,
    ).toBe(false);
    expect(createPostSchema.safeParse({ buildingId: 1, floor: "2층", content: "hi" }).success).toBe(
      false,
    );
  });

  it("목록 쿼리 기본값", () => {
    expect(listPostsQuerySchema.parse({})).toEqual({ limit: 20, sort: "latest" });
    expect(listPostsQuerySchema.safeParse({ sort: "hot" }).success).toBe(false);
  });
});

beforeEach(() => {
  vi.mocked(session.requireUser).mockResolvedValue(female);
  vi.mocked(mapQ.findBuildingById).mockResolvedValue(building);
  vi.mocked(mapQ.listBuildings).mockResolvedValue([building]);
  vi.mocked(q.countPostsSince).mockResolvedValue(0);
  vi.mocked(q.countCommentsSince).mockResolvedValue(0);
  vi.mocked(q.findPostMeta).mockResolvedValue(postMeta());
  vi.mocked(q.findCommentMeta).mockResolvedValue(commentMeta());
});

describe("createPost", () => {
  beforeEach(() => {
    vi.mocked(q.insertPost).mockResolvedValue(301);
    vi.mocked(q.listPosts).mockResolvedValue([listItem(301)]);
  });

  it("내 성별 게시판에 글을 쓴다 (클라이언트가 성별을 보낼 방법이 없음)", async () => {
    const result = await actions.createPost({
      buildingId: 1,
      floor: "2",
      content: " 휴지 없어요 ",
    });
    expect(result).toMatchObject({ ok: true, data: { id: 301, author: { label: "익명 01" } } });
    expect(q.insertPost).toHaveBeenCalledWith(
      { buildingId: 1, floor: "2", gender: "FEMALE" },
      7,
      "휴지 없어요",
    );
  });

  it("성별 미설정 403 GENDER_REQUIRED", async () => {
    vi.mocked(session.requireUser).mockResolvedValue(noGender);
    expect(await actions.createPost({ buildingId: 1, floor: "2", content: "hi" })).toMatchObject({
      error: { code: "GENDER_REQUIRED" },
    });
  });

  it("없는 건물·층 404", async () => {
    expect(await actions.createPost({ buildingId: 1, floor: "9", content: "hi" })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
    vi.mocked(mapQ.findBuildingById).mockResolvedValue(null);
    expect(await actions.createPost({ buildingId: 2, floor: "1", content: "hi" })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("욕설·신상 422, 10분 5개 초과 429", async () => {
    expect(
      await actions.createPost({ buildingId: 1, floor: "2", content: "학번 202012345 누구" }),
    ).toMatchObject({
      error: { code: "CONTENT_BLOCKED" },
    });
    vi.mocked(q.countPostsSince).mockResolvedValue(5);
    expect(await actions.createPost({ buildingId: 1, floor: "2", content: "hi" })).toMatchObject({
      error: { code: "RATE_LIMITED" },
    });
    expect(q.insertPost).not.toHaveBeenCalled();
  });

  it("비로그인 401", async () => {
    vi.mocked(session.requireUser).mockRejectedValue(unauthorized());
    expect(await actions.createPost({ buildingId: 1, floor: "2", content: "hi" })).toMatchObject({
      error: { code: "UNAUTHORIZED" },
    });
  });
});

describe("createComment", () => {
  const created = {
    id: 9002,
    author: toAuthor(2, true),
    content: "네",
    likeCount: 0,
    likedByMe: false,
    isDeleted: false,
    createdAt: new Date(),
  };

  beforeEach(() => {
    vi.mocked(q.insertComment).mockResolvedValue(9002);
    vi.mocked(q.getPostDetail).mockResolvedValue({
      id: 301,
      board: { buildingId: 1, buildingName: "본관", floor: "2", gender: "FEMALE" },
      author: toAuthor(1, false),
      content: "x",
      likeCount: 0,
      likedByMe: false,
      createdAt: new Date(),
      comments: [created],
    });
  });

  it("댓글을 쓰고 익명 번호가 붙은 댓글을 돌려준다", async () => {
    expect(await actions.createComment({ postId: 301, content: "네" })).toEqual({
      ok: true,
      data: created,
    });
  });

  it("남성이 여성 게시판 글에 댓글 → 404", async () => {
    vi.mocked(session.requireUser).mockResolvedValue(male);
    expect(await actions.createComment({ postId: 301, content: "네" })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
    expect(q.insertComment).not.toHaveBeenCalled();
  });

  it("삭제·블라인드된 글 404", async () => {
    vi.mocked(q.findPostMeta).mockResolvedValue(postMeta({ isBlinded: true }));
    expect(await actions.createComment({ postId: 301, content: "네" })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("1분 10개 초과 429", async () => {
    vi.mocked(q.countCommentsSince).mockResolvedValue(10);
    expect(await actions.createComment({ postId: 301, content: "네" })).toMatchObject({
      error: { code: "RATE_LIMITED" },
    });
  });
});

describe("deletePost / deleteComment", () => {
  it("본인 글 삭제", async () => {
    expect(await actions.deletePost({ postId: 301 })).toEqual({ ok: true, data: null });
    expect(q.softDeletePost).toHaveBeenCalled();
  });

  it("남의 글 403, 관리자는 가능", async () => {
    vi.mocked(q.findPostMeta).mockResolvedValue(postMeta({ userId: 99 }));
    expect(await actions.deletePost({ postId: 301 })).toMatchObject({
      error: { code: "FORBIDDEN" },
    });
    vi.mocked(session.requireUser).mockResolvedValue(adminFixture({ gender: "MALE" }));
    expect(await actions.deletePost({ postId: 301 })).toMatchObject({ ok: true });
  });

  it("이미 삭제된 글 404", async () => {
    vi.mocked(q.findPostMeta).mockResolvedValue(postMeta({ deletedAt: new Date() }));
    expect(await actions.deletePost({ postId: 301 })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("댓글: 본인 삭제 OK, 남의 댓글 403, 글이 지워졌으면 404", async () => {
    expect(await actions.deleteComment({ commentId: 9001 })).toMatchObject({ ok: true });
    expect(q.softDeleteComment).toHaveBeenCalledWith(9001, 301, expect.any(Date));

    vi.mocked(q.findCommentMeta).mockResolvedValue(commentMeta({ userId: 99 }));
    expect(await actions.deleteComment({ commentId: 9001 })).toMatchObject({
      error: { code: "FORBIDDEN" },
    });

    vi.mocked(q.findCommentMeta).mockResolvedValue(commentMeta({ postDeletedAt: new Date() }));
    expect(await actions.deleteComment({ commentId: 9001 })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });
});

describe("toggleLike / flagContent", () => {
  beforeEach(() => {
    vi.mocked(q.findPostMeta).mockResolvedValue(postMeta({ userId: 99 }));
    vi.mocked(q.findCommentMeta).mockResolvedValue(commentMeta({ userId: 99 }));
  });

  it("공감 (멱등 결과를 그대로)", async () => {
    vi.mocked(q.setLike).mockResolvedValue({ likeCount: 4, likedByMe: true });
    expect(await actions.toggleLike({ targetType: "POST", targetId: 301, liked: true })).toEqual({
      ok: true,
      data: { likeCount: 4, likedByMe: true },
    });
  });

  it("자기 글·댓글 공감 403", async () => {
    vi.mocked(q.findCommentMeta).mockResolvedValue(commentMeta({ userId: 7 }));
    expect(
      await actions.toggleLike({ targetType: "COMMENT", targetId: 9001, liked: true }),
    ).toMatchObject({ error: { code: "FORBIDDEN" } });
    expect(q.setLike).not.toHaveBeenCalled();
  });

  it("다른 성별 게시판 글 공감 404", async () => {
    vi.mocked(session.requireUser).mockResolvedValue(male);
    expect(
      await actions.toggleLike({ targetType: "POST", targetId: 301, liked: true }),
    ).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("신고: 성공, 중복 409, 자기 글 403, 없는 댓글 404", async () => {
    vi.mocked(q.addFlag).mockResolvedValueOnce({ blinded: true });
    expect(
      await actions.flagContent({ targetType: "POST", targetId: 301, reason: "ABUSE" }),
    ).toEqual({ ok: true, data: { blinded: true } });

    vi.mocked(q.addFlag).mockRejectedValueOnce(alreadyExists("이미"));
    expect(
      await actions.flagContent({ targetType: "POST", targetId: 301, reason: "ABUSE" }),
    ).toMatchObject({ error: { code: "ALREADY_EXISTS" } });

    vi.mocked(q.findPostMeta).mockResolvedValue(postMeta({ userId: 7 }));
    expect(
      await actions.flagContent({ targetType: "POST", targetId: 301, reason: "SPAM" }),
    ).toMatchObject({ error: { code: "FORBIDDEN" } });

    vi.mocked(q.findCommentMeta).mockResolvedValue(null);
    expect(
      await actions.flagContent({ targetType: "COMMENT", targetId: 1, reason: "SPAM" }),
    ).toMatchObject({ error: { code: "NOT_FOUND" } });
  });

  it("잘못된 사유 400", async () => {
    expect(
      // @ts-expect-error 잘못된 입력 테스트
      await actions.flagContent({ targetType: "POST", targetId: 301, reason: "BORING" }),
    ).toMatchObject({ error: { code: "INVALID_INPUT" } });
  });
});

describe("GET /api/communities", () => {
  it("내 성별 기준으로 모든 층을 돌려주고, 글 없는 층은 0", async () => {
    vi.mocked(q.listBoardStats).mockResolvedValue([
      { buildingId: 1, floor: "2", postCount: 18, lastPostAt: new Date("2026-11-12T05:20:00Z") },
    ]);
    const { status, body } = await readJson(await getCommunities(getRequest("/api/communities")));
    expect(status).toBe(200);
    expect(body).toHaveLength(3);
    expect(body.map((b: { floor: string }) => b.floor)).toEqual(["B1", "1", "2"]);
    expect(body[0]).toMatchObject({ gender: "FEMALE", postCount: 0, lastPostAt: null });
    expect(body[2]).toMatchObject({ postCount: 18 });
    expect(q.listBoardStats).toHaveBeenCalledWith("FEMALE");
  });

  it("일반 사용자의 ?gender=MALE 은 무시", async () => {
    vi.mocked(q.listBoardStats).mockResolvedValue([]);
    await getCommunities(getRequest("/api/communities?gender=MALE"));
    expect(q.listBoardStats).toHaveBeenCalledWith("FEMALE");
  });

  it("비로그인 401, 성별 미설정 403, 없는 건물 404", async () => {
    vi.mocked(session.requireUser).mockRejectedValueOnce(unauthorized());
    expect((await getCommunities(getRequest("/api/communities"))).status).toBe(401);
    vi.mocked(session.requireUser).mockResolvedValueOnce(noGender);
    const res = await readJson(await getCommunities(getRequest("/api/communities")));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe("GENDER_REQUIRED");
    expect((await getCommunities(getRequest("/api/communities?buildingId=99"))).status).toBe(404);
  });
});

describe("GET /api/communities/{buildingId}/{floor}/posts", () => {
  const call = (b: string, f: string, qs = "") =>
    getBoardPosts(
      getRequest(`/api/communities/${b}/${f}/posts${qs}`),
      routeContext({ buildingId: b, floor: f }),
    );

  it("최신순 커서 페이지", async () => {
    vi.mocked(q.listPosts).mockResolvedValue([listItem(3), listItem(2), listItem(1)]);
    const { status, body } = await readJson(await call("1", "2", "?limit=2"));
    expect(status).toBe(200);
    expect(body.board).toEqual({
      buildingId: 1,
      floor: "2",
      gender: "FEMALE",
      buildingName: "본관",
    });
    expect(body.items).toHaveLength(2);
    expect(body.nextCursor).toBe(2);
  });

  it("인기순은 커서 없음", async () => {
    vi.mocked(q.listPosts).mockResolvedValue([listItem(3)]);
    const { body } = await readJson(await call("1", "2", "?sort=popular"));
    expect(body.nextCursor).toBeNull();
  });

  it("성별 미설정이면 건물 확인 전에 403", async () => {
    vi.mocked(session.requireUser).mockResolvedValue(noGender);
    expect((await call("1", "2")).status).toBe(403);
    expect(mapQ.findBuildingById).not.toHaveBeenCalled();
  });

  it("잘못된 층 형식 400, 없는 층 404, limit 범위 밖 400", async () => {
    expect((await call("1", "2F")).status).toBe(400);
    expect((await call("1", "7")).status).toBe(404);
    expect((await call("1", "2", "?limit=0")).status).toBe(400);
  });
});

describe("GET /api/posts/{postId}", () => {
  const call = (id: string) =>
    getPost(getRequest(`/api/posts/${id}`), routeContext({ postId: id }));

  it("같은 성별이면 상세", async () => {
    vi.mocked(q.getPostDetail).mockResolvedValue({ id: 301 } as never);
    expect((await call("301")).status).toBe(200);
  });

  it("다른 성별 게시판 글은 404 (403 아님)", async () => {
    vi.mocked(session.requireUser).mockResolvedValue(male);
    const { status, body } = await readJson(await call("301"));
    expect(status).toBe(404);
    expect(body.error.code).toBe("NOT_FOUND");
    expect(q.getPostDetail).not.toHaveBeenCalled();
  });

  it("관리자는 다른 성별 글도 볼 수 있다", async () => {
    vi.mocked(session.requireUser).mockResolvedValue(adminFixture({ gender: "MALE" }));
    vi.mocked(q.getPostDetail).mockResolvedValue({ id: 301 } as never);
    expect((await call("301")).status).toBe(200);
  });

  it("없음·삭제·블라인드 404, 잘못된 ID 400", async () => {
    vi.mocked(q.findPostMeta).mockResolvedValueOnce(null);
    expect((await call("301")).status).toBe(404);
    vi.mocked(q.findPostMeta).mockResolvedValueOnce(postMeta({ isBlinded: true }));
    expect((await call("301")).status).toBe(404);
    expect((await call("abc")).status).toBe(400);
  });

  it("쿼리 단계 404 도 전달", async () => {
    vi.mocked(q.getPostDetail).mockRejectedValue(notFound());
    expect((await call("301")).status).toBe(404);
  });
});
