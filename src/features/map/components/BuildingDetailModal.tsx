"use client";

import { AlertTriangle, MessageSquare, Star, X } from "lucide-react";
import { useState } from "react";

import { Sheet } from "@/components/Sheet";
import { AuthGate } from "@/features/auth/components/AuthGate";
import { useMe } from "@/features/auth/components/MeProvider";
import { BoardPosts } from "@/features/community/components/BoardPosts";
import { ReportPanel } from "@/features/report/components/ReportPanel";
import { ToiletReviews } from "@/features/review/components/ToiletReviews";
import { QuickAddToilet } from "@/features/toilet/components/QuickAddToilet";
import { ToiletPicker } from "@/features/toilet/components/ToiletPicker";
import { ToiletStatus } from "@/features/toilet/components/ToiletStatus";

import { floorLabel, formatRating, getRatingColor, type CampusBuilding } from "../campus";

export type DetailTab = "info" | "report" | "community";

const SUB_TABS = [
  { id: "info", label: "리뷰/정보", icon: Star },
  { id: "report", label: "제보하기", icon: AlertTriangle },
  { id: "community", label: "커뮤니티", icon: MessageSquare },
] as const;

const GENDER_BOARD = { FEMALE: "여자 커뮤니티", MALE: "남자 커뮤니티" } as const;

export function BuildingDetailModal({
  building,
  initialTab = "info",
  onClose,
  onChanged,
  onToiletAdded,
  onRegister,
}: {
  building: CampusBuilding;
  initialTab?: DetailTab;
  onClose: () => void;
  /** 리뷰·제보로 별점·신호등이 바뀌었을 때 */
  onChanged: () => void;
  /** 화장실을 더해 건물의 층 목록까지 바뀌었을 때 */
  onToiletAdded: () => void;
  onRegister: (buildingId: number) => void;
}) {
  const [activeSubTab, setActiveSubTab] = useState<DetailTab>(initialTab);
  const [toiletId, setToiletId] = useState(building.toilets[0]?.id ?? null);
  const [communityFloor, setCommunityFloor] = useState(building.floors[0] ?? null);
  // 제보 후 상태 카드를 다시 불러오기 위한 번호
  const [statusVersion, setStatusVersion] = useState(0);
  const { me } = useMe();
  const color = getRatingColor(building.rating);
  // 방금 추가한 화장실은 목록을 다시 받아 오기 전까지 없으니 그동안은 첫 화장실을 보여준다
  const toilet = building.toilets.find((t) => t.id === toiletId) ?? building.toilets[0] ?? null;

  const changed = () => {
    setStatusVersion((v) => v + 1);
    onChanged();
  };

  const quickAdd = (defaultOpen: boolean) => (
    <QuickAddToilet
      building={building}
      defaultOpen={defaultOpen}
      onAdded={(id) => {
        setToiletId(id);
        onToiletAdded();
      }}
      onFullRegister={() => onRegister(building.id)}
    />
  );

  const noToilet = (
    <div className="space-y-2">
      <p className="text-center text-gray-500">아직 등록된 화장실이 없어요.</p>
      {quickAdd(true)}
    </div>
  );

  return (
    <Sheet label={`${building.name} 상세`} onClose={onClose}>
      {/* 건물 헤더 */}
      <div className="relative z-10 flex shrink-0 items-start justify-between bg-white px-5 pb-4 text-gray-900 shadow-[0_2px_12px_rgba(0,0,0,0.08)] md:pt-6">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold">{building.name}</h2>
            <span className="bg-brand-50 text-brand-600 rounded-full px-2.5 py-0.5 text-xs font-extrabold">
              ★ {formatRating(building.rating)}
            </span>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            {building.distanceM !== null && `거리 ${building.distanceM}m • `}상태:{" "}
            <span className="font-bold underline">{color.label}</span>
          </p>
        </div>
        <button
          type="button"
          aria-label="닫기"
          onClick={onClose}
          className="rounded-full p-1.5 text-gray-500 transition hover:bg-gray-100"
        >
          <X size={20} />
        </button>
      </div>

      {/* 서브 탭 */}
      <div className="flex shrink-0 border-b bg-gray-50 text-xs font-bold">
        {SUB_TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveSubTab(id)}
            className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 py-3 text-center transition ${
              activeSubTab === id
                ? "border-brand-600 text-brand-600 bg-white font-extrabold"
                : "border-transparent text-gray-500"
            }`}
          >
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {/* 본문 */}
      <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs md:text-sm">
        {/* 1. 리뷰/정보 */}
        {activeSubTab === "info" && (
          <div className="space-y-4">
            <div>
              <h4 className="mb-2 text-xs font-bold text-gray-800">🏷️ 건물 편의 특징</h4>
              <div className="flex flex-wrap gap-2">
                {building.tags.map((tag) => (
                  <span
                    key={tag}
                    className="border-brand-100 bg-brand-50 text-brand-700 rounded-lg border px-2.5 py-1 text-xs font-bold"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            </div>

            {toilet ? (
              <>
                <div className="space-y-2 border-t pt-4">
                  <h4 className="text-xs font-bold text-gray-800">🚻 화장실 선택</h4>
                  <ToiletPicker
                    toilets={building.toilets}
                    selectedId={toilet.id}
                    onSelect={setToiletId}
                  />
                  <ToiletStatus key={`${toilet.id}:${statusVersion}`} toiletId={toilet.id} />
                  {quickAdd(false)}
                </div>
                <div className="border-t pt-4">
                  <ToiletReviews toiletId={toilet.id} onChanged={onChanged} />
                </div>
              </>
            ) : (
              noToilet
            )}
          </div>
        )}

        {/* 2. 제보하기 */}
        {activeSubTab === "report" && (
          <div className="space-y-4">
            <p className="text-xs font-medium text-gray-600">
              현재 {building.name} 화장실의 실시간 상태를 제보해 주세요!
            </p>
            {toilet ? (
              <>
                <ToiletPicker
                  toilets={building.toilets}
                  selectedId={toilet.id}
                  onSelect={setToiletId}
                />
                <ReportPanel key={toilet.id} toilet={toilet} onReported={changed} />
              </>
            ) : (
              noToilet
            )}
          </div>
        )}

        {/* 3. 건물 층별 커뮤니티 (내 성별 게시판만 보인다) */}
        {activeSubTab === "community" && (
          <div className="space-y-4">
            <div className="bg-brand-50 rounded-xl p-1.5">
              <p className="bg-brand-600 rounded-lg px-2 py-2 text-center text-[11px] font-bold text-white shadow-sm">
                {me?.gender ? GENDER_BOARD[me.gender] : "성별 커뮤니티"}
              </p>
            </div>

            {communityFloor === null ? (
              <p className="text-center text-gray-400">층 정보가 없는 건물이에요.</p>
            ) : (
              <>
                <div className="border-brand-100 bg-brand-50/50 rounded-xl border p-3">
                  <label
                    className="text-brand-900 mb-2 block text-[11px] font-bold"
                    htmlFor="community-floor"
                  >
                    층 선택
                  </label>
                  <select
                    id="community-floor"
                    value={communityFloor}
                    onChange={(e) => setCommunityFloor(e.target.value)}
                    className="border-brand-200 focus:border-brand-500 w-full rounded-lg border bg-white p-2.5 text-xs font-bold text-gray-700 focus:outline-none"
                  >
                    {building.floors.map((floor) => (
                      <option key={floor} value={floor}>
                        {floorLabel(floor)}
                      </option>
                    ))}
                  </select>
                </div>

                <AuthGate needGender reason="로그인하면 층별 커뮤니티를 볼 수 있어요.">
                  <BoardPosts
                    key={communityFloor}
                    compact
                    buildingId={building.id}
                    floor={communityFloor}
                    placeholder={`${building.name} 익명 제보/소식 작성...`}
                  />
                </AuthGate>
              </>
            )}
          </div>
        )}
      </div>
    </Sheet>
  );
}
