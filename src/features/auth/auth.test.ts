import { describe, expect, it } from "vitest";

import { buildKakaoAuthorizeUrl, parseKakaoProfile } from "./kakao";
import { decideKakaoLogin } from "./login";
import { safeRedirectPath } from "./redirect";

describe("safeRedirectPath", () => {
  it.each([
    ["/toilets/12", "/toilets/12"],
    ["/communities?b=1", "/communities?b=1"],
    [null, "/"],
    [undefined, "/"],
    ["", "/"],
    ["https://evil.com", "/"],
    ["//evil.com", "/"],
    ["/\\evil.com", "/"],
    ["javascript:alert(1)", "/"],
    ["/ok\r\nSet-Cookie: x=1", "/"],
    ["/" + "a".repeat(600), "/"],
  ])("%s → %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });
});

describe("parseKakaoProfile", () => {
  it("동의한 항목을 모두 가져온다", () => {
    expect(
      parseKakaoProfile({
        id: 123,
        kakao_account: {
          profile: { nickname: " 똥지도 ", profile_image_url: "https://img/a.png" },
          gender: "female",
        },
      }),
    ).toEqual({
      providerId: "123",
      nickname: "똥지도",
      profileImageUrl: "https://img/a.png",
      gender: "FEMALE",
    });
  });

  it("동의하지 않은 항목은 기본값/ null", () => {
    expect(parseKakaoProfile({ id: 5 })).toEqual({
      providerId: "5",
      nickname: "카카오 사용자",
      profileImageUrl: null,
      gender: null,
    });
  });

  it("예전 응답 형식(properties)도 읽고, 긴 닉네임은 30자로 자른다", () => {
    const profile = parseKakaoProfile({
      id: "9",
      properties: { nickname: "가".repeat(40) },
      kakao_account: { gender: "male" },
    });
    expect(profile.nickname).toHaveLength(30);
    expect(profile.gender).toBe("MALE");
  });

  it("알 수 없는 성별 값은 null", () => {
    expect(parseKakaoProfile({ id: 1, kakao_account: { gender: "other" } }).gender).toBeNull();
  });

  it("ID 가 없으면 에러", () => {
    expect(() => parseKakaoProfile({})).toThrow();
    expect(() => parseKakaoProfile(null)).toThrow();
  });
});

describe("buildKakaoAuthorizeUrl", () => {
  it("client_id, redirect_uri, state 를 넣는다", () => {
    const url = new URL(
      buildKakaoAuthorizeUrl(
        { KAKAO_REST_API_KEY: "key", KAKAO_REDIRECT_URI: "http://localhost:3000/cb" },
        "st",
      ),
    );
    expect(url.origin).toBe("https://kauth.kakao.com");
    expect(url.searchParams.get("client_id")).toBe("key");
    expect(url.searchParams.get("redirect_uri")).toBe("http://localhost:3000/cb");
    expect(url.searchParams.get("state")).toBe("st");
    expect(url.searchParams.get("response_type")).toBe("code");
  });
});

describe("decideKakaoLogin", () => {
  const profile = {
    providerId: "1",
    nickname: "n",
    profileImageUrl: null,
    gender: "MALE" as const,
  };

  it("처음이면 새 계정 (카카오 성별 사용)", () => {
    expect(decideKakaoLogin(null, profile)).toEqual({ kind: "new", gender: "MALE" });
  });

  it("탈퇴한 계정은 막는다", () => {
    expect(
      decideKakaoLogin({ id: 3, gender: null, deletedAt: new Date(), suspendedAt: null }, profile),
    ).toEqual({
      kind: "withdrawn",
    });
  });

  it("정지된 계정은 막는다 (탈퇴가 우선)", () => {
    const base = { id: 3, gender: null, deletedAt: null, suspendedAt: new Date() };
    expect(decideKakaoLogin(base, profile)).toEqual({ kind: "suspended" });
    expect(decideKakaoLogin({ ...base, deletedAt: new Date() }, profile)).toEqual({
      kind: "withdrawn",
    });
  });

  it("성별이 비어 있을 때만 카카오 성별로 채운다", () => {
    expect(
      decideKakaoLogin({ id: 3, gender: null, deletedAt: null, suspendedAt: null }, profile),
    ).toEqual({
      kind: "existing",
      userId: 3,
      setGender: "MALE",
    });
  });

  it("이미 정한 성별은 카카오 값으로 덮어쓰지 않는다", () => {
    expect(
      decideKakaoLogin({ id: 3, gender: "FEMALE", deletedAt: null, suspendedAt: null }, profile),
    ).toEqual({
      kind: "existing",
      userId: 3,
      setGender: null,
    });
  });
});
