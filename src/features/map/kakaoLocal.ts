import "server-only";

import { getAuthEnv } from "@/lib/env";

import type { LatLng } from "./geo";
import { placeSearchQueries, suggestBuildingNames } from "./placeNames";

const KAKAO_LOCAL_HOST = "https://dapi.kakao.com";
/** 장소 검색 반경. 건물 표시점은 건물 가운데 하나라서 큰 건물 끝에서 찍어도 잡히게 한다 */
const SUGGEST_RADIUS_M = 80;
const MAX_SUGGESTIONS = 5;

export type PlaceLookup = {
  roadAddress: string | null;
  lotAddress: string | null;
  /** 가까운 순 건물 이름 추천 (사용자가 고르거나 고쳐 쓴다) */
  suggestions: string[];
};

const EMPTY: PlaceLookup = { roadAddress: null, lotAddress: null, suggestions: [] };

type Coord2AddressResponse = {
  documents?: {
    road_address?: { address_name?: string; building_name?: string } | null;
    address?: { address_name?: string } | null;
  }[];
};
/** distance 는 기준 좌표에서의 거리(m) 문자열 */
type KeywordResponse = { documents?: { place_name?: string; distance?: string }[] };

/**
 * 좌표 → 주소 + 건물 이름 추천 (카카오 로컬 API, REST 키).
 * 캠퍼스처럼 큰 곳은 좌표→주소 변환이 건물마다 같은 이름(학교 이름)으로 나와서,
 * 그 이름으로 주변 장소를 한 번 더 검색해 딸린 건물 이름을 찾는다 (placeNames.ts).
 * 등록을 막을 정도의 정보는 아니므로 실패하면 빈 값을 돌려준다.
 */
export async function lookupPlace(point: LatLng): Promise<PlaceLookup> {
  const key = getAuthEnv()?.KAKAO_REST_API_KEY;
  if (!key) return EMPTY;

  const get = async <T>(path: string, params: Record<string, string>): Promise<T | null> => {
    const url = new URL(path, KAKAO_LOCAL_HOST);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    try {
      const res = await fetch(url, {
        headers: { Authorization: `KakaoAK ${key}` },
        cache: "no-store",
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) {
        console.warn("[kakao-local] 조회 실패", path, res.status, await res.text());
        return null;
      }
      return (await res.json()) as T;
    } catch (error) {
      console.warn("[kakao-local] 조회 실패", path, error);
      return null;
    }
  };

  const x = String(point.longitude);
  const y = String(point.latitude);
  const address = await get<Coord2AddressResponse>("/v2/local/geo/coord2address.json", { x, y });
  const doc = address?.documents?.[0];
  const buildingName = doc?.road_address?.building_name?.trim() || null;

  // 검색어 없이는 주변 장소를 찾을 수 없어서 building_name 이 있을 때만 검색한다
  const results = await Promise.all(
    placeSearchQueries(buildingName).map((query) =>
      get<KeywordResponse>("/v2/local/search/keyword.json", {
        query,
        x,
        y,
        radius: String(SUGGEST_RADIUS_M),
        sort: "distance",
        size: "15",
      }),
    ),
  );
  const placeNames = results
    .flatMap((r) => r?.documents ?? [])
    // 검색어 두 개의 결과를 합치므로 거리순을 다시 맞춘다
    .sort((a, b) => Number(a.distance ?? Infinity) - Number(b.distance ?? Infinity))
    .map((p) => p.place_name)
    .filter((n): n is string => !!n);

  return {
    roadAddress: doc?.road_address?.address_name ?? null,
    lotAddress: doc?.address?.address_name ?? null,
    suggestions: suggestBuildingNames(buildingName, placeNames, MAX_SUGGESTIONS),
  };
}
