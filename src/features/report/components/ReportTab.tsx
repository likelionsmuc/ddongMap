"use client";

import { useState, type ReactNode } from "react";

import { toiletLabel, type CampusBuilding } from "@/features/map/campus";

import { ReportPanel } from "./ReportPanel";

const selectClass =
  "w-full rounded-lg border border-gray-300 bg-white p-2 text-xs font-bold text-gray-700 focus:border-brand-500 focus:outline-none";

/** 건물·화장실을 고른 뒤 3초 제보 */
export function ReportTab({
  buildings,
  status,
  onReported,
}: {
  buildings: CampusBuilding[];
  status: ReactNode;
  onReported: () => void;
}) {
  const withToilets = buildings.filter((b) => b.toilets.length > 0);
  const [buildingId, setBuildingId] = useState<number | null>(null);
  const [toiletId, setToiletId] = useState<number | null>(null);

  // 처음엔 가장 가까운(또는 첫) 건물의 첫 화장실
  const building = withToilets.find((b) => b.id === buildingId) ?? withToilets[0] ?? null;
  const toilet = building?.toilets.find((t) => t.id === toiletId) ?? building?.toilets[0] ?? null;

  return (
    <div className="space-y-4 p-4">
      <h2 className="border-b pb-2 text-lg font-bold text-gray-900">📢 실시간 화장실 제보</h2>
      <p className="text-xs text-gray-500">휴지 부재, 고장 등 실시간 상태를 공유해주세요!</p>
      {status}

      {building && toilet ? (
        <>
          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="건물"
              value={building.id}
              onChange={(e) => {
                setBuildingId(Number(e.target.value));
                setToiletId(null);
              }}
              className={selectClass}
            >
              {withToilets.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <select
              aria-label="화장실"
              value={toilet.id}
              onChange={(e) => setToiletId(Number(e.target.value))}
              className={selectClass}
            >
              {building.toilets.map((t) => (
                <option key={t.id} value={t.id}>
                  {toiletLabel(t)}
                </option>
              ))}
            </select>
          </div>
          <ReportPanel key={toilet.id} toilet={toilet} onReported={onReported} layout="tab" />
        </>
      ) : (
        !status && (
          <p className="py-6 text-center text-xs text-gray-400">제보할 수 있는 화장실이 없어요.</p>
        )
      )}
    </div>
  );
}
