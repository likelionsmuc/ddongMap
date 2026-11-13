"use client";

import { Search, X } from "lucide-react";
import { useState } from "react";

import { AccountButton } from "@/features/auth/components/AccountButton";

/** 앱 상단: 로고 + 건물 검색 + 계정 */
export function Header({ query, onQuery }: { query: string; onQuery: (query: string) => void }) {
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <header className="shrink-0 bg-blue-600 text-white shadow-md">
      <div className="flex items-center justify-between p-4">
        <div className="flex items-center gap-2">
          <span className="text-3xl">💩</span>
          <div>
            <h1 className="font-maplestory text-2xl font-extrabold tracking-wide text-white drop-shadow-sm">
              먼쾌귀
            </h1>
            <p className="text-[11px] font-medium text-blue-100">
              먼가 쾌변하는 귀여운 녀석들 • 상명대학교
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label={searchOpen ? "검색 닫기" : "건물 검색"}
            onClick={() => {
              if (searchOpen) onQuery("");
              setSearchOpen((v) => !v);
            }}
            className="rounded-full bg-blue-700/80 p-2 text-white transition hover:bg-blue-800 active:scale-95"
          >
            {searchOpen ? <X size={18} /> : <Search size={18} />}
          </button>
          <AccountButton />
        </div>
      </div>
      {searchOpen && (
        <div className="px-4 pb-3">
          <input
            type="search"
            autoFocus
            placeholder="건물 이름으로 찾기"
            value={query}
            onChange={(e) => onQuery(e.target.value)}
            className="w-full rounded-xl bg-white px-3 py-2 text-sm text-gray-800 focus:outline-none"
          />
        </div>
      )}
    </header>
  );
}
