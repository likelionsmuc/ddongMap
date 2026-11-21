"use client";

import { Search, X } from "lucide-react";
import Image from "next/image";
import { useState } from "react";

import { AccountButton } from "@/features/auth/components/AccountButton";

import { TopTabs, type TabId } from "./Navigation";

const searchInputClass =
  "w-full rounded-xl bg-gray-100 px-3 py-2 text-sm text-gray-800 placeholder:text-gray-400 focus:ring-2 focus:ring-brand-300 focus:outline-none";

/** 앱 상단: 로고 + (넓은 화면) 탭·검색창 + 계정 */
export function Header({
  query,
  onQuery,
  activeTab,
  onTab,
  onOpenMy,
}: {
  query: string;
  onQuery: (query: string) => void;
  activeTab: TabId | null;
  onTab: (tab: TabId) => void;
  onOpenMy: () => void;
}) {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <header className="relative z-30 shrink-0 bg-white text-gray-900 shadow-[0_2px_12px_rgba(0,0,0,0.08)]">
      <div className="flex w-full items-center gap-4 px-4 py-3 md:px-6">
        <button
          type="button"
          onClick={() => onTab("map")}
          className="flex shrink-0 items-center gap-2 text-left"
        >
          <Image src="/logo.png" alt="" width={40} height={40} priority className="h-10 w-10" />
          <span>
            <span className="font-logo text-brand-600 block text-2xl tracking-wide">똥지도</span>
            <span className="block text-[11px] font-medium text-gray-400">
              상명대학교 화장실 지도
            </span>
          </span>
        </button>

        <TopTabs activeTab={activeTab} onChange={onTab} />

        <div className="ml-auto flex items-center gap-1.5">
          <div className="relative hidden w-56 lg:block">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-gray-400"
            />
            <input
              type="search"
              aria-label="건물 검색"
              placeholder="건물 이름으로 찾기"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              className={`${searchInputClass} pl-9`}
            />
          </div>
          <button
            type="button"
            aria-label={searchOpen ? "검색 닫기" : "건물 검색"}
            onClick={() => {
              if (searchOpen) onQuery("");
              setSearchOpen((v) => !v);
            }}
            className="rounded-full p-2 text-gray-600 transition hover:bg-gray-100 active:scale-95 lg:hidden"
          >
            {searchOpen ? <X size={18} /> : <Search size={18} />}
          </button>
          <AccountButton onOpenMy={onOpenMy} />
        </div>
      </div>
      {searchOpen && (
        <div className="w-full px-4 pb-3 md:px-6 lg:hidden">
          <input
            type="search"
            autoFocus
            aria-label="건물 검색"
            placeholder="건물 이름으로 찾기"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            className={searchInputClass}
          />
        </div>
      )}
    </header>
  );
}
