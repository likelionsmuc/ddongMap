"use client";

import type { ToiletGender } from "@/db/schema";
import { floorLabel } from "@/features/map/campus";

/** 등록 화면과 건물 상세의 "화장실 추가" 가 함께 쓰는 입력 칸 */

export type FloorInputValue = { number: string; basement: boolean };
export const EMPTY_FLOOR: FloorInputValue = { number: "", basement: false };

/** 숫자 + 지하 여부 → "B2" / "3". 범위를 벗어나면 null (서버 floorSchema 와 같은 범위) */
export function toFloor({ number, basement }: FloorInputValue): string | null {
  if (!/^\d{1,2}$/.test(number)) return null;
  const n = Number(number);
  if (n < 1 || (basement && n > 9)) return null;
  return basement ? `B${n}` : String(n);
}

const inputClass =
  "w-24 rounded-lg border border-gray-300 p-2 text-sm focus:border-brand-500 focus:outline-none";

export function FloorInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: FloorInputValue;
  onChange: (value: FloorInputValue) => void;
}) {
  const floor = toFloor(value);
  return (
    <div>
      <div className="flex items-center gap-2">
        <label className="flex shrink-0 items-center gap-1 rounded-lg border border-gray-300 px-2 py-2 text-xs font-bold text-gray-700">
          <input
            type="checkbox"
            checked={value.basement}
            onChange={(e) => onChange({ ...value, basement: e.target.checked })}
          />
          지하
        </label>
        <input
          id={id}
          type="number"
          inputMode="numeric"
          min={1}
          max={value.basement ? 9 : 99}
          placeholder="예: 3"
          value={value.number}
          onChange={(e) => onChange({ ...value, number: e.target.value })}
          className={inputClass}
        />
        <span className="text-sm text-gray-700">층</span>
        {floor && <span className="text-xs text-gray-400">→ {floorLabel(floor)}</span>}
      </div>
      {value.number !== "" && !floor && (
        <p className="mt-1 text-xs text-rose-600">
          {value.basement ? "지하는 1~9층" : "1~99층"} 사이로 적어 주세요.
        </p>
      )}
    </div>
  );
}

const GENDER_BUTTONS: { gender: ToiletGender; label: string; on: string }[] = [
  { gender: "MALE", label: "남자 화장실", on: "bg-blue-600 text-white border-blue-600" },
  { gender: "FEMALE", label: "여자 화장실", on: "bg-pink-500 text-white border-pink-500" },
  {
    gender: "ACCESSIBLE",
    label: "장애인 화장실",
    on: "bg-emerald-600 text-white border-emerald-600",
  },
];

export function GenderButtons({
  value,
  onChange,
}: {
  value: ToiletGender | null;
  onChange: (gender: ToiletGender) => void;
}) {
  return (
    <div className="flex gap-2">
      {GENDER_BUTTONS.map((g) => (
        <button
          key={g.gender}
          type="button"
          aria-pressed={value === g.gender}
          onClick={() => onChange(g.gender)}
          className={`flex-1 rounded-lg border py-2 text-xs font-bold ${
            value === g.gender ? g.on : "border-gray-200 bg-gray-50 text-gray-500"
          }`}
        >
          {g.label}
        </button>
      ))}
    </div>
  );
}
