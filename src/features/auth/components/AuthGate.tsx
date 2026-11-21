"use client";

import type { ReactNode } from "react";

import { setMyGender } from "../actions";
import { LOGIN_HREF } from "../links";
import { useMe } from "./MeProvider";
import { useAction } from "./useAction";

/** 로그인(+ 필요하면 성별 설정)이 된 경우에만 children 을 보여준다 */
export function AuthGate({
  children,
  needGender = false,
  reason = "로그인하면 이용할 수 있어요.",
}: {
  children: ReactNode;
  needGender?: boolean;
  reason?: string;
}) {
  const { me, loading } = useMe();
  if (loading) return <p className="py-4 text-center text-xs text-gray-400">확인 중…</p>;
  if (!me) return <LoginPrompt reason={reason} />;
  if (needGender && !me.gender) return <GenderSetup />;
  return children;
}

export function LoginPrompt({ reason }: { reason: string }) {
  return (
    <div className="border-brand-100 bg-brand-50/50 space-y-2 rounded-xl border p-4 text-center">
      <p className="text-brand-900 text-xs font-bold">{reason}</p>
      <a
        href={LOGIN_HREF}
        className="inline-block rounded-xl bg-[#FEE500] px-4 py-2.5 text-xs font-bold text-[#191919] transition hover:brightness-95"
      >
        카카오로 로그인
      </a>
    </div>
  );
}

/** 커뮤니티는 성별 게시판이라 처음 한 번 성별을 정해야 한다 (변경은 관리자 문의) */
export function GenderSetup() {
  const { update } = useMe();
  const { run, pending, error } = useAction();

  return (
    <div className="border-brand-100 bg-brand-50/50 space-y-3 rounded-xl border p-4 text-center">
      <div>
        <p className="text-brand-900 text-xs font-bold">커뮤니티는 성별별로 나뉘어 있어요.</p>
        <p className="mt-1 text-[11px] text-gray-500">처음 한 번만 정할 수 있어요.</p>
      </div>
      <div className="flex gap-2">
        {(
          [
            ["FEMALE", "여자", "bg-pink-50 text-pink-600 border-pink-200"],
            ["MALE", "남자", "bg-blue-50 text-blue-600 border-blue-200"],
          ] as const
        ).map(([gender, label, color]) => (
          <button
            key={gender}
            type="button"
            disabled={pending}
            onClick={() => run(() => setMyGender({ gender }), update)}
            className={`flex-1 rounded-lg border py-2 text-xs font-bold disabled:opacity-50 ${color}`}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p className="text-[11px] text-rose-600">{error}</p>}
    </div>
  );
}
