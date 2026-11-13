"use client";

import { LogIn } from "lucide-react";

import { LOGIN_HREF } from "../links";
import { useMe } from "./MeProvider";

/** 헤더 오른쪽: 비로그인이면 카카오 로그인, 로그인이면 프로필(내 정보 열기) */
export function AccountButton({ onOpenMy }: { onOpenMy: () => void }) {
  const { me, loading } = useMe();

  if (loading) return <div className="h-9 w-9 animate-pulse rounded-full bg-blue-700/60" />;

  if (!me) {
    return (
      <a
        href={LOGIN_HREF}
        className="flex items-center gap-1.5 rounded-full bg-[#FEE500] px-3 py-2 text-xs font-bold text-[#191919] shadow-sm transition hover:brightness-95 active:scale-95"
      >
        <LogIn size={15} /> 로그인
      </a>
    );
  }

  return (
    <button
      type="button"
      aria-label="내 정보"
      onClick={onOpenMy}
      className="flex items-center gap-2 rounded-full bg-blue-700/80 py-1 pr-1 pl-1 text-sm font-bold text-white transition hover:bg-blue-800 active:scale-95 md:pr-3"
    >
      <Avatar nickname={me.nickname} className="h-7 w-7 text-xs" />
      <span className="hidden max-w-28 truncate md:inline">{me.nickname}</span>
    </button>
  );
}

/** 닉네임 첫 글자 동그라미 */
export function Avatar({ nickname, className = "" }: { nickname: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full bg-white font-extrabold text-blue-600 ${className}`}
    >
      {nickname.slice(0, 1) || "?"}
    </span>
  );
}
