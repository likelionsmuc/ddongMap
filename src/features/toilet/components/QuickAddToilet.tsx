"use client";

import { MapPin, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { ToiletGender } from "@/db/schema";
import { AuthGate } from "@/features/auth/components/AuthGate";
import { useAction } from "@/features/auth/components/useAction";
import { floorLabel, GENDER_LABEL, type CampusBuilding } from "@/features/map/campus";

import { requestToilet } from "../actions";
import {
  EMPTY_FLOOR,
  FloorInput,
  GenderButtons,
  toFloor,
  type FloorInputValue,
} from "./ToiletFields";

type Props = {
  building: Pick<CampusBuilding, "id" | "name" | "latitude" | "longitude">;
  /** 처음부터 펼쳐 둘지 (화장실이 하나도 없는 건물) */
  defaultOpen?: boolean;
  onAdded: (toiletId: number) => void;
  /** 지도에서 위치까지 찍어 등록하는 전체 화면으로 */
  onFullRegister: () => void;
};

/**
 * 이미 지도에 있는 건물에 층·구분만 골라 화장실을 더한다.
 * 위치는 건물 위치를 그대로 쓴다 (같은 건물 안이라 지도 핀은 어차피 건물 하나로 보인다).
 */
export function QuickAddToilet({ defaultOpen = false, ...props }: Props) {
  const [open, setOpen] = useState(defaultOpen);
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="border-brand-300 text-brand-700 hover:bg-brand-50 flex w-full items-center justify-center gap-1 rounded-xl border border-dashed py-2.5 text-xs font-bold transition"
      >
        <Plus size={13} /> 이 건물에 다른 층·성별 화장실 추가
      </button>
    );
  }
  return (
    <div className="border-brand-100 bg-brand-50/40 space-y-3 rounded-xl border p-3">
      <p className="text-brand-900 text-xs font-bold">{props.building.name}에 화장실 추가</p>
      <AuthGate reason="로그인하면 화장실을 추가할 수 있어요.">
        <QuickAddForm {...props} onCancel={defaultOpen ? null : () => setOpen(false)} />
      </AuthGate>
    </div>
  );
}

function QuickAddForm({
  building,
  onAdded,
  onFullRegister,
  onCancel,
}: Omit<Props, "defaultOpen"> & { onCancel: (() => void) | null }) {
  const [floorInput, setFloorInput] = useState<FloorInputValue>(EMPTY_FLOOR);
  const [gender, setGender] = useState<ToiletGender | null>(null);
  const [added, setAdded] = useState<string | null>(null);
  const { run, pending, error } = useAction();
  const floor = toFloor(floorInput);
  const missing = !floor ? "층을 적어 주세요" : !gender ? "구분을 골라 주세요" : null;
  const what = floor && gender ? `${floorLabel(floor)} ${GENDER_LABEL[gender]}` : "";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!floor || !gender) return;
    run(
      () =>
        requestToilet({
          buildingId: building.id,
          floor,
          gender,
          latitude: building.latitude,
          longitude: building.longitude,
        }),
      ({ id }) => {
        // 이어서 다른 층도 바로 넣을 수 있게 칸을 비운다
        setAdded(what);
        setFloorInput(EMPTY_FLOOR);
        setGender(null);
        onAdded(id);
      },
    );
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1">
        <label
          htmlFor={`quick-floor-${building.id}`}
          className="text-[11px] font-bold text-gray-700"
        >
          몇 층인가요?
        </label>
        <FloorInput id={`quick-floor-${building.id}`} value={floorInput} onChange={setFloorInput} />
      </div>
      <div className="space-y-1">
        <span className="text-[11px] font-bold text-gray-700">구분</span>
        <GenderButtons value={gender} onChange={setGender} />
      </div>

      {added && !error && (
        <p className="text-xs font-bold text-emerald-700">{added} 화장실을 추가했어요.</p>
      )}
      {error && <p className="text-xs text-rose-600">{error}</p>}
      <div className="flex gap-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-gray-600"
          >
            닫기
          </button>
        )}
        <button
          type="submit"
          disabled={pending || missing !== null}
          className="bg-brand-600 hover:bg-brand-700 flex-1 rounded-lg py-2 text-xs font-bold text-white transition disabled:opacity-50"
        >
          {pending ? "추가하는 중…" : (missing ?? `${what} 화장실 추가`)}
        </button>
      </div>
      <button
        type="button"
        onClick={onFullRegister}
        className="flex items-center gap-1 text-[11px] text-gray-500 underline"
      >
        <MapPin size={11} /> 위치·편의 정보까지 자세히 등록하기
      </button>
    </form>
  );
}
