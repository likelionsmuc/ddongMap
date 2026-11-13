import { useEffect, useMemo, useState } from "react";

import { useApi, useApiAll } from "@/lib/clientApi";

import { buildCampus, toiletQueryBounds, type Building, type Toilet } from "../campus";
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
  // 건물이 여러 지역에 있으면 지역마다 따로 조회한다
  const toiletUrls = useMemo(
    () =>
      buildings.data
        ? toiletQueryBounds(buildings.data).map(
            (bounds) =>
              `/api/toilets?${new URLSearchParams(
                Object.entries(bounds).map(([k, v]) => [k, v.toFixed(6)]),
              )}`,
          )
        : null,
    [buildings.data],
  );
  const toilets = useApiAll<Toilet>(toiletUrls);
  const here = useHere();

  const campus = useMemo(() => {
    if (!buildings.data) return [];
    // 지역 영역 가장자리가 겹치면 같은 화장실이 두 번 올 수 있다
    const unique = [...new Map((toilets.data ?? []).map((t) => [t.id, t])).values()];
    return buildCampus(buildings.data, unique, here);
  }, [buildings.data, toilets.data, here]);

  return {
    campus,
    here,
    loading: buildings.loading || toilets.loading,
    error: buildings.error ?? toilets.error,
    /** 리뷰·제보 뒤 별점·신호등을 다시 계산 */
    reloadToilets: toilets.reload,
    /** 화장실 등록으로 건물이 새로 생겼을 수 있을 때 (건물이 늘면 화장실 조회 범위도 바뀐다) */
    reloadAll: () => {
      buildings.reload();
      toilets.reload();
    },
  };
}

export type CampusState = ReturnType<typeof useCampus>;
