import { MapPin } from "lucide-react";
import type { CSSProperties } from "react";

import { formatRating, getRatingColor, type CampusBuilding } from "../campus";

/** 지도 위 건물 핀: 이름 + 별점 배지 + 핀 아이콘 */
export function BuildingPin({
  building,
  onSelect,
  className = "",
  style,
}: {
  building: CampusBuilding;
  onSelect: (building: CampusBuilding) => void;
  className?: string;
  style?: CSSProperties;
}) {
  const color = getRatingColor(building.rating);
  return (
    <button
      type="button"
      onClick={() => onSelect(building)}
      className={`group z-10 flex flex-col items-center transition-transform hover:scale-110 ${className}`}
      style={style}
    >
      <div className="mb-0.5 flex items-center gap-1 rounded-md border border-gray-200 bg-white/95 px-2 py-0.5 text-[10px] font-bold whitespace-nowrap text-gray-800 shadow-md">
        <span>{building.name.replace("상명대 ", "")}</span>
        <span className={`rounded px-1 text-[9px] font-extrabold text-white ${color.bg}`}>
          {formatRating(building.rating)}★
        </span>
      </div>
      <div className={`rounded-full p-1.5 text-white shadow-lg ${color.bg}`}>
        <MapPin size={16} />
      </div>
    </button>
  );
}

/** 내 위치 점 */
export function HereDot() {
  return (
    <div className="pointer-events-none relative flex items-center justify-center">
      <div className="bg-brand-500/30 absolute h-6 w-6 animate-ping rounded-full" />
      <div className="bg-brand-600 relative z-10 h-4 w-4 rounded-full border-2 border-white shadow-md" />
    </div>
  );
}
