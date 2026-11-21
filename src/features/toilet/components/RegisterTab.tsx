"use client";

import { ArrowLeft, Building2, MapPin, Plus } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import type { ToiletGender } from "@/db/schema";
import { AuthGate } from "@/features/auth/components/AuthGate";
import { useAction } from "@/features/auth/components/useAction";
import { floorLabel, type CampusBuilding } from "@/features/map/campus";
import { CAMPUS_CENTER, NEARBY_BUILDING_M } from "@/features/map/campusArea";
import { LocationPicker } from "@/features/map/components/LocationPicker";
import { haversineMeters, type LatLng } from "@/features/map/geo";
import type { PlaceLookup } from "@/features/map/kakaoLocal";
import { useApi } from "@/lib/clientApi";
import { publicEnv } from "@/lib/env";

import { requestToilet } from "../actions";
import {
  EMPTY_FLOOR,
  FloorInput,
  GenderButtons,
  toFloor,
  type FloorInputValue,
} from "./ToiletFields";

/** 지도를 끄는 동안 매번 카카오 API 를 부르지 않도록 멈춘 뒤 잠깐 기다린다 */
const LOOKUP_DELAY_MS = 500;

const inputClass =
  "w-full rounded-lg border border-gray-300 p-2 text-sm focus:border-brand-500 focus:outline-none";
const labelClass = "mb-1 block text-xs font-bold text-gray-700";
const chipClass = (on: boolean) =>
  `rounded-lg border px-2 py-1.5 text-xs font-bold ${
    on ? "border-brand-600 bg-brand-600 text-white" : "border-gray-200 bg-gray-50 text-gray-600"
  }`;

type Props = {
  buildings: CampusBuilding[];
  /** 내 위치 (모르면 null) — 지도를 처음 어디서 보여줄지 정한다 */
  here: LatLng | null;
  /** 건물 상세에서 "여기 등록" 으로 들어온 경우 */
  initialBuildingId: number | null;
  onBack: () => void;
  /** 등록 직후 지도 데이터를 새로 받아 오도록 알린다 (건물이 새로 생겼을 수 있다) */
  onRegistered: () => void;
  onDone: () => void;
};

/** 새 화장실 등록 — 지도에서 위치를 찍고, 건물·층을 고르면 바로 지도에 보인다 */
export function RegisterTab({ onBack, onDone, ...props }: Props) {
  const [done, setDone] = useState(false);

  return (
    <div className="space-y-4 p-4">
      <h2 className="flex items-center gap-2 border-b pb-2 text-lg font-bold text-gray-900">
        <button type="button" aria-label="뒤로" onClick={onBack} className="text-gray-400">
          <ArrowLeft size={18} />
        </button>
        ➕ 신규 화장실 등록
      </h2>

      {done ? (
        <div className="border-brand-100 bg-brand-50/50 space-y-3 rounded-xl border p-5 text-center">
          <div className="text-3xl">🧻✨</div>
          <p className="text-brand-900 text-sm font-extrabold">등록 완료!</p>
          <p className="text-xs text-gray-500">지금 바로 지도에서 볼 수 있어요.</p>
          <button
            type="button"
            onClick={onDone}
            className="bg-brand-600 w-full rounded-xl py-2.5 text-sm font-bold text-white"
          >
            지도로 돌아가기
          </button>
        </div>
      ) : (
        // 폼 안에서 주소 조회 API 를 부르므로 로그인한 뒤에만 그린다
        <AuthGate reason="로그인하면 화장실을 등록할 수 있어요.">
          <RegisterForm
            {...props}
            onRegistered={() => {
              setDone(true);
              props.onRegistered();
            }}
          />
        </AuthGate>
      )}
    </div>
  );
}

function startPoint(
  buildings: CampusBuilding[],
  initialBuildingId: number | null,
  here: LatLng | null,
) {
  const initial = buildings.find((b) => b.id === initialBuildingId);
  if (initial) return { latitude: initial.latitude, longitude: initial.longitude };
  return here ?? CAMPUS_CENTER;
}

function RegisterForm({
  buildings,
  here,
  initialBuildingId,
  onRegistered,
}: Omit<Props, "onBack" | "onDone">) {
  // 처음 위치는 한 번만 정한다 (내 위치가 늦게 와도 사용자가 옮긴 지도를 되돌리지 않는다)
  const [start] = useState(() => startPoint(buildings, initialBuildingId, here));
  const [point, setPoint] = useState<LatLng>(start);
  const [lookupPoint, setLookupPoint] = useState<LatLng>(start);
  const [mapFailed, setMapFailed] = useState(false);
  const [choice, setChoice] = useState<number | "new" | null>(initialBuildingId);
  // null 이면 아직 안 고쳤다 → 핀 위치로 받아 온 값을 그대로 보여준다
  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [addressDraft, setAddressDraft] = useState<string | null>(null);
  const [floorInput, setFloorInput] = useState<FloorInputValue>(EMPTY_FLOOR);
  const [gender, setGender] = useState<ToiletGender | null>(null);
  const [hasBidet, setHasBidet] = useState(false);
  const [stallCount, setStallCount] = useState("");
  const [locationNote, setLocationNote] = useState("");
  const { run, pending, error } = useAction();

  const hasMap = publicEnv.kakaoMapKey !== "" && !mapFailed;

  useEffect(() => {
    const timer = setTimeout(() => setLookupPoint(point), LOOKUP_DELAY_MS);
    return () => clearTimeout(timer);
  }, [point]);

  const place = useApi<PlaceLookup>(
    hasMap
      ? `/api/places?${new URLSearchParams({
          lat: lookupPoint.latitude.toFixed(6),
          lng: lookupPoint.longitude.toFixed(6),
        })}`
      : null,
  );
  const suggestions = place.data?.suggestions ?? [];
  const autoAddress = place.data?.roadAddress ?? place.data?.lotAddress ?? "";

  // 지도를 쓸 때는 핀 근처 건물만, 못 쓸 때는 전체 목록에서 고른다
  const nearby = useMemo(
    () =>
      hasMap
        ? buildings
            .map((b) => ({ building: b, distanceM: Math.round(haversineMeters(point, b)) }))
            .filter((c) => c.distanceM <= NEARBY_BUILDING_M)
            .sort((a, b) => a.distanceM - b.distanceM)
        : buildings.map((b) => ({ building: b, distanceM: null })),
    [buildings, point, hasMap],
  );

  // 핀을 옮겨 고른 건물이 목록에서 빠지면 가장 가까운 건물(없으면 새 건물)로 바꾼다
  const selected: number | "new" =
    choice === "new" || nearby.some((c) => c.building.id === choice)
      ? (choice as number | "new")
      : (nearby[0]?.building.id ?? "new");
  const building =
    selected === "new" ? null : nearby.find((c) => c.building.id === selected)!.building;
  const newName = (nameDraft ?? suggestions[0] ?? "").trim();
  // 지도가 없으면 위치를 찍을 수 없으니 새 건물은 만들 수 없다
  const canCreate = hasMap;
  const floor = toFloor(floorInput);

  const location = hasMap ? point : building;
  const missing = !location
    ? "건물을 골라 주세요"
    : !building && newName.length < 2
      ? "건물 이름을 적어 주세요"
      : !floor
        ? "층을 적어 주세요"
        : !gender
          ? "구분을 골라 주세요"
          : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (missing || !location || !floor || !gender) return;
    run(
      () =>
        requestToilet({
          ...(building ? { buildingId: building.id } : { newBuildingName: newName }),
          floor,
          gender,
          latitude: location.latitude,
          longitude: location.longitude,
          // 고친 경우만 보낸다 (안 고쳤으면 서버가 같은 좌표로 다시 조회한다)
          address: hasMap && addressDraft !== null ? addressDraft.trim() || undefined : undefined,
          locationNote: locationNote.trim() || undefined,
          hasBidet,
          stallCount: stallCount ? Number(stallCount) : undefined,
        }),
      onRegistered,
    );
  };

  return (
    <form className="space-y-4" onSubmit={submit}>
      {hasMap ? (
        <section className="space-y-2">
          <span className={labelClass}>1. 화장실 위치</span>
          <LocationPicker
            appKey={publicEnv.kakaoMapKey}
            start={start}
            buildings={buildings}
            onMove={setPoint}
            onFail={() => setMapFailed(true)}
          />
          <div>
            <FieldHeader
              htmlFor="register-address"
              label="주소"
              edited={addressDraft !== null}
              onReset={() => setAddressDraft(null)}
            />
            <div className="relative">
              <MapPin size={14} className="absolute top-2.5 left-2 text-gray-400" />
              <input
                id="register-address"
                type="text"
                maxLength={255}
                placeholder={place.loading ? "주소를 찾는 중…" : "주소를 적어 주세요 (선택)"}
                value={addressDraft ?? autoAddress}
                onChange={(e) => setAddressDraft(e.target.value)}
                className={`${inputClass} pl-7`}
              />
            </div>
          </div>
        </section>
      ) : (
        mapFailed && (
          <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800">
            지도를 불러오지 못해 건물 위치로 등록해요.
          </p>
        )
      )}

      <section>
        <span className={labelClass}>{hasMap ? "2. 어느 건물인가요?" : "건물"}</span>
        <div className="flex flex-wrap gap-2">
          {nearby.map(({ building: b, distanceM }) => (
            <button
              key={b.id}
              type="button"
              aria-pressed={selected === b.id}
              onClick={() => setChoice(b.id)}
              className={`flex items-center gap-1 ${chipClass(selected === b.id)}`}
            >
              <Building2 size={12} /> {b.name}
              {distanceM !== null && <span className="font-normal opacity-70">{distanceM}m</span>}
            </button>
          ))}
          {canCreate && (
            <button
              type="button"
              aria-pressed={selected === "new"}
              onClick={() => setChoice("new")}
              className={`flex items-center gap-1 ${chipClass(selected === "new")}`}
            >
              <Plus size={12} /> {nearby.length > 0 ? "목록에 없는 건물" : "새 건물로 등록"}
            </button>
          )}
        </div>
        {!canCreate && nearby.length === 0 && (
          <p className="mt-1 text-xs text-gray-500">아직 등록된 건물이 없어요.</p>
        )}
        {selected === "new" && canCreate && (
          <div className="mt-2 space-y-1.5">
            <FieldHeader
              htmlFor="register-building-name"
              label="건물 이름"
              edited={nameDraft !== null}
              onReset={() => setNameDraft(null)}
            />
            <input
              id="register-building-name"
              type="text"
              maxLength={50}
              placeholder={place.loading ? "건물 이름을 찾는 중…" : "예: 한누리관"}
              value={nameDraft ?? suggestions[0] ?? ""}
              onChange={(e) => setNameDraft(e.target.value)}
              className={inputClass}
            />
            {suggestions.length > 1 && (
              <div className="flex flex-wrap items-center gap-1 text-[11px] text-gray-500">
                근처 건물:
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setNameDraft(s)}
                    className="rounded-full border border-gray-200 px-2 py-0.5 text-gray-700"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      <section>
        <label htmlFor="register-floor" className={labelClass}>
          {hasMap ? "3. 몇 층인가요?" : "층"}
        </label>
        <FloorInput id="register-floor" value={floorInput} onChange={setFloorInput} />
      </section>

      <section>
        <span className={labelClass}>{hasMap ? "4. 구분" : "구분"}</span>
        <GenderButtons value={gender} onChange={setGender} />
      </section>

      <section>
        <span className={labelClass}>편의 요소 (선택)</span>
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
      </section>

      <section>
        <label htmlFor="register-note" className={labelClass}>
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
      </section>

      {error && <p className="text-xs text-rose-600">{error}</p>}
      <button
        type="submit"
        disabled={pending || missing !== null}
        className="bg-brand-600 hover:bg-brand-700 w-full rounded-xl py-3 font-bold text-white shadow transition disabled:opacity-50"
      >
        {pending
          ? "등록하는 중…"
          : (missing ?? `${building?.name ?? newName} ${floorLabel(floor)} 화장실 등록하기`)}
      </button>
    </form>
  );
}

/** 자동으로 채운 칸의 이름표. 사용자가 고쳤으면 자동 값으로 되돌릴 수 있다 */
function FieldHeader({
  htmlFor,
  label,
  edited,
  onReset,
}: {
  htmlFor: string;
  label: string;
  edited: boolean;
  onReset: () => void;
}) {
  return (
    <div className="mb-1 flex items-center justify-between">
      <label htmlFor={htmlFor} className="text-xs font-bold text-gray-700">
        {label} <span className="font-normal text-gray-400">(자동 입력 · 고칠 수 있어요)</span>
      </label>
      {edited && (
        <button type="button" onClick={onReset} className="text-brand-600 text-[11px] underline">
          자동 값으로
        </button>
      )}
    </div>
  );
}
