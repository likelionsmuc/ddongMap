"use client";

import type { SupplyStatus } from "@/db/schema";
import { SIGNAL_LABEL } from "@/features/map/campus";
import { useApi, type Jsonify } from "@/lib/clientApi";

import type { ToiletDetail } from "../detail";

const SUPPLY_LABEL: Record<SupplyStatus, string> = {
  AVAILABLE: "있음",
  EMPTY: "없음",
  UNKNOWN: "확인 필요",
};

const SUPPLY_COLOR: Record<SupplyStatus, string> = {
  AVAILABLE: "text-emerald-600",
  EMPTY: "text-rose-600",
  UNKNOWN: "text-gray-400",
};

/** 화장실 한 곳의 실시간 상태 (신호등 + 비품) */
export function ToiletStatus({ toiletId }: { toiletId: number }) {
  const { data, error } = useApi<Jsonify<ToiletDetail>>(`/api/toilets/${toiletId}`);
  if (error) return <p className="text-[11px] text-rose-500">{error.message}</p>;
  if (!data) return <p className="text-[11px] text-gray-400">상태 불러오는 중…</p>;

  const { signal, supplies } = data;
  const bidet = supplies.bidet.hasBidet
    ? supplies.bidet.working === null
      ? "확인 필요"
      : supplies.bidet.working
        ? "작동"
        : "고장"
    : "없음";

  return (
    <div className="space-y-2 rounded-xl border border-gray-200 bg-gray-50 p-3">
      <div className="flex items-center justify-between">
        <span className="font-bold text-gray-800">{SIGNAL_LABEL[signal.level]}</span>
        <span className="text-[11px] text-gray-500">
          {signal.openReportCount > 0 ? `처리 중인 제보 ${signal.openReportCount}건` : "제보 없음"}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
        <Supply label="🧻 휴지" value={SUPPLY_LABEL[supplies.paper.status]}>
          {SUPPLY_COLOR[supplies.paper.status]}
        </Supply>
        <Supply label="🧼 비누" value={SUPPLY_LABEL[supplies.soap.status]}>
          {SUPPLY_COLOR[supplies.soap.status]}
        </Supply>
        <Supply label="🚿 비데" value={bidet}>
          {bidet === "고장" ? "text-rose-600" : "text-gray-700"}
        </Supply>
      </div>
      {(data.locationNote || data.stallCount) && (
        <p className="text-[11px] text-gray-500">
          {[data.locationNote, data.stallCount && `${data.stallCount}칸`]
            .filter(Boolean)
            .join(" • ")}
        </p>
      )}
    </div>
  );
}

function Supply({ label, value, children }: { label: string; value: string; children: string }) {
  return (
    <div className="rounded-lg bg-white py-1.5">
      <p className="text-gray-500">{label}</p>
      <p className={`font-bold ${children}`}>{value}</p>
    </div>
  );
}
