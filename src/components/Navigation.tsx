import { AlertTriangle, MapPin, MessageSquare, Star } from "lucide-react";

export const TABS = [
  { id: "map", label: "지도", short: "지도", icon: MapPin },
  { id: "review", label: "화장실 리뷰", short: "리뷰", icon: Star },
  { id: "report", label: "화장실 제보", short: "제보", icon: AlertTriangle },
  { id: "community", label: "화장실 커뮤니티", short: "커뮤니티", icon: MessageSquare },
] as const;

export type TabId = (typeof TABS)[number]["id"];

type NavigationProps = {
  activeTab: TabId | null;
  onChange: (tab: TabId) => void;
};

/** 휴대폰: 화면 아래 탭바 (넓은 화면에서는 숨기고 헤더의 TopTabs 를 쓴다) */
export function Navigation({ activeTab, onChange }: NavigationProps) {
  return (
    <nav
      aria-label="메뉴"
      className="flex w-full shrink-0 items-center justify-between border-t border-gray-200 bg-white pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] md:hidden"
    >
      {TABS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          aria-current={activeTab === id ? "page" : undefined}
          className={`flex flex-1 flex-col items-center justify-center gap-1 px-1 text-center transition ${
            activeTab === id ? "font-bold text-blue-600" : "text-gray-400 hover:text-gray-600"
          }`}
        >
          <Icon size={20} />
          <span className="text-[10px] leading-tight whitespace-nowrap">{label}</span>
        </button>
      ))}
    </nav>
  );
}

/** 넓은 화면: 헤더 안 가로 탭 */
export function TopTabs({ activeTab, onChange }: NavigationProps) {
  return (
    <nav aria-label="메뉴" className="hidden items-center gap-1 md:flex">
      {TABS.map(({ id, short, icon: Icon }) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          aria-current={activeTab === id ? "page" : undefined}
          className={`flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-bold whitespace-nowrap transition ${
            activeTab === id ? "bg-white text-blue-600 shadow-sm" : "text-blue-50 hover:bg-white/15"
          }`}
        >
          <Icon size={16} />
          {short}
        </button>
      ))}
    </nav>
  );
}
