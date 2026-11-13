import { useEffect, useMemo, useState } from "react";

import { useApi } from "@/lib/clientApi";

import { buildCampus, campusBounds, type Building, type Toilet } from "../campus";
import type { LatLng } from "../geo";

/** 내 위치. 권한을 거부하거나 지원하지 않으면 null (거리 대신 이름순으로 보여준다) */
function useHere() {
  const [here, setHere] = useState<LatLng | null>(null);
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => setHere({ latitude: coords.latitude, longitude: coords.longitude }),
      () => {},
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }, []);
  return here;
}

/** 캠퍼스 건물 + 건물 안 화장실을 한 번에 불러와 건물 단위로 묶는다 */
export function useCampus() {
  const buildings = useApi<Building[]>("/api/buildings");
  const bounds = buildings.data ? campusBounds(buildings.data) : null;
  const toilets = useApi<Toilet[]>(
    bounds
      ? `/api/toilets?${new URLSearchParams(
          Object.entries(bounds).map(([k, v]) => [k, v.toFixed(6)]),
        )}`
      : null,
  );
  const here = useHere();

  const campus = useMemo(
    () => (buildings.data ? buildCampus(buildings.data, toilets.data ?? [], here) : []),
    [buildings.data, toilets.data, here],
  );

  return {
    campus,
    here,
    loading: buildings.loading || toilets.loading,
    error: buildings.error ?? toilets.error,
    /** 리뷰·제보 뒤 별점·신호등을 다시 계산 */
    reloadToilets: toilets.reload,
  };
}

export type CampusState = ReturnType<typeof useCampus>;
