"use client";

import { X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { LOGIN_HREF } from "@/features/auth/links";
import { MeProvider, useMe } from "@/features/auth/components/MeProvider";
import { MyPanel } from "@/features/auth/components/MyPanel";
import { Onboarding } from "@/features/auth/components/Onboarding";
import { WELCOME_PARAM } from "@/features/auth/oauth";
import { CommunityTab } from "@/features/community/components/CommunityTab";
import { BuildingDetailModal, type DetailTab } from "@/features/map/components/BuildingDetailModal";
import { ListStatus, MapTab } from "@/features/map/components/MapTab";
import { useCampus } from "@/features/map/components/useCampus";
import { ReportTab } from "@/features/report/components/ReportTab";
import { ReviewTab } from "@/features/review/components/ReviewTab";
import { RegisterTab } from "@/features/toilet/components/RegisterTab";

import { Header } from "./Header";
import { Navigation, type TabId } from "./Navigation";
import { useBackButton } from "./useBackButton";

type Screen = { tab: TabId } | { tab: "register"; buildingId: number | null };

/** 한 화면 앱: 탭 전환 + 건물 상세 + 내 정보. 데이터는 탭끼리 공유한다 */
export function AppShell() {
  return (
    <MeProvider>
      <App />
    </MeProvider>
  );
}

function App() {
  const state = useCampus();
  const { me } = useMe();
  const welcome = useWelcome();
  const [onboardingClosed, setOnboardingClosed] = useState(false);
  const [screen, setScreen] = useState<Screen>({ tab: "map" });
  const [detail, setDetail] = useState<{ buildingId: number; tab: DetailTab } | null>(null);
  const [myOpen, setMyOpen] = useState(false);
  const [query, setQuery] = useState("");

  const keyword = query.trim();
  const buildings = keyword ? state.campus.filter((b) => b.name.includes(keyword)) : state.campus;
  // 목록이 새로 계산돼도 모달은 최신 건물 정보를 보여준다
  const detailBuilding = detail && state.campus.find((b) => b.id === detail.buildingId);
  const status = <ListStatus state={state} empty={buildings.length === 0} />;
  const activeTab = screen.tab === "register" ? null : screen.tab;

  const openDetail = (buildingId: number, tab: DetailTab = "info") =>
    setDetail({ buildingId, tab });
  const openRegister = (buildingId: number | null = null) => {
    setDetail(null);
    setScreen({ tab: "register", buildingId });
  };
  const changeTab = (tab: TabId) => setScreen({ tab });
  // 막 가입했거나 아직 성별을 안 정했으면 닉네임·성별 창을 띄운다 (나중에 → 이번 방문 동안 안 뜸)
  const onboarding = me !== null && !onboardingClosed && (welcome || !me.gender);
  const closeOnboarding = () => setOnboardingClosed(true);

  // 뒤로가기는 맨 위에 열린 것부터: 첫 설정 창 → 내 정보 → 건물 상세 → 지도 외 탭(지도로)
  useBackButton(
    onboarding
      ? closeOnboarding
      : myOpen
        ? () => setMyOpen(false)
        : detail
          ? () => setDetail(null)
          : screen.tab !== "map"
            ? () => changeTab("map")
            : null,
  );

  return (
    <>
      <Header
        query={query}
        onQuery={setQuery}
        activeTab={activeTab}
        onTab={changeTab}
        onOpenMy={() => setMyOpen(true)}
      />
      <GuestBanner />

      <main className="relative min-h-0 flex-1 overflow-y-auto bg-white">
        {screen.tab === "map" && (
          <MapTab
            state={state}
            buildings={buildings}
            onSelect={(b) => openDetail(b.id)}
            onRegister={() => openRegister()}
          />
        )}
        {screen.tab === "review" && (
          <Page wide>
            <ReviewTab buildings={buildings} status={status} onWrite={(b) => openDetail(b.id)} />
          </Page>
        )}
        {screen.tab === "report" && (
          <Page>
            <ReportTab buildings={buildings} status={status} onReported={state.reloadToilets} />
          </Page>
        )}
        {screen.tab === "community" && (
          <Page>
            <CommunityTab buildings={buildings} status={status} />
          </Page>
        )}
        {screen.tab === "register" && (
          <Page>
            <RegisterTab
              buildings={state.campus}
              here={state.here}
              initialBuildingId={screen.buildingId}
              onBack={() => changeTab("map")}
              onRegistered={state.reloadAll}
              onDone={() => changeTab("map")}
            />
          </Page>
        )}
      </main>

      <Navigation activeTab={activeTab} onChange={changeTab} />

      {detail && detailBuilding && (
        <BuildingDetailModal
          key={detailBuilding.id}
          building={detailBuilding}
          initialTab={detail.tab}
          onClose={() => setDetail(null)}
          onChanged={state.reloadToilets}
          onToiletAdded={state.reloadAll}
          onRegister={openRegister}
        />
      )}
      {myOpen && <MyPanel onClose={() => setMyOpen(false)} />}
      {onboarding && <Onboarding onClose={closeOnboarding} />}
    </>
  );
}

/**
 * 카카오 로그인 콜백이 처음 가입한 사용자에게 붙인 ?welcome=1 을 읽고 주소에서 지운다
 * (새로고침해도 다시 뜨지 않게). 서버 렌더에는 false 지만 이 값은 로그인 정보를 받아 온 뒤에만
 * 화면에 쓰이므로 하이드레이션이 어긋나지 않는다.
 */
function useWelcome() {
  const [welcome] = useState(
    () =>
      typeof window !== "undefined" &&
      new URLSearchParams(window.location.search).has(WELCOME_PARAM),
  );
  useEffect(() => {
    if (!welcome) return;
    const url = new URL(window.location.href);
    url.searchParams.delete(WELCOME_PARAM);
    window.history.replaceState(window.history.state, "", url);
  }, [welcome]);
  return welcome;
}

/** 지도 외 탭은 넓은 화면에서 가운데 정렬된 읽기 좋은 폭으로 */
function Page({ wide = false, children }: { wide?: boolean; children: ReactNode }) {
  return (
    <div className={`mx-auto w-full ${wide ? "max-w-5xl" : "max-w-2xl"} md:py-6`}>{children}</div>
  );
}

/** 둘러보기(비로그인) 중일 때 위에 한 줄 안내. 닫으면 이번 방문 동안 다시 안 보인다 */
function GuestBanner() {
  const { me, loading } = useMe();
  const [hidden, setHidden] = useState(false);
  if (loading || me || hidden) return null;

  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-900 md:px-6">
      <p className="flex flex-1 flex-wrap items-center gap-x-2">
        <span className="font-bold">둘러보는 중이에요.</span>
        <span>로그인하면 리뷰·제보·커뮤니티를 이용할 수 있어요.</span>
        <a href={LOGIN_HREF} className="text-brand-700 font-bold underline">
          카카오로 로그인
        </a>
      </p>
      <button
        type="button"
        aria-label="안내 닫기"
        onClick={() => setHidden(true)}
        className="rounded p-1 text-amber-700 hover:bg-amber-100"
      >
        <X size={14} />
      </button>
    </div>
  );
}
