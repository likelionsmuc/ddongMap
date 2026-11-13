import { beforeEach, describe, expect, it, vi } from "vitest";

import { createCookieStore, getRequest, readJson, userFixture } from "@/test/helpers";

const cookieStore = vi.hoisted(() => ({
  current: null as ReturnType<typeof createCookieStore> | null,
}));
const authEnv = vi.hoisted(() => ({ current: null as Record<string, string> | null }));

vi.mock("next/headers", () => ({ cookies: async () => cookieStore.current }));
vi.mock("@/lib/env", () => ({ getAuthEnv: () => authEnv.current }));
vi.mock("@/features/auth/queries", () => ({
  findActiveUserById: vi.fn(),
  setUserGenderIfEmpty: vi.fn(),
  setUserNickname: vi.fn(),
  loginWithKakao: vi.fn(),
  WITHDRAWN_NICKNAME: "탈퇴한 사용자",
}));
vi.mock("@/features/auth/kakao", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/auth/kakao")>()),
  exchangeKakaoCode: vi.fn(),
  fetchKakaoProfile: vi.fn(),
}));

const queries = await import("@/features/auth/queries");
const kakao = await import("@/features/auth/kakao");
const { createSessionToken } = await import("@/lib/sessionToken");
const { SESSION_COOKIE } = await import("@/features/auth/session");
const { GET: getMe } = await import("@/app/api/me/route");
const { GET: startKakao } = await import("@/app/api/auth/kakao/route");
const { GET: kakaoCallback } = await import("@/app/api/auth/kakao/callback/route");
const { setMyGender, updateMyProfile, logout } = await import("@/features/auth/actions");

const SECRET = "s".repeat(32);
const ENV = {
  SESSION_SECRET: SECRET,
  KAKAO_REST_API_KEY: "rest-key",
  KAKAO_REDIRECT_URI: "http://localhost:3000/api/auth/kakao/callback",
};

function loginAs(user: ReturnType<typeof userFixture>) {
  cookieStore.current = createCookieStore({
    [SESSION_COOKIE]: createSessionToken(user.id, SECRET),
  });
  vi.mocked(queries.findActiveUserById).mockResolvedValue(user);
}

beforeEach(() => {
  authEnv.current = ENV;
  cookieStore.current = createCookieStore();
  vi.mocked(queries.findActiveUserById).mockResolvedValue(null);
});

describe("GET /api/me", () => {
  it("로그인 안 했으면 401", async () => {
    const { status, body } = await readJson(await getMe());
    expect(status).toBe(401);
    expect(body.error.code).toBe("UNAUTHORIZED");
  });

  it("위조된 세션 쿠키는 401", async () => {
    cookieStore.current = createCookieStore({ [SESSION_COOKIE]: "7.9999999999.fake" });
    expect((await getMe()).status).toBe(401);
    expect(queries.findActiveUserById).not.toHaveBeenCalled();
  });

  it("탈퇴한 계정(조회 안 됨)은 401", async () => {
    loginAs(userFixture());
    vi.mocked(queries.findActiveUserById).mockResolvedValue(null);
    expect((await getMe()).status).toBe(401);
  });

  it("로그인 설정이 없으면 비로그인 취급", async () => {
    loginAs(userFixture());
    authEnv.current = null;
    expect((await getMe()).status).toBe(401);
  });

  it("본인 정보를 돌려준다", async () => {
    loginAs(userFixture({ gender: null }));
    const { status, body } = await readJson(await getMe());
    expect(status).toBe(200);
    expect(body).toEqual({ id: 7, nickname: "테스터", role: "USER", gender: null });
  });
});

describe("GET /api/auth/kakao", () => {
  it("로그인 설정이 없으면 503", async () => {
    authEnv.current = null;
    const { status, body } = await readJson(await startKakao(getRequest("/api/auth/kakao")));
    expect(status).toBe(503);
    expect(body.error.code).toBe("AUTH_UNAVAILABLE");
  });

  it("state 쿠키를 심고 카카오로 302", async () => {
    const res = await startKakao(getRequest("/api/auth/kakao?redirect=/toilets/3"));
    expect(res.status).toBe(302);
    const location = new URL(res.headers.get("location")!);
    const state = cookieStore.current!.values.get("ddm_oauth_state");
    expect(state).toBeTruthy();
    expect(location.searchParams.get("state")).toBe(state);
    expect(cookieStore.current!.values.get("ddm_oauth_redirect")).toBe("/toilets/3");
  });

  it("외부 주소 redirect 는 / 로 바꾼다", async () => {
    await startKakao(getRequest("/api/auth/kakao?redirect=//evil.com"));
    expect(cookieStore.current!.values.get("ddm_oauth_redirect")).toBe("/");
  });
});

describe("GET /api/auth/kakao/callback", () => {
  const profile = { providerId: "1", nickname: "n", profileImageUrl: null, gender: null };

  beforeEach(() => {
    cookieStore.current = createCookieStore({
      ddm_oauth_state: "abc",
      ddm_oauth_redirect: "/toilets/3",
    });
    vi.mocked(kakao.exchangeKakaoCode).mockResolvedValue("token");
    vi.mocked(kakao.fetchKakaoProfile).mockResolvedValue(profile);
  });

  const callback = (qs: string) => kakaoCallback(getRequest(`/api/auth/kakao/callback?${qs}`));
  const location = (res: Response) =>
    new URL(res.headers.get("location")!).pathname + new URL(res.headers.get("location")!).search;

  it("성공하면 세션 쿠키를 만들고 원래 경로로 보낸다", async () => {
    vi.mocked(queries.loginWithKakao).mockResolvedValue({ kind: "ok", userId: 42, isNew: false });
    const res = await callback("code=c&state=abc");
    expect(res.status).toBe(302);
    expect(location(res)).toBe("/toilets/3");
    expect(cookieStore.current!.values.get(SESSION_COOKIE)).toMatch(/^42\./);
    expect(cookieStore.current!.values.has("ddm_oauth_state")).toBe(false);
  });

  it("처음 가입했으면 welcome 표시를 붙여 보낸다 (닉네임·성별 설정 창)", async () => {
    vi.mocked(queries.loginWithKakao).mockResolvedValue({ kind: "ok", userId: 42, isNew: true });
    expect(location(await callback("code=c&state=abc"))).toBe("/toilets/3?welcome=1");
  });

  it.each([
    ["state 불일치", "code=c&state=zzz"],
    ["code 없음", "state=abc"],
    ["사용자가 동의 취소", "error=access_denied&state=abc"],
  ])("%s → 로그인 에러 화면", async (_, qs) => {
    const res = await callback(qs);
    expect(location(res)).toBe("/login?error=kakao");
    expect(queries.loginWithKakao).not.toHaveBeenCalled();
  });

  it("state 쿠키가 없으면(만료) 실패", async () => {
    cookieStore.current = createCookieStore();
    expect(location(await callback("code=c&state=abc"))).toBe("/login?error=kakao");
  });

  it("카카오 API 실패는 로그인 에러 화면", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(kakao.exchangeKakaoCode).mockRejectedValue(new Error("401"));
    expect(location(await callback("code=c&state=abc"))).toBe("/login?error=kakao");
  });

  it("탈퇴한 계정은 세션 없이 안내 화면으로", async () => {
    vi.mocked(queries.loginWithKakao).mockResolvedValue({ kind: "withdrawn" });
    expect(location(await callback("code=c&state=abc"))).toBe("/login?error=withdrawn");
    expect(cookieStore.current!.values.has(SESSION_COOKIE)).toBe(false);
  });

  it("정지된 계정은 세션 없이 안내 화면으로", async () => {
    vi.mocked(queries.loginWithKakao).mockResolvedValue({ kind: "suspended" });
    expect(location(await callback("code=c&state=abc"))).toBe("/login?error=suspended");
    expect(cookieStore.current!.values.has(SESSION_COOKIE)).toBe(false);
  });

  it("로그인 설정이 없으면 config 에러", async () => {
    authEnv.current = null;
    expect(location(await callback("code=c&state=abc"))).toBe("/login?error=config");
  });
});

describe("setMyGender", () => {
  it("비로그인 401", async () => {
    expect(await setMyGender({ gender: "MALE" })).toMatchObject({
      ok: false,
      error: { code: "UNAUTHORIZED" },
    });
  });

  it("잘못된 값은 INVALID_INPUT", async () => {
    loginAs(userFixture({ gender: null }));
    // @ts-expect-error 잘못된 입력 테스트
    expect(await setMyGender({ gender: "ACCESSIBLE" })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
  });

  it("이미 설정했으면 같은 값이어도 409", async () => {
    loginAs(userFixture({ gender: "MALE" }));
    expect(await setMyGender({ gender: "MALE" })).toMatchObject({
      ok: false,
      error: { code: "ALREADY_EXISTS" },
    });
    expect(queries.setUserGenderIfEmpty).not.toHaveBeenCalled();
  });

  it("동시 요청으로 DB 에서 이미 설정됐으면 409", async () => {
    loginAs(userFixture({ gender: null }));
    vi.mocked(queries.setUserGenderIfEmpty).mockResolvedValue(false);
    expect(await setMyGender({ gender: "MALE" })).toMatchObject({
      ok: false,
      error: { code: "ALREADY_EXISTS" },
    });
  });

  it("처음 설정하면 성공", async () => {
    loginAs(userFixture({ gender: null }));
    vi.mocked(queries.setUserGenderIfEmpty).mockResolvedValue(true);
    expect(await setMyGender({ gender: "MALE" })).toEqual({
      ok: true,
      data: { id: 7, nickname: "테스터", role: "USER", gender: "MALE" },
    });
  });
});

describe("updateMyProfile", () => {
  it("비로그인 401", async () => {
    expect(await updateMyProfile({ nickname: "똥지도" })).toMatchObject({
      ok: false,
      error: { code: "UNAUTHORIZED" },
    });
  });

  it.each([
    ["너무 짧음", " 가 "],
    ["너무 김", "가".repeat(21)],
  ])("닉네임 %s → INVALID_INPUT", async (_, nickname) => {
    loginAs(userFixture());
    expect(await updateMyProfile({ nickname })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(queries.setUserNickname).not.toHaveBeenCalled();
  });

  it("욕설·탈퇴 표시 닉네임은 막는다", async () => {
    loginAs(userFixture());
    expect(await updateMyProfile({ nickname: "씨발놈" })).toMatchObject({
      ok: false,
      error: { code: "CONTENT_BLOCKED" },
    });
    expect(await updateMyProfile({ nickname: "탈퇴한 사용자" })).toMatchObject({
      ok: false,
      error: { code: "INVALID_INPUT" },
    });
    expect(queries.setUserNickname).not.toHaveBeenCalled();
  });

  it("처음이면 닉네임과 성별을 함께 정한다 (앞뒤 공백 제거)", async () => {
    loginAs(userFixture({ gender: null }));
    vi.mocked(queries.setUserGenderIfEmpty).mockResolvedValue(true);
    expect(await updateMyProfile({ nickname: " 똥지도 ", gender: "FEMALE" })).toEqual({
      ok: true,
      data: { id: 7, nickname: "똥지도", role: "USER", gender: "FEMALE" },
    });
    expect(queries.setUserNickname).toHaveBeenCalledWith(7, "똥지도");
  });

  it("성별이 이미 있으면 닉네임만 바꿀 수 있다", async () => {
    loginAs(userFixture({ gender: "MALE" }));
    expect(await updateMyProfile({ nickname: "새이름" })).toMatchObject({
      ok: true,
      data: { nickname: "새이름", gender: "MALE" },
    });
    expect(queries.setUserGenderIfEmpty).not.toHaveBeenCalled();

    expect(await updateMyProfile({ nickname: "새이름", gender: "FEMALE" })).toMatchObject({
      ok: false,
      error: { code: "ALREADY_EXISTS" },
    });
  });

  it("동시 요청으로 성별이 먼저 정해졌으면 닉네임도 바꾸지 않는다", async () => {
    loginAs(userFixture({ gender: null }));
    vi.mocked(queries.setUserGenderIfEmpty).mockResolvedValue(false);
    expect(await updateMyProfile({ nickname: "똥지도", gender: "MALE" })).toMatchObject({
      ok: false,
      error: { code: "ALREADY_EXISTS" },
    });
    expect(queries.setUserNickname).not.toHaveBeenCalled();
  });
});

describe("logout", () => {
  it("세션 쿠키를 지운다 (로그아웃 상태여도 성공)", async () => {
    loginAs(userFixture());
    expect(await logout()).toEqual({ ok: true, data: null });
    expect(cookieStore.current!.values.has(SESSION_COOKIE)).toBe(false);
    expect(await logout()).toEqual({ ok: true, data: null });
  });
});
