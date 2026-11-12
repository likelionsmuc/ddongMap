import { describe, expect, it } from "vitest";

import { averageRating, effectiveSupplyStatus, SUPPLY_STALE_MS } from "../toilet/supplies";
import { boundingBox, haversineMeters, rankByDistance } from "./geo";

const 본관 = { latitude: 37.6024, longitude: 126.9551 };

describe("haversineMeters", () => {
  it("같은 지점은 0", () => {
    expect(haversineMeters(본관, 본관)).toBe(0);
  });

  it("위도 0.001도 ≈ 111m", () => {
    const d = haversineMeters(본관, { ...본관, latitude: 본관.latitude + 0.001 });
    expect(d).toBeGreaterThan(110);
    expect(d).toBeLessThan(112);
  });

  it("대칭이다", () => {
    const other = { latitude: 37.61, longitude: 126.96 };
    expect(haversineMeters(본관, other)).toBeCloseTo(haversineMeters(other, 본관), 6);
  });
});

describe("boundingBox", () => {
  it("사각형 모서리 근처도 반경 밖이 아니면 포함된다", () => {
    const box = boundingBox(본관, 2000);
    const north = { ...본관, latitude: 본관.latitude + 0.0179 }; // 약 1990m
    expect(north.latitude).toBeLessThanOrEqual(box.neLat);
    expect(haversineMeters(본관, north)).toBeLessThan(2000);
  });

  it("극지방·날짜변경선에서도 범위를 넘지 않는다", () => {
    const box = boundingBox({ latitude: 89.99, longitude: 179.99 }, 5000);
    expect(box.neLat).toBeLessThanOrEqual(90);
    expect(box.neLng).toBeLessThanOrEqual(180);
    expect(box.swLng).toBeGreaterThanOrEqual(-180);
  });
});

describe("rankByDistance", () => {
  const near = { id: 3, ...본관, latitude: 본관.latitude + 0.0005 };
  const far = { id: 1, ...본관, latitude: 본관.latitude + 0.01 };
  const tooFar = { id: 2, ...본관, latitude: 본관.latitude + 0.05 };
  const sameAsNear = { ...near, id: 2 };

  it("가까운 순 + 반경 밖 제외 + limit", () => {
    const ranked = rankByDistance([far, tooFar, near], 본관, 10, 2000);
    expect(ranked.map((r) => r.id)).toEqual([3, 1]);
    expect(ranked[0].distanceM).toBe(56);
    expect(rankByDistance([far, near], 본관, 1, 2000).map((r) => r.id)).toEqual([3]);
  });

  it("거리가 같으면 id 오름차순", () => {
    expect(rankByDistance([near, sameAsNear], 본관, 10, 2000).map((r) => r.id)).toEqual([2, 3]);
  });

  it("후보가 없으면 빈 배열", () => {
    expect(rankByDistance([], 본관, 10, 2000)).toEqual([]);
  });
});

describe("effectiveSupplyStatus", () => {
  const now = new Date("2026-11-12T12:00:00Z");

  it("한 번도 확인 안 했으면 UNKNOWN", () => {
    expect(effectiveSupplyStatus("AVAILABLE", null, now)).toBe("UNKNOWN");
  });

  it("6시간 이내면 그대로, 넘으면 UNKNOWN", () => {
    const justIn = new Date(now.getTime() - SUPPLY_STALE_MS);
    const justOut = new Date(now.getTime() - SUPPLY_STALE_MS - 1);
    expect(effectiveSupplyStatus("EMPTY", justIn, now)).toBe("EMPTY");
    expect(effectiveSupplyStatus("EMPTY", justOut, now)).toBe("UNKNOWN");
  });
});

describe("averageRating", () => {
  it("리뷰가 없으면 null, 있으면 소수 첫째 자리", () => {
    expect(averageRating(0, 0)).toBeNull();
    expect(averageRating(10, 3)).toBe(3.3);
    expect(averageRating(5, 1)).toBe(5);
  });
});
