import { formatRating, type CampusBuilding } from "@/features/map/campus";
import type { ReactNode } from "react";

/** 건물별 별점 모음. 리뷰 작성은 건물 상세(리뷰/정보)에서 한다 */
export function ReviewTab({
  buildings,
  status,
  onWrite,
}: {
  buildings: CampusBuilding[];
  /** 불러오는 중·오류·빈 목록 안내 */
  status: ReactNode;
  onWrite: (building: CampusBuilding) => void;
}) {
  return (
    <div className="space-y-4 p-4">
      <h2 className="border-b pb-2 text-lg font-bold text-gray-900">⭐ 건물/층별 리뷰</h2>
      {status}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {buildings.map((b) => (
          <div
            key={b.id}
            className="flex flex-col gap-2 rounded-xl border border-gray-200 bg-white p-3 shadow-sm md:p-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-gray-900">{b.name}</h3>
              <span className="text-brand-600 text-xs font-bold">★ {formatRating(b.rating)}</span>
            </div>
            <p className="text-xs text-gray-600">
              {b.rating === null
                ? "아직 리뷰가 없어요. 첫 리뷰를 남겨 주세요!"
                : b.tags.map((t) => `#${t}`).join(" ")}
            </p>
            <button
              type="button"
              onClick={() => onWrite(b)}
              className="text-brand-600 mt-auto self-start text-xs font-bold hover:underline"
            >
              리뷰 작성하기 →
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
