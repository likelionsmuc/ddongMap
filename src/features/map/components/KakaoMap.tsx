"use client";

import Script from "next/script";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import type { CampusBuilding } from "../campus";
import type { LatLng } from "../geo";
import { BuildingPin, HereDot } from "./BuildingPin";

// 카카오맵 SDK 중 이 파일에서 쓰는 부분만 타입을 적는다
type KakaoLatLng = object;
type KakaoMapInstance = { setBounds(bounds: KakaoLatLngBounds): void };
type KakaoLatLngBounds = { extend(latLng: KakaoLatLng): void };
type KakaoOverlay = { setMap(map: KakaoMapInstance | null): void };
type KakaoMaps = {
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
};

declare global {
  interface Window {
    kakao?: { maps?: KakaoMaps };
  }
}

/**
 * 카카오맵 위에 건물 핀을 올린다. 핀은 CustomOverlay 의 DOM 에 React 포털로 그려서
 * 약도와 같은 컴포넌트(BuildingPin)를 그대로 쓴다.
 */
export function KakaoMap({
  appKey,
  campus,
  here,
  onSelect,
  onFail,
}: {
  appKey: string;
  campus: CampusBuilding[];
  here: LatLng | null;
  onSelect: (building: CampusBuilding) => void;
  /** 키가 잘못됐거나 도메인이 등록되지 않아 SDK 를 못 쓰는 경우 */
  onFail: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<{ kakao: KakaoMaps; instance: KakaoMapInstance } | null>(null);

  const handleReady = () => {
    const kakao = window.kakao?.maps;
    if (!kakao) return onFail();
    kakao.load(() => {
      if (!containerRef.current) return;
      const center = campus[0] ?? { latitude: 36.8336, longitude: 127.1786 };
      setMap({
        kakao,
        instance: new kakao.Map(containerRef.current, {
          center: new kakao.LatLng(center.latitude, center.longitude),
          level: 3,
        }),
      });
    });
  };

  // 별점이 바뀌어도 핀(오버레이)은 다시 만들지 않도록 위치가 바뀔 때만 새로 만든다
  const placesKey = JSON.stringify(campus.map((b) => [b.id, b.latitude, b.longitude]));
  const pins = useMemo(() => {
    if (!map) return [];
    return (JSON.parse(placesKey) as [number, number, number][]).map(([id, lat, lng]) => ({
      id,
      lat,
      lng,
      element: document.createElement("div"),
    }));
  }, [map, placesKey]);

  useEffect(() => {
    if (!map || pins.length === 0) return;
    const { kakao, instance } = map;
    const bounds = new kakao.LatLngBounds();
    const overlays = pins.map((pin) => {
      const position = new kakao.LatLng(pin.lat, pin.lng);
      bounds.extend(position);
      const overlay = new kakao.CustomOverlay({
        position,
        content: pin.element,
        yAnchor: 1,
        clickable: true,
      });
      overlay.setMap(instance);
      return overlay;
    });
    instance.setBounds(bounds);
    return () => overlays.forEach((o) => o.setMap(null));
  }, [map, pins]);

  const hereElement = useMemo(() => (map ? document.createElement("div") : null), [map]);
  useEffect(() => {
    if (!map || !here || !hereElement) return;
    const overlay = new map.kakao.CustomOverlay({
      position: new map.kakao.LatLng(here.latitude, here.longitude),
      content: hereElement,
      zIndex: 0,
    });
    overlay.setMap(map.instance);
    return () => overlay.setMap(null);
  }, [map, here, hereElement]);

  const byId = new Map(campus.map((b) => [b.id, b]));

  return (
    <>
      <Script
        src={`https://dapi.kakao.com/v2/maps/sdk.js?appkey=${encodeURIComponent(appKey)}&autoload=false`}
        onReady={handleReady}
        onError={onFail}
      />
      <div ref={containerRef} className="absolute inset-0" />
      {pins.map((pin) => {
        const building = byId.get(pin.id);
        return (
          building &&
          createPortal(<BuildingPin building={building} onSelect={onSelect} />, pin.element, pin.id)
        );
      })}
      {here && hereElement && createPortal(<HereDot />, hereElement)}
    </>
  );
}
