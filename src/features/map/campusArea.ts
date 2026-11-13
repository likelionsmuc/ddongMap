import type { LatLng } from "./geo";

/**
 * 지도·등록 화면의 기본 위치 (상명대학교 천안캠퍼스). 클라이언트·서버 공용.
 * 등록은 어디서나 할 수 있고, 내 위치를 모를 때 처음 보여줄 곳일 뿐이다.
 */
export const CAMPUS_CENTER: LatLng = { latitude: 36.833677, longitude: 127.178327 };

/** 찍은 위치에서 이 거리 안의 건물은 "이 건물인가요?" 하고 먼저 보여준다 */
export const NEARBY_BUILDING_M = 80;
