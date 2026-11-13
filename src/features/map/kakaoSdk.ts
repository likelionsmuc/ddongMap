/**
 * 카카오맵 JavaScript SDK 중 우리가 쓰는 부분만 타입을 적는다 (클라이언트 전용으로 쓰이지만 타입만 있는 파일).
 * 지도 화면(KakaoMap)과 등록 화면의 위치 고르기(LocationPicker)가 함께 쓴다.
 */
export type KakaoLatLng = { getLat(): number; getLng(): number };
export type KakaoMapInstance = {
  setBounds(bounds: KakaoLatLngBounds): void;
  setCenter(latLng: KakaoLatLng): void;
  getCenter(): KakaoLatLng;
  relayout(): void;
};
export type KakaoLatLngBounds = { extend(latLng: KakaoLatLng): void };
export type KakaoOverlay = { setMap(map: KakaoMapInstance | null): void };
export type KakaoMaps = {
  load(callback: () => void): void;
  LatLng: new (lat: number, lng: number) => KakaoLatLng;
  LatLngBounds: new () => KakaoLatLngBounds;
  Map: new (
    container: HTMLElement,
    options: { center: KakaoLatLng; level: number },
  ) => KakaoMapInstance;
  CustomOverlay: new (options: {
    position: KakaoLatLng;
    content: HTMLElement;
    xAnchor?: number;
    yAnchor?: number;
    clickable?: boolean;
    zIndex?: number;
  }) => KakaoOverlay;
  event: {
    addListener(target: KakaoMapInstance, type: "idle", handler: () => void): void;
    removeListener(target: KakaoMapInstance, type: "idle", handler: () => void): void;
  };
};

declare global {
  interface Window {
    kakao?: { maps?: KakaoMaps };
  }
}

/** next/script 가 같은 src 는 한 번만 받으므로 두 화면이 같은 주소를 써야 한다 */
export const kakaoSdkUrl = (appKey: string) =>
  `https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false`;
