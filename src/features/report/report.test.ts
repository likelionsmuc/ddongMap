import { describe, expect, it } from "vitest";

import {
  assertReportFitsToilet,
  assertStatusTransition,
  canMergeReport,
  decideResolveVote,
  RESOLVE_VOTES_REQUIRED,
} from "./rules";
import { createReportSchema, listReportsQuerySchema } from "./schemas";
import {
  computeSignal,
  DECAY_HALF_LIFE_MS,
  needsSignalRefresh,
  REPORT_EXPIRE_MS,
  reportScore,
  scoreToLevel,
  SIGNAL_STALE_MS,
} from "./signal";

const now = new Date("2026-11-12T12:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);
const HOUR = 60 * 60 * 1000;

describe("reportScore", () => {
  it("방금 들어온 제보는 가중치 그대로", () => {
    expect(
      reportScore({ type: "FACILITY_BROKEN", duplicateCount: 1, lastReportedAt: now }, now),
    ).toBe(3);
  });

  it("3시간 지나면 절반", () => {
    const r = {
      type: "DIRTY" as const,
      duplicateCount: 1,
      lastReportedAt: ago(DECAY_HALF_LIFE_MS),
    };
    expect(reportScore(r, now)).toBeCloseTo(1);
  });

  it("여러 명이 알릴수록 커지지만 최대 3배", () => {
    const base = { type: "NO_SOAP" as const, lastReportedAt: now };
    expect(reportScore({ ...base, duplicateCount: 2 }, now)).toBe(1.5);
    expect(reportScore({ ...base, duplicateCount: 5 }, now)).toBe(3);
    expect(reportScore({ ...base, duplicateCount: 100 }, now)).toBe(3);
  });

  it("duplicateCount 가 0 이하로 잘못 들어와도 보정이 1 아래로 내려가지 않는다", () => {
    expect(reportScore({ type: "ETC", duplicateCount: 0, lastReportedAt: now }, now)).toBe(1);
  });

  it("24시간 넘으면 0", () => {
    const r = {
      type: "FACILITY_BROKEN" as const,
      duplicateCount: 5,
      lastReportedAt: ago(REPORT_EXPIRE_MS + 1),
    };
    expect(reportScore(r, now)).toBe(0);
  });

  it("미래 시각(서버 시계 차이)은 경과 0 으로 본다", () => {
    const future = new Date(now.getTime() + HOUR);
    expect(reportScore({ type: "DIRTY", duplicateCount: 1, lastReportedAt: future }, now)).toBe(2);
  });
});

describe("scoreToLevel 경계값", () => {
  it.each([
    [0, "GREEN"],
    [0.99, "GREEN"],
    [1, "YELLOW"],
    [2.99, "YELLOW"],
    [3, "ORANGE"],
    [5.99, "ORANGE"],
    [6, "RED"],
    [100, "RED"],
  ])("%s → %s", (score, level) => {
    expect(scoreToLevel(score)).toBe(level);
  });
});

describe("computeSignal 시나리오", () => {
  it("제보 없음 → 양호", () => {
    expect(computeSignal([], now)).toBe("GREEN");
  });

  it("휴지 부족 1건 → 주의", () => {
    expect(computeSignal([{ type: "NO_PAPER", duplicateCount: 1, lastReportedAt: now }], now)).toBe(
      "YELLOW",
    );
  });

  it("시설 고장 + 청결 문제 → 불편", () => {
    expect(
      computeSignal(
        [
          { type: "FACILITY_BROKEN", duplicateCount: 1, lastReportedAt: now },
          { type: "DIRTY", duplicateCount: 1, lastReportedAt: now },
        ],
        now,
      ),
    ).toBe("ORANGE");
  });

  it("시설 고장 3명 → 위험", () => {
    expect(
      computeSignal([{ type: "FACILITY_BROKEN", duplicateCount: 3, lastReportedAt: now }], now),
    ).toBe("RED");
  });

  it("오래된 제보는 시간이 지나며 내려간다", () => {
    const report = {
      type: "FACILITY_BROKEN" as const,
      duplicateCount: 3,
      lastReportedAt: ago(6 * HOUR),
    };
    expect(computeSignal([report], now)).toBe("YELLOW");
  });
});

describe("needsSignalRefresh", () => {
  it("GREEN 은 다시 계산하지 않는다", () => {
    expect(needsSignalRefresh("GREEN", null, now)).toBe(false);
  });

  it("15분 넘은 비-GREEN 이나 계산 기록이 없으면 다시 계산", () => {
    expect(needsSignalRefresh("RED", ago(SIGNAL_STALE_MS + 1), now)).toBe(true);
    expect(needsSignalRefresh("RED", ago(SIGNAL_STALE_MS), now)).toBe(false);
    expect(needsSignalRefresh("YELLOW", null, now)).toBe(true);
  });
});

describe("rules", () => {
  it("ETC 는 합치지 않는다", () => {
    expect(canMergeReport("ETC")).toBe(false);
    expect(canMergeReport("NO_PAPER")).toBe(true);
  });

  it("비데 없는 화장실에 비데 고장 제보는 400", () => {
    expect(() => assertReportFitsToilet("BIDET_BROKEN", { hasBidet: false })).toThrow(
      expect.objectContaining({ status: 400 }),
    );
    expect(() => assertReportFitsToilet("BIDET_BROKEN", { hasBidet: true })).not.toThrow();
    expect(() => assertReportFitsToilet("NO_PAPER", { hasBidet: false })).not.toThrow();
  });

  it.each([
    ["RECEIVED", "CHECKING"],
    ["RECEIVED", "RESOLVED"],
    ["CHECKING", "RESOLVED"],
  ] as const)("앞으로 가는 전이 허용 %s → %s", (from, to) => {
    expect(() => assertStatusTransition(from, to)).not.toThrow();
  });

  it.each([
    ["CHECKING", "RECEIVED"],
    ["RESOLVED", "CHECKING"],
    ["CHECKING", "CHECKING"],
    ["RESOLVED", "RESOLVED"],
  ] as const)("되돌리기·같은 상태는 INVALID_STATE %s → %s", (from, to) => {
    expect(() => assertStatusTransition(from, to)).toThrow(
      expect.objectContaining({ status: 400, code: "INVALID_STATE" }),
    );
  });
});

describe("decideResolveVote", () => {
  const base = {
    status: "RECEIVED" as const,
    isReporter: false,
    alreadyVoted: false,
    currentVotes: 0,
  };

  it(`첫 표는 해결 아님, ${RESOLVE_VOTES_REQUIRED}번째 표에서 해결`, () => {
    expect(decideResolveVote(base)).toEqual({ resolve: false });
    expect(decideResolveVote({ ...base, currentVotes: RESOLVE_VOTES_REQUIRED - 1 })).toEqual({
      resolve: true,
    });
  });

  it("이미 해결됐으면 400", () => {
    expect(() => decideResolveVote({ ...base, status: "RESOLVED" })).toThrow(
      expect.objectContaining({ code: "INVALID_STATE" }),
    );
  });

  it("제보한 사람은 403", () => {
    expect(() => decideResolveVote({ ...base, isReporter: true })).toThrow(
      expect.objectContaining({ status: 403 }),
    );
  });

  it("이미 확인했으면 409", () => {
    expect(() => decideResolveVote({ ...base, alreadyVoted: true })).toThrow(
      expect.objectContaining({ status: 409 }),
    );
  });
});

describe("schemas", () => {
  it("ETC 는 내용 필수 (공백만 있어도 거부)", () => {
    expect(createReportSchema.safeParse({ toiletId: 1, type: "ETC" }).success).toBe(false);
    expect(createReportSchema.safeParse({ toiletId: 1, type: "ETC", content: "   " }).success).toBe(
      false,
    );
    expect(
      createReportSchema.safeParse({ toiletId: 1, type: "ETC", content: "문 고장" }).success,
    ).toBe(true);
  });

  it("다른 유형은 내용 없어도 되고, 200자 넘으면 거부", () => {
    expect(createReportSchema.parse({ toiletId: 1, type: "NO_PAPER" }).content).toBeNull();
    expect(
      createReportSchema.safeParse({ toiletId: 1, type: "DIRTY", content: "a".repeat(201) })
        .success,
    ).toBe(false);
  });

  it("status 쿼리: 기본은 열린 제보, 쉼표 구분·중복 제거, 잘못된 값 거부", () => {
    expect(listReportsQuerySchema.parse({}).status).toEqual(["RECEIVED", "CHECKING"]);
    expect(listReportsQuerySchema.parse({ status: "RESOLVED,RESOLVED" }).status).toEqual([
      "RESOLVED",
    ]);
    expect(listReportsQuerySchema.safeParse({ status: "DONE" }).success).toBe(false);
    expect(listReportsQuerySchema.safeParse({ status: "," }).success).toBe(false);
  });
});
