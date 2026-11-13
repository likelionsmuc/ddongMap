"use client";

import { LogIn, User } from "lucide-react";
import { useState } from "react";

import { logout } from "../actions";
import { LOGIN_HREF, useMe } from "./MeProvider";
import { useAction } from "./useAction";

/** 헤더 오른쪽 계정 버튼: 비로그인이면 로그인, 로그인이면 닉네임·로그아웃 */
export function AccountButton() {
  const { me, refresh } = useMe();
  const { run, pending } = useAction();
  const [open, setOpen] = useState(false);

  if (!me) {
    return (
      <a
        href={LOGIN_HREF}
        aria-label="로그인"
        className="rounded-full bg-blue-700/80 p-2 text-white transition hover:bg-blue-800 active:scale-95"
      >
        <LogIn size={18} />
      </a>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        aria-label="내 계정"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="rounded-full bg-blue-700/80 p-2 text-white transition hover:bg-blue-800 active:scale-95"
      >
        <User size={18} />
      </button>
      {open && (
        <div className="absolute top-11 right-0 z-[60] w-40 space-y-2 rounded-xl border border-gray-200 bg-white p-3 text-xs text-gray-800 shadow-xl">
          <p className="truncate font-bold">{me.nickname}</p>
          <button
            type="button"
            disabled={pending}
            onClick={() =>
              run(logout, () => {
                setOpen(false);
                refresh();
              })
            }
            className="w-full rounded-lg bg-gray-100 py-1.5 font-bold text-gray-600 hover:bg-gray-200 disabled:opacity-50"
          >
            로그아웃
          </button>
        </div>
      )}
    </div>
  );
}
