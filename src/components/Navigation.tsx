import { AlertTriangle, MapPin, MessageSquare, Star } from "lucide-react";

export const TABS = [
  { id: "map", label: "지도", icon: MapPin },
  { id: "review", label: "화장실 리뷰", icon: Star },
  { id: "report", label: "화장실 제보", icon: AlertTriangle },
  { id: "community", label: "화장실 커뮤니티", icon: MessageSquare },
] as const;

export type TabId = (typeof TABS)[number]["id"];

export function Navigation({
  activeTab,
  onChange,
}: {
  activeTab: TabId | null;
  onChange: (tab: TabId) => void;
}) {
  return (
    <nav className="flex w-full shrink-0 items-center justify-between border-t border-gray-200 bg-white py-2.5">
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
