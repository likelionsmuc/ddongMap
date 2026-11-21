"use client";

import { Filter } from "lucide-react";
import { useState, type ReactNode } from "react";

import { AuthGate } from "@/features/auth/components/AuthGate";
import { useMe } from "@/features/auth/components/MeProvider";
import { floorLabel, type CampusBuilding } from "@/features/map/campus";

import { BoardPosts } from "./BoardPosts";

const GENDER_LABEL = { FEMALE: "여성", MALE: "남성" } as const;

/** 건물 × 층 × 내 성별 익명 게시판 */
export function CommunityTab({
  buildings,
  status,
}: {
  buildings: CampusBuilding[];
  status: ReactNode;
}) {
  const { me } = useMe();
  const withFloors = buildings.filter((b) => b.floors.length > 0);
  const [buildingId, setBuildingId] = useState<number | null>(null);
  const [floor, setFloor] = useState<string | null>(null);

  const building = withFloors.find((b) => b.id === buildingId) ?? withFloors[0] ?? null;
  const currentFloor = building?.floors.find((f) => f === floor) ?? building?.floors[0] ?? null;

  return (
    <div className="flex h-full flex-col space-y-3 p-4">
      <div className="border-b pb-2">
        <h2 className="text-lg font-bold text-gray-900">💬 똥지도 익명 커뮤니티</h2>
        <p className="text-[11px] text-gray-500">
          건물별, 층별, 남녀 화장실 정보를 자유롭게 공유하세요!
        </p>
      </div>
      {status}

      {building && currentFloor ? (
        <>
          <div className="border-brand-100 bg-brand-50/50 space-y-2 rounded-xl border p-2.5 text-xs">
            <div className="text-brand-900 mb-1 flex items-center gap-1 font-bold">
              <Filter size={14} className="text-brand-600" /> 필터 선택
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <select
                aria-label="건물"
                value={building.id}
                onChange={(e) => {
                  setBuildingId(Number(e.target.value));
                  setFloor(null);
                }}
                className="border-brand-200 rounded border bg-white p-1.5 text-[11px] md:p-2 md:text-sm"
              >
                {withFloors.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name.replace("상명대 ", "")}
                  </option>
                ))}
              </select>
              <select
                aria-label="층"
                value={currentFloor}
                onChange={(e) => setFloor(e.target.value)}
                className="border-brand-200 rounded border bg-white p-1.5 text-[11px] md:p-2 md:text-sm"
              >
                {building.floors.map((f) => (
                  <option key={f} value={f}>
                    {floorLabel(f)}
                  </option>
                ))}
              </select>
              {/* 다른 성별 게시판은 볼 수 없어서 고르는 대신 표시만 한다 */}
              <span className="border-brand-200 text-brand-700 flex items-center justify-center rounded border bg-white p-1.5 text-[11px] font-bold md:text-sm">
                {me?.gender ? `${GENDER_LABEL[me.gender]} 게시판` : "성별 게시판"}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto pb-4">
            <AuthGate needGender reason="로그인하면 층별 커뮤니티를 볼 수 있어요.">
              <BoardPosts
                key={`${building.id}:${currentFloor}`}
                buildingId={building.id}
                floor={currentFloor}
                placeholder="익명으로 소식 나누기..."
              />
            </AuthGate>
          </div>
        </>
      ) : (
        !status && (
          <p className="py-6 text-center text-xs text-gray-400">게시판을 열 건물이 없어요.</p>
        )
      )}
    </div>
  );
}
