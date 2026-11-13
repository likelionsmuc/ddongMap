"use client";

import { LocateFixed, MapPin } from "lucide-react";
import Script from "next/script";
import { useEffect, useRef, useState } from "react";

import type { LatLng } from "../geo";
import { kakaoSdkUrl, type KakaoMapInstance, type KakaoMaps } from "../kakaoSdk";

type Labelled = LatLng & { id: number; name: string };

/**
 * 배달 앱처럼 가운데 핀은 고정하고 지도를 끌어서 위치를 맞춘다.
 * (핀을 직접 끄는 방식은 손가락에 핀이 가려 실내 화장실처럼 좁은 곳을 맞추기 어렵다)
 * 지도가 멈출 때마다 가운데 좌표를 onMove 로 알린다.
 */
export function LocationPicker({
  appKey,
  start,
  buildings,
  onMove,
  onFail,
}: {
  appKey: string;
  /** 처음 보여줄 위치 (처음 한 번만 쓴다) */
  start: LatLng;
  /** 이미 등록된 건물 이름을 지도 위에 띄워 어느 건물인지 알아보기 쉽게 한다 */
  buildings: Labelled[];
  onMove: (point: LatLng) => void;
  onFail: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<{ kakao: KakaoMaps; instance: KakaoMapInstance } | null>(null);
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const onMoveRef = useRef(onMove);
  const startRef = useRef(start);

  useEffect(() => {
    onMoveRef.current = onMove;
  });

  const handleReady = () => {
    const kakao = window.kakao?.maps;
    if (!kakao) return onFail();
    kakao.load(() => {
      if (!containerRef.current) return;
      const { latitude, longitude } = startRef.current;
      setMap({
        kakao,
        // 레벨 2 ≈ 화면 폭 100m 남짓: 건물 안쪽 위치까지 맞출 수 있는 정도
        instance: new kakao.Map(containerRef.current, {
          center: new kakao.LatLng(latitude, longitude),
          level: 2,
        }),
      });
    });
  };

  useEffect(() => {
    if (!map) return;
    const { kakao, instance } = map;
    const report = () => {
      const c = instance.getCenter();
      onMoveRef.current({ latitude: c.getLat(), longitude: c.getLng() });
    };
    kakao.event.addListener(instance, "idle", report);
    return () => kakao.event.removeListener(instance, "idle", report);
  }, [map]);

  useEffect(() => {
    if (!map) return;
    const overlays = buildings.map((b) => {
      const label = document.createElement("div");
      label.className =
        "rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-bold text-gray-700 shadow";
      label.textContent = b.name;
      const overlay = new map.kakao.CustomOverlay({
        position: new map.kakao.LatLng(b.latitude, b.longitude),
        content: label,
        yAnchor: 0.5,
      });
      overlay.setMap(map.instance);
      return overlay;
    });
    return () => overlays.forEach((o) => o.setMap(null));
  }, [map, buildings]);

  const locate = () => {
    if (!map || !("geolocation" in navigator)) {
      setNotice("이 기기에서는 현재 위치를 쓸 수 없어요.");
      return;
    }
    setLocating(true);
    setNotice(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setLocating(false);
        map.instance.setCenter(new map.kakao.LatLng(coords.latitude, coords.longitude));
        // 실내 GPS 는 수십 m 틀릴 수 있다
        setNotice("실내에서는 위치가 조금 다를 수 있어요. 지도를 끌어서 맞춰 주세요.");
      },
      () => {
        setLocating(false);
        setNotice("위치 권한이 없어요. 지도를 끌어서 위치를 맞춰 주세요.");
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 30_000 },
    );
  };

  return (
    <div className="space-y-1.5">
      <Script src={kakaoSdkUrl(appKey)} onReady={handleReady} onError={onFail} />
      <div className="relative h-60 overflow-hidden rounded-xl border border-gray-200 bg-slate-100">
        <div ref={containerRef} className="absolute inset-0" />
        {/* 핀 끝이 지도 정중앙에 오도록 핀 높이만큼 올린다 */}
        <div className="pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-full text-rose-600 drop-shadow-md">
          <MapPin size={36} fill="currentColor" stroke="white" strokeWidth={1.5} />
        </div>
        <div className="pointer-events-none absolute top-1/2 left-1/2 z-10 h-1.5 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/25" />
        <button
          type="button"
          onClick={locate}
          disabled={!map || locating}
          className="absolute right-2 bottom-2 z-10 flex items-center gap-1 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-gray-700 shadow disabled:opacity-60"
        >
          <LocateFixed size={14} /> {locating ? "찾는 중…" : "내 위치"}
        </button>
      </div>
      <p className="text-[11px] text-gray-500">
        {notice ?? "지도를 끌어서 빨간 핀을 화장실 입구에 맞춰 주세요."}
      </p>
    </div>
  );
}
