"use client";

import { ArrowLeft } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { ToiletGender } from "@/db/schema";
import { AuthGate } from "@/features/auth/components/AuthGate";
import { useAction } from "@/features/auth/components/useAction";
import { floorLabel, type CampusBuilding } from "@/features/map/campus";

import { requestToilet } from "../actions";

const FLOORS = ["B3", "B2", "B1", ...Array.from({ length: 15 }, (_, i) => String(i + 1))];

const GENDER_BUTTONS: { gender: ToiletGender; label: string; on: string }[] = [
  { gender: "MALE", label: "남자 화장실", on: "bg-blue-600 text-white border-blue-600" },
  { gender: "FEMALE", label: "여자 화장실", on: "bg-pink-500 text-white border-pink-500" },
  {
    gender: "ACCESSIBLE",
    label: "장애인 화장실",
    on: "bg-emerald-600 text-white border-emerald-600",
  },
];

const inputClass =
  "w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-blue-500 focus:outline-none";

/** 새 화장실 등록 신청 — 관리자 승인 후 지도에 보인다 */
export function RegisterTab({
  buildings,
  initialBuildingId,
  onBack,
  onDone,
}: {
  buildings: CampusBuilding[];
  initialBuildingId: number | null;
  onBack: () => void;
  onDone: () => void;
}) {
  const [buildingId, setBuildingId] = useState(initialBuildingId ?? buildings[0]?.id ?? null);
  const [floor, setFloor] = useState("1");
  const [gender, setGender] = useState<ToiletGender | null>(null);
  const [hasBidet, setHasBidet] = useState(false);
  const [stallCount, setStallCount] = useState("");
  const [locationNote, setLocationNote] = useState("");
  const [done, setDone] = useState(false);
  const { run, pending, error } = useAction();
  const building = buildings.find((b) => b.id === buildingId) ?? null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!building || !gender) return;
    run(
      () =>
        requestToilet({
          buildingId: building.id,
          floor,
          gender,
          // 실내 화장실이라 건물 좌표를 쓴다 (서버는 건물에서 300m 안인지 확인)
          latitude: building.latitude,
          longitude: building.longitude,
          locationNote: locationNote.trim() || undefined,
          hasBidet,
          stallCount: stallCount ? Number(stallCount) : undefined,
        }),
      () => setDone(true),
    );
  };

  return (
    <div className="space-y-4 p-4">
      <h2 className="flex items-center gap-2 border-b pb-2 text-lg font-bold text-gray-900">
        <button type="button" aria-label="뒤로" onClick={onBack} className="text-gray-400">
          <ArrowLeft size={18} />
        </button>
        ➕ 신규 화장실 등록
      </h2>

      {done ? (
        <div className="space-y-3 rounded-xl border border-blue-100 bg-blue-50/50 p-5 text-center">
          <div className="text-3xl">🧻✨</div>
          <p className="text-sm font-extrabold text-blue-900">등록 신청 완료!</p>
          <p className="text-xs text-gray-500">관리자가 확인하면 지도에 나타나요.</p>
          <button
            type="button"
            onClick={onDone}
            className="w-full rounded-xl bg-blue-600 py-2.5 text-sm font-bold text-white"
          >
            지도로 돌아가기
          </button>
        </div>
      ) : (
        <AuthGate reason="로그인하면 화장실을 등록할 수 있어요.">
          <form className="space-y-3" onSubmit={submit}>
            <div>
              <label
                htmlFor="register-building"
                className="mb-1 block text-xs font-bold text-gray-700"
              >
                건물명
              </label>
              <select
                id="register-building"
                value={buildingId ?? ""}
                onChange={(e) => setBuildingId(Number(e.target.value))}
                className={inputClass}
                required
              >
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="register-floor"
                className="mb-1 block text-xs font-bold text-gray-700"
              >
                층수 선택
              </label>
              <select
                id="register-floor"
                value={floor}
                onChange={(e) => setFloor(e.target.value)}
                className={inputClass}
              >
                {FLOORS.map((f) => (
                  <option key={f} value={f}>
                    {floorLabel(f)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <span className="mb-1 block text-xs font-bold text-gray-700">구분</span>
              <div className="flex gap-2">
                {GENDER_BUTTONS.map((g) => (
                  <button
                    key={g.gender}
                    type="button"
                    aria-pressed={gender === g.gender}
                    onClick={() => setGender(g.gender)}
                    className={`flex-1 rounded-lg border py-2 text-xs font-bold ${
                      gender === g.gender ? g.on : "border-gray-200 bg-gray-50 text-gray-500"
                    }`}
                  >
                    {g.label}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="mb-1 block text-xs font-bold text-gray-700">편의 요소</span>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="flex items-center gap-1 rounded border p-2">
                  <input
                    type="checkbox"
                    checked={hasBidet}
                    onChange={(e) => setHasBidet(e.target.checked)}
                  />{" "}
                  비데 있음
                </label>
                <label className="flex items-center gap-1 rounded border p-2">
                  칸 수
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={stallCount}
                    onChange={(e) => setStallCount(e.target.value)}
                    className="w-full min-w-0 rounded border px-1"
                  />
                </label>
              </div>
            </div>
            <div>
              <label htmlFor="register-note" className="mb-1 block text-xs font-bold text-gray-700">
                위치 설명 (선택)
              </label>
              <input
                id="register-note"
                type="text"
                maxLength={100}
                placeholder="예: 엘리베이터 오른쪽 복도 끝"
                value={locationNote}
                onChange={(e) => setLocationNote(e.target.value)}
                className={inputClass}
              />
            </div>
            {error && <p className="text-xs text-rose-600">{error}</p>}
            <button
              type="submit"
              disabled={pending || !building || !gender}
              className="mt-4 w-full rounded-xl bg-blue-600 py-3 font-bold text-white shadow transition hover:bg-blue-700 disabled:opacity-50"
            >
              {gender ? "화장실 등록 신청하기" : "구분을 골라 주세요"}
            </button>
          </form>
        </AuthGate>
      )}
    </div>
  );
}
