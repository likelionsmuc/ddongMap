"use client";

import { ChevronRight, Plus } from "lucide-react";
import { useState } from "react";

import { publicEnv } from "@/lib/env";

import { formatRating, getRatingColor, type CampusBuilding } from "../campus";
import { KakaoMap } from "./KakaoMap";
import { SchematicMap } from "./SchematicMap";
import type { CampusState } from "./useCampus";

export function MapTab({
  state,
  buildings,
  onSelect,
  onRegister,
}: {
  state: CampusState;
  /** 검색어로 거른 건물 */
  buildings: CampusBuilding[];
  onSelect: (building: CampusBuilding) => void;
  onRegister: () => void;
}) {
  const [kakaoFailed, setKakaoFailed] = useState(false);
  const showKakao = publicEnv.kakaoMapKey !== "" && !kakaoFailed;

  return (
    // 휴대폰: 위 지도 + 아래 목록 / 넓은 화면: 왼쪽 목록 + 오른쪽 큰 지도
    <div className="flex h-full flex-col md:flex-row-reverse">
      {/* isolate: 카카오맵 내부 z-index 가 헤더·시트 위로 올라오지 않게 가둔다 */}
      <div className="relative isolate flex h-[45%] shrink-0 items-center justify-center overflow-hidden border-b border-gray-300 bg-slate-200 md:h-full md:flex-1 md:border-b-0">
        {showKakao ? (
          <KakaoMap
            appKey={publicEnv.kakaoMapKey}
            campus={buildings}
            here={state.here}
            onSelect={onSelect}
            onFail={() => setKakaoFailed(true)}
          />
        ) : (
          <SchematicMap campus={buildings} here={state.here} onSelect={onSelect} />
        )}

        <div className="absolute right-2 bottom-2 z-20 rounded border bg-white/90 px-2 py-1 text-[10px] text-gray-600 shadow backdrop-blur">
          🟢 4.0↑ 쾌적 | 🟡 3.0↑ 보통 | 🔴 3.0↓ 별로
        </div>
      </div>

      {/* 건물 목록 */}
      <div className="flex min-h-0 flex-1 flex-col bg-gray-50 md:w-[380px] md:flex-none md:border-r md:border-gray-200 lg:w-[420px]">
        <div className="flex shrink-0 items-center justify-between border-b bg-white p-3">
          <h2 className="flex items-center gap-1 text-sm font-bold text-gray-800">
            🏢 캠퍼스 화장실 목록{" "}
            <span className="text-brand-600 font-bold">({buildings.length})</span>
          </h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-400">
              {state.here ? "거리순 정렬" : "이름순 정렬"}
            </span>
            <button
              type="button"
              onClick={onRegister}
              className="bg-brand-50 text-brand-600 hover:bg-brand-100 flex items-center gap-0.5 rounded-full px-2 py-1 text-[11px] font-bold"
            >
              <Plus size={12} /> 등록
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
          <ListStatus state={state} empty={buildings.length === 0} />
          {buildings.map((b) => {
            const color = getRatingColor(b.rating);
            return (
              <button
                type="button"
                key={b.id}
                onClick={() => onSelect(b)}
                className="hover:border-brand-400 flex w-full cursor-pointer items-center justify-between rounded-xl border border-gray-200 bg-white p-3 text-left shadow-sm transition"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-gray-900">{b.name}</h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold text-white ${color.bg}`}
                    >
                      {formatRating(b.rating)} ★
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">
                    {b.distanceM !== null && `${b.distanceM}m • `}상태:{" "}
                    <span className={`font-semibold ${color.text}`}>{color.label}</span>
                  </p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {b.tags.map((tag) => (
                      <span
                        key={tag}
                        className="bg-brand-50 text-brand-700 rounded px-1.5 py-0.5 text-[10px] font-medium"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
                <ChevronRight size={18} className="shrink-0 text-gray-400" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** 불러오는 중 / 오류 / 빈 목록 안내 (목록이 있으면 아무것도 안 그림) */
export function ListStatus({ state, empty }: { state: CampusState; empty: boolean }) {
  if (state.error)
    return <p className="py-6 text-center text-xs text-rose-500">{state.error.message}</p>;
  if (!empty) return null;
  return (
    <p className="py-6 text-center text-xs text-gray-400">
      {state.loading ? "불러오는 중…" : "표시할 건물이 없어요."}
    </p>
  );
}
