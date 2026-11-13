"use client";

import { createContext, useContext, type ReactNode } from "react";

import { useApi } from "@/lib/clientApi";

import type { CurrentUser } from "../types";

type MeContextValue = {
  /** 로그인 안 했으면 null */
  me: CurrentUser | null;
  loading: boolean;
  /** 로그인·로그아웃·세션 만료 뒤 다시 확인 */
  refresh: () => void;
  /** Server Action 이 돌려준 최신 값으로 바로 바꾼다 (성별 설정 등) */
  update: (me: CurrentUser) => void;
};

const MeContext = createContext<MeContextValue | null>(null);

export function MeProvider({ children }: { children: ReactNode }) {
  // 401(비로그인)·503(로그인 설정 없음) 모두 "로그인 안 함"으로 본다
  const { data, loading, reload, mutate } = useApi<CurrentUser>("/api/me");
  const value: MeContextValue = {
    me: data ?? null,
    loading,
    refresh: reload,
    update: (me) => mutate(() => me),
  };
  return <MeContext value={value}>{children}</MeContext>;
}

export function useMe() {
  const value = useContext(MeContext);
  if (!value) throw new Error("useMe 는 MeProvider 안에서만 쓸 수 있습니다.");
  return value;
}

/** 카카오 로그인 후 지금 화면(/)으로 돌아온다 */
export const LOGIN_HREF = "/api/auth/kakao?redirect=/";
