"use client";

import { useState } from "react";

import { MeProvider } from "@/features/auth/components/MeProvider";
import { CommunityTab } from "@/features/community/components/CommunityTab";
import { BuildingDetailModal, type DetailTab } from "@/features/map/components/BuildingDetailModal";
import { ListStatus, MapTab } from "@/features/map/components/MapTab";
import { useCampus } from "@/features/map/components/useCampus";
import { ReportTab } from "@/features/report/components/ReportTab";
import { ReviewTab } from "@/features/review/components/ReviewTab";
import { RegisterTab } from "@/features/toilet/components/RegisterTab";

import { Header } from "./Header";
import { Navigation, type TabId } from "./Navigation";

type Screen = { tab: TabId } | { tab: "register"; buildingId: number | null };

/** 한 화면 앱: 탭 전환 + 건물 상세 모달. 데이터는 탭끼리 공유한다 */
export function AppShell() {
  return (
    <MeProvider>
      <App />
    </MeProvider>
  );
}

function App() {
  const state = useCampus();
  const [screen, setScreen] = useState<Screen>({ tab: "map" });
  const [detail, setDetail] = useState<{ buildingId: number; tab: DetailTab } | null>(null);
  const [query, setQuery] = useState("");

  const keyword = query.trim();
  const buildings = keyword ? state.campus.filter((b) => b.name.includes(keyword)) : state.campus;
  // 목록이 새로 계산돼도 모달은 최신 건물 정보를 보여준다
  const detailBuilding = detail && state.campus.find((b) => b.id === detail.buildingId);
  const status = <ListStatus state={state} empty={buildings.length === 0} />;

  const openDetail = (buildingId: number, tab: DetailTab = "info") =>
    setDetail({ buildingId, tab });
  const openRegister = (buildingId: number | null = null) => {
    setDetail(null);
    setScreen({ tab: "register", buildingId });
  };

  return (
    <>
      <Header query={query} onQuery={setQuery} />

      <main className="relative flex-1 overflow-y-auto bg-white">
        {screen.tab === "map" && (
          <MapTab
            state={state}
            buildings={buildings}
            onSelect={(b) => openDetail(b.id)}
            onRegister={() => openRegister()}
          />
        )}
        {screen.tab === "review" && (
          <ReviewTab buildings={buildings} status={status} onWrite={(b) => openDetail(b.id)} />
        )}
        {screen.tab === "report" && (
          <ReportTab buildings={buildings} status={status} onReported={state.reloadToilets} />
        )}
        {screen.tab === "community" && <CommunityTab buildings={buildings} status={status} />}
        {screen.tab === "register" && (
          <RegisterTab
            buildings={state.campus}
            initialBuildingId={screen.buildingId}
            onBack={() => setScreen({ tab: "map" })}
            onDone={() => setScreen({ tab: "map" })}
          />
        )}
      </main>

      <Navigation
        activeTab={screen.tab === "register" ? null : screen.tab}
        onChange={(tab) => setScreen({ tab })}
      />

      {detail && detailBuilding && (
        <BuildingDetailModal
          key={detailBuilding.id}
          building={detailBuilding}
          initialTab={detail.tab}
          onClose={() => setDetail(null)}
          onChanged={state.reloadToilets}
          onRegister={openRegister}
        />
      )}
    </>
  );
}
