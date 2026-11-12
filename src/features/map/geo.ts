const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;

export type LatLng = { latitude: number; longitude: number };

/** 두 지점 사이 직선 거리 (m, 하버사인 공식). TiDB 에 GIS 함수가 없어서 앱에서 계산한다. */
export function haversineMeters(a: LatLng, b: LatLng): number {
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 중심에서 radiusM 안을 모두 덮는 위경도 사각형 (DB 인덱스로 후보를 먼저 줄이는 용도) */
export function boundingBox(center: LatLng, radiusM: number) {
  const dLat = (radiusM / EARTH_RADIUS_M) * (180 / Math.PI);
  // 극지방에서 cos → 0 으로 폭이 무한대가 되는 것 방지
  const cosLat = Math.max(Math.cos(toRad(center.latitude)), 0.01);
  const dLng = dLat / cosLat;
  return {
    swLat: Math.max(center.latitude - dLat, -90),
    neLat: Math.min(center.latitude + dLat, 90),
    swLng: Math.max(center.longitude - dLng, -180),
    neLng: Math.min(center.longitude + dLng, 180),
  };
}

/** 후보를 거리순으로 정렬해 maxM 안에서 limit 개만. 거리가 같으면 id 오름차순 */
export function rankByDistance<T extends LatLng & { id: number }>(
  candidates: T[],
  origin: LatLng,
  limit: number,
  maxM: number,
): (T & { distanceM: number })[] {
  return candidates
    .map((c) => ({ ...c, distanceM: Math.round(haversineMeters(origin, c)) }))
    .filter((c) => c.distanceM <= maxM)
    .sort((a, b) => a.distanceM - b.distanceM || a.id - b.id)
    .slice(0, limit);
}
