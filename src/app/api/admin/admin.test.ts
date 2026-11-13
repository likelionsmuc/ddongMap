import { beforeEach, describe, expect, it, vi } from "vitest";

import { forbidden, unauthorized } from "@/lib/errors";
import { adminFixture, getRequest, readJson, userFixture } from "@/test/helpers";

vi.mock("@/features/auth/session", () => ({
  requireUser: vi.fn(),
  requireAdmin: vi.fn(),
  endSession: vi.fn(),
}));
vi.mock("@/features/auth/queries", () => ({
  findUserForAdmin: vi.fn(),
  listUsersForAdmin: vi.fn(),
  setUserGenderIfEmpty: vi.fn(),
  setUserSuspension: vi.fn(),
  withdrawUser: vi.fn(),
}));
vi.mock("@/features/map/queries", () => ({ findBuildingById: vi.fn() }));
vi.mock("@/features/community/queries", () => ({
  findCommentMeta: vi.fn(),
  findPostMeta: vi.fn(),
  listBlindedForAdmin: vi.fn(),
  softDeleteComment: vi.fn(),
  softDeletePost: vi.fn(),
  unblindContent: vi.fn(),
}));
vi.mock("@/features/report/queries", () => ({ listAllReportsForAdmin: vi.fn() }));

const session = await import("@/features/auth/session");
const authQ = await import("@/features/auth/queries");
const communityQ = await import("@/features/community/queries");
const reportQ = await import("@/features/report/queries");
const { withdraw, suspendUser, unsuspendUser } = await import("@/features/auth/actions");
const { moderateContent } = await import("@/features/community/actions");
const { GET: getUsers } = await import("./users/route");
const { GET: getReports } = await import("./reports/route");
const { GET: getBlinded } = await import("./blinded/route");

const target = (
  overrides: {
    role?: "USER" | "ADMIN";
    id?: number;
    deletedAt?: Date | null;
    suspendedAt?: Date | null;
  } = {},
) => ({
  id: 9,
  nickname: "대상",
  role: "USER" as const,
  gender: "MALE" as const,
  createdAt: new Date(),
  suspendedAt: null,
  suspendReason: null,
  deletedAt: null,
  ...overrides,
});

const postMeta = (overrides = {}) => ({
  id: 5,
  buildingId: 1,
  buildingName: "공학관",
  floor: "1",
  gender: "FEMALE" as const,
  userId: 9,
  deletedAt: null,
  isBlinded: true,
  ...overrides,
});

const commentMeta = (overrides = {}) => ({
  id: 8,
  postId: 5,
  userId: 9,
  deletedAt: null,
  isBlinded: true,
  postGender: "FEMALE" as const,
  postDeletedAt: null,
  postIsBlinded: false,
  ...overrides,
});

beforeEach(() => {
  vi.mocked(session.requireUser).mockResolvedValue(userFixture());
  vi.mocked(session.requireAdmin).mockResolvedValue(adminFixture());
  vi.mocked(authQ.findUserForAdmin).mockResolvedValue(target());
  vi.mocked(communityQ.findPostMeta).mockResolvedValue(postMeta());
  vi.mocked(communityQ.findCommentMeta).mockResolvedValue(commentMeta());
});

describe("withdraw", () => {
  it("탈퇴 처리 후 세션을 끝낸다", async () => {
    expect(await withdraw({ confirm: true })).toEqual({ ok: true, data: null });
    expect(authQ.withdrawUser).toHaveBeenCalledWith(7, expect.any(Date));
    expect(session.endSession).toHaveBeenCalled();
  });

  it("confirm 없이는 실행하지 않는다", async () => {
    // @ts-expect-error 실수로 빈 값을 보내는 경우
    expect(await withdraw({})).toMatchObject({ ok: false, error: { code: "INVALID_INPUT" } });
    expect(authQ.withdrawUser).not.toHaveBeenCalled();
  });

  it("비로그인 401", async () => {
    vi.mocked(session.requireUser).mockRejectedValue(unauthorized());
    expect(await withdraw({ confirm: true })).toMatchObject({ error: { code: "UNAUTHORIZED" } });
  });
});

describe("suspendUser / unsuspendUser", () => {
  it("정지하면 정지 시각과 사유를 돌려준다", async () => {
    const result = await suspendUser({ userId: 9, reason: "  성별 허위  " });
    expect(result).toMatchObject({ ok: true, data: { id: 9, suspendReason: "성별 허위" } });
    expect(authQ.setUserSuspension).toHaveBeenCalledWith(9, {
      at: expect.any(Date),
      reason: "성별 허위",
    });
  });

  it("관리자가 아니면 403", async () => {
    vi.mocked(session.requireAdmin).mockRejectedValue(forbidden());
    expect(await suspendUser({ userId: 9, reason: "x" })).toMatchObject({
      error: { code: "FORBIDDEN" },
    });
    expect(authQ.setUserSuspension).not.toHaveBeenCalled();
  });

  it("관리자는 정지할 수 없다", async () => {
    vi.mocked(authQ.findUserForAdmin).mockResolvedValue(target({ role: "ADMIN" }));
    expect(await suspendUser({ userId: 9, reason: "x" })).toMatchObject({
      error: { code: "FORBIDDEN" },
    });
  });

  it.each([
    ["없는 사용자", null],
    ["탈퇴한 사용자", target({ deletedAt: new Date() })],
  ])("%s 는 404", async (_, value) => {
    vi.mocked(authQ.findUserForAdmin).mockResolvedValue(value);
    expect(await suspendUser({ userId: 9, reason: "x" })).toMatchObject({
      error: { code: "NOT_FOUND" },
    });
  });

  it("이미 정지됐으면 400, 사유가 비면 INVALID_INPUT", async () => {
    vi.mocked(authQ.findUserForAdmin).mockResolvedValue(target({ suspendedAt: new Date() }));
    expect(await suspendUser({ userId: 9, reason: "x" })).toMatchObject({
      error: { code: "INVALID_STATE" },
    });
    expect(await suspendUser({ userId: 9, reason: "   " })).toMatchObject({
      error: { code: "INVALID_INPUT" },
    });
  });

  it("정지 해제", async () => {
    vi.mocked(authQ.findUserForAdmin).mockResolvedValue(target({ suspendedAt: new Date() }));
    expect(await unsuspendUser({ userId: 9 })).toEqual({
      ok: true,
      data: { id: 9, suspendedAt: null, suspendReason: null },
    });
    expect(authQ.setUserSuspension).toHaveBeenCalledWith(9, null);
  });

  it("정지 안 된 사용자 해제는 400", async () => {
    expect(await unsuspendUser({ userId: 9 })).toMatchObject({
      error: { code: "INVALID_STATE" },
    });
  });
});

describe("moderateContent", () => {
  it("글 블라인드 해제", async () => {
    const result = await moderateContent({ targetType: "POST", targetId: 5, decision: "UNBLIND" });
    expect(result).toEqual({ ok: true, data: null });
    expect(communityQ.unblindContent).toHaveBeenCalledWith("POST", 5);
  });

  it("댓글 삭제는 댓글 수도 함께 고치도록 postId 를 넘긴다", async () => {
    await moderateContent({ targetType: "COMMENT", targetId: 8, decision: "DELETE" });
    expect(communityQ.softDeleteComment).toHaveBeenCalledWith(8, 5, expect.any(Date));
    expect(communityQ.unblindContent).not.toHaveBeenCalled();
  });

  it("블라인드 안 된 글은 400, 지워진 글은 404", async () => {
    vi.mocked(communityQ.findPostMeta).mockResolvedValue(postMeta({ isBlinded: false }));
    expect(
      await moderateContent({ targetType: "POST", targetId: 5, decision: "DELETE" }),
    ).toMatchObject({ error: { code: "INVALID_STATE" } });

    vi.mocked(communityQ.findPostMeta).mockResolvedValue(postMeta({ deletedAt: new Date() }));
    expect(
      await moderateContent({ targetType: "POST", targetId: 5, decision: "DELETE" }),
    ).toMatchObject({ error: { code: "NOT_FOUND" } });
    expect(communityQ.softDeletePost).not.toHaveBeenCalled();
  });

  it("관리자가 아니면 403", async () => {
    vi.mocked(session.requireAdmin).mockRejectedValue(forbidden());
    expect(
      await moderateContent({ targetType: "POST", targetId: 5, decision: "UNBLIND" }),
    ).toMatchObject({ error: { code: "FORBIDDEN" } });
  });
});

describe("관리자 목록 API", () => {
  it.each([
    ["/api/admin/users", getUsers],
    ["/api/admin/reports", getReports],
    ["/api/admin/blinded", getBlinded],
  ])("%s 는 관리자만", async (path, handler) => {
    vi.mocked(session.requireAdmin).mockRejectedValue(forbidden());
    expect((await handler(getRequest(path))).status).toBe(403);
  });

  it("사용자 목록: suspended 필터와 커서", async () => {
    vi.mocked(authQ.listUsersForAdmin).mockResolvedValue([target({ id: 30 }), target({ id: 20 })]);
    const { status, body } = await readJson(
      await getUsers(getRequest("/api/admin/users?suspended=true&limit=1")),
    );
    expect(status).toBe(200);
    expect(authQ.listUsersForAdmin).toHaveBeenCalledWith({
      suspended: true,
      cursor: undefined,
      limit: 1,
    });
    expect(body.nextCursor).toBe(30);
    expect(body.items).toHaveLength(1);
  });

  it("제보 목록: 기본은 열린 제보, 잘못된 상태는 400", async () => {
    vi.mocked(reportQ.listAllReportsForAdmin).mockResolvedValue([]);
    await getReports(getRequest("/api/admin/reports"));
    expect(reportQ.listAllReportsForAdmin).toHaveBeenCalledWith(
      ["RECEIVED", "CHECKING"],
      undefined,
      20,
    );
    expect((await getReports(getRequest("/api/admin/reports?status=NOPE"))).status).toBe(400);
  });

  it("블라인드 목록: 기본은 게시글", async () => {
    vi.mocked(communityQ.listBlindedForAdmin).mockResolvedValue([]);
    await getBlinded(getRequest("/api/admin/blinded?targetType=COMMENT&cursor=100"));
    expect(communityQ.listBlindedForAdmin).toHaveBeenCalledWith("COMMENT", 100, 20);
    await getBlinded(getRequest("/api/admin/blinded"));
    expect(communityQ.listBlindedForAdmin).toHaveBeenLastCalledWith("POST", undefined, 20);
  });
});
