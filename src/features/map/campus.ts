/**
 * 지도 화면용 계산 (클라이언트·서버 공용, DB 접근 없음).
 * 화면은 "건물" 단위로 보여주지만 API 는 "화장실(건물 × 층 × 성별)" 단위라서 여기서 묶는다.
 */
import type { SignalLevel, ToiletGender } from "@/db/schema";
import type { Jsonify } from "@/lib/clientApi";

import type { ToiletMarker } from "../toilet/queries";
import { haversineMeters, type LatLng } from "./geo";
import type { BuildingSummary } from "./queries";

export type Building = BuildingSummary;
export type Toilet = Jsonify<ToiletMarker>;

export type CampusBuilding = Building & {
  /** 층 → 성별 순으로 정렬 */
  toilets: Toilet[];
  rating: number | null;
  /** 내 위치를 모르면 null */
  distanceM: number | null;
  /** 건물 안에서 가장 나쁜 신호등 */
  signal: SignalLevel;
  tags: string[];
};

const SIGNAL_ORDER: SignalLevel[] = ["GREEN", "YELLOW", "ORANGE", "RED"];
const GENDER_ORDER: ToiletGender[] = ["FEMALE", "MALE", "ACCESSIBLE"];

/** "B2" → -2, "3" → 3 (지하가 먼저 오도록) */
export const floorRank = (floor: string | null) =>
  floor === null
    ? Number.MAX_SAFE_INTEGER
    : floor.startsWith("B")
      ? -Number(floor.slice(1))
      : Number(floor);

export function sortToilets(toilets: Toilet[]): Toilet[] {
  return [...toilets].sort(
    (a, b) =>
      floorRank(a.floor) - floorRank(b.floor) ||
      GENDER_ORDER.indexOf(a.gender!) - GENDER_ORDER.indexOf(b.gender!) ||
      a.id - b.id,
  );
}

/** 마커 응답에는 리뷰 수가 없어서 화장실별 평균을 다시 평균 낸다 (리뷰 없는 화장실은 제외) */
export function averageRating(toilets: Toilet[]): number | null {
  const rated = toilets.map((t) => t.rating).filter((r): r is number => r !== null);
  if (rated.length === 0) return null;
  return Math.round((rated.reduce((s, r) => s + r, 0) / rated.length) * 10) / 10;
}

export function worstSignal(toilets: Toilet[]): SignalLevel {
  return toilets.reduce<SignalLevel>(
    (worst, t) => (SIGNAL_ORDER.indexOf(t.signal) > SIGNAL_ORDER.indexOf(worst) ? t.signal : worst),
    "GREEN",
  );
}

export function buildingTags(toilets: Toilet[]): string[] {
  if (toilets.length === 0) return ["화장실 정보 없음"];
  const tags = [`화장실 ${toilets.length}곳`];
  if (toilets.some((t) => t.hasBidet)) tags.push("비데");
  if (toilets.some((t) => t.gender === "ACCESSIBLE")) tags.push("장애인화장실");
  if (toilets.some((t) => t.paper === "EMPTY")) tags.push("휴지없음");
  else if (toilets.some((t) => t.paper === "AVAILABLE")) tags.push("휴지있음");
  if (SIGNAL_ORDER.indexOf(worstSignal(toilets)) >= SIGNAL_ORDER.indexOf("ORANGE"))
    tags.push("제보많음");
  return tags;
}

export function buildCampus(
  buildings: Building[],
  toilets: Toilet[],
  here: LatLng | null,
): CampusBuilding[] {
  const byBuilding = new Map<number, Toilet[]>();
  for (const t of toilets) {
    if (t.buildingId === null) continue;
    byBuilding.set(t.buildingId, [...(byBuilding.get(t.buildingId) ?? []), t]);
  }
  const campus = buildings.map((b) => {
    const list = sortToilets(byBuilding.get(b.id) ?? []);
    return {
      ...b,
      toilets: list,
      rating: averageRating(list),
      distanceM: here ? Math.round(haversineMeters(here, b)) : null,
      signal: worstSignal(list),
      tags: buildingTags(list),
    };
  });
  // 위치를 모르면 API 순서(이름순) 그대로
  return here ? campus.sort((a, b) => a.distanceM! - b.distanceM! || a.id - b.id) : campus;
}

/** 건물 전체를 덮는 조회 영역. API 제한(0.5도)을 넘지 않게 가운데 기준으로 자른다 */
export function campusBounds(buildings: LatLng[], marginDeg = 0.003, maxSpanDeg = 0.5) {
  if (buildings.length === 0) return null;
  const lats = buildings.map((b) => b.latitude);
  const lngs = buildings.map((b) => b.longitude);
  const clamp = (min: number, max: number) => {
    const center = (min + max) / 2;
    const half = Math.min((max - min) / 2 + marginDeg, maxSpanDeg / 2);
    return [center - half, center + half] as const;
  };
  const [swLat, neLat] = clamp(Math.min(...lats), Math.max(...lats));
  const [swLng, neLng] = clamp(Math.min(...lngs), Math.max(...lngs));
  return { swLat, swLng, neLat, neLng };
}

/**
 * 화장실 조회 영역 목록. 건물이 여러 지역(예: 천안·서울)에 흩어지면 한 영역이 API 제한(0.5도)을
 * 넘으므로, 제한 안에 들어오는 건물끼리 묶어 영역을 나눈다. 건물이 없으면 빈 목록.
 */
export function toiletQueryBounds(buildings: LatLng[], marginDeg = 0.003, maxSpanDeg = 0.5) {
  const limit = maxSpanDeg - 2 * marginDeg;
  const groups: { swLat: number; neLat: number; swLng: number; neLng: number }[] = [];
  for (const { latitude: lat, longitude: lng } of buildings) {
    const fits = (g: (typeof groups)[number]) =>
      Math.max(g.neLat, lat) - Math.min(g.swLat, lat) <= limit &&
      Math.max(g.neLng, lng) - Math.min(g.swLng, lng) <= limit;
    const group = groups.find(fits);
    if (group) {
      group.swLat = Math.min(group.swLat, lat);
      group.neLat = Math.max(group.neLat, lat);
      group.swLng = Math.min(group.swLng, lng);
      group.neLng = Math.max(group.neLng, lng);
    } else {
      groups.push({ swLat: lat, neLat: lat, swLng: lng, neLng: lng });
    }
  }
  return groups.map((g) => ({
    swLat: g.swLat - marginDeg,
    swLng: g.swLng - marginDeg,
    neLat: g.neLat + marginDeg,
    neLng: g.neLng + marginDeg,
  }));
}

/** 카카오맵 키가 없을 때 쓰는 약도: 위경도를 화면 비율(15%~85%)로 바꾼다. 북쪽이 위 */
export function projectToBox(buildings: (LatLng & { id: number })[]) {
  // 약도는 API 제한과 상관없이 모든 건물이 화면 안에 들어와야 한다
  const bounds = campusBounds(buildings, 0, Infinity);
  // 부동소수 오차(14.99999…%)가 스타일에 그대로 찍히지 않게 소수 둘째 자리까지
  const percent = (value: number) => `${Math.round(value * 100) / 100}%`;
  const place = (value: number, min: number, max: number) =>
    max - min < 1e-9 ? 50 : 15 + ((value - min) / (max - min)) * 70;
  return new Map(
    buildings.map((b) => [
      b.id,
      {
        top: percent(100 - place(b.latitude, bounds!.swLat, bounds!.neLat)),
        left: percent(place(b.longitude, bounds!.swLng, bounds!.neLng)),
      },
    ]),
  );
}

// ── 화면 표기 ──────────────────────────────────────────────

export function getRatingColor(rating: number | null) {
  if (rating === null)
    return {
      bg: "bg-gray-400",
      text: "text-gray-500",
      border: "border-gray-400",
      label: "⚪ 리뷰 없음",
    };
  if (rating >= 4.0)
    return {
      bg: "bg-emerald-500",
      text: "text-emerald-600",
      border: "border-emerald-500",
      label: "🟢 좋음",
    };
  if (rating >= 3.0)
    return {
      bg: "bg-amber-500",
      text: "text-amber-600",
      border: "border-amber-500",
      label: "🟡 보통",
    };
  return { bg: "bg-rose-500", text: "text-rose-600", border: "border-rose-500", label: "🔴 별로" };
}

export const SIGNAL_LABEL: Record<SignalLevel, string> = {
  GREEN: "🟢 양호",
  YELLOW: "🟡 주의",
  ORANGE: "🟠 불편",
  RED: "🔴 위험",
};

export const GENDER_LABEL: Record<ToiletGender, string> = {
  FEMALE: "여자",
  MALE: "남자",
  ACCESSIBLE: "장애인",
};

/** "B1" → "지하 1층", "2" → "2층" */
export const floorLabel = (floor: string | null) =>
  floor === null
    ? "층 정보 없음"
    : floor.startsWith("B")
      ? `지하 ${floor.slice(1)}층`
      : `${floor}층`;

export const toiletLabel = (t: Pick<Toilet, "floor" | "gender">) =>
  `${floorLabel(t.floor)} ${t.gender ? GENDER_LABEL[t.gender] : ""}`.trim();

export const formatRating = (rating: number | null) => (rating === null ? "-" : rating.toFixed(1));
