"use client";

import { LogOut, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Sheet } from "@/components/Sheet";
import { floorLabel, GENDER_LABEL } from "@/features/map/campus";
import type { listToiletRequestsByUser } from "@/features/toilet/queries";
import { useApi, type Jsonify } from "@/lib/clientApi";
import { timeAgo } from "@/lib/format";

import { logout, updateMyProfile, withdraw } from "../actions";
import { NICKNAME_MAX, NICKNAME_MIN } from "../schemas";
import { Avatar } from "./AccountButton";
import { GenderSetup } from "./AuthGate";
import { useMe } from "./MeProvider";
import { useAction } from "./useAction";

type ToiletRequest = Jsonify<Awaited<ReturnType<typeof listToiletRequestsByUser>>[number]>;

const REQUEST_STATUS = {
  ACTIVE: { label: "지도에 표시 중", className: "bg-emerald-50 text-emerald-700" },
  // 바로 등록으로 바뀌기 전에 남은 요청
  PENDING: { label: "검토 중", className: "bg-amber-50 text-amber-700" },
  CLOSED: { label: "닫힘", className: "bg-gray-100 text-gray-500" },
} as const;

/** 로그인 후 "내 정보": 프로필 · 닉네임 · 성별 · 내가 등록한 화장실 · 로그아웃 · 탈퇴 */
export function MyPanel({ onClose }: { onClose: () => void }) {
  const { me } = useMe();
  if (!me) return null;

  return (
    <Sheet label="내 정보" onClose={onClose}>
      <div className="relative z-10 flex shrink-0 items-center gap-3 bg-white px-5 pt-1 pb-5 text-gray-900 shadow-[0_2px_12px_rgba(0,0,0,0.08)] md:pt-6">
        <Avatar nickname={me.nickname} className="h-12 w-12 text-xl" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-bold">{me.nickname}</p>
          <p className="text-xs text-gray-400">
            {me.role === "ADMIN" ? "관리자 · " : ""}카카오 계정으로 로그인됨
          </p>
        </div>
        <button
          type="button"
          aria-label="닫기"
          onClick={onClose}
          className="self-start rounded-full p-1.5 text-gray-500 transition hover:bg-gray-100"
        >
          <X size={20} />
        </button>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto p-5 text-sm">
        <section className="space-y-2">
          <h3 className="text-xs font-bold text-gray-500">닉네임</h3>
          <NicknameEditor key={me.nickname} current={me.nickname} />
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold text-gray-500">커뮤니티 게시판</h3>
          {me.gender ? (
            <p className="rounded-xl border border-gray-200 p-3 font-bold">
              {GENDER_LABEL[me.gender]} 게시판
              <span className="ml-2 text-xs font-normal text-gray-400">
                변경은 관리자에게 문의해 주세요
              </span>
            </p>
          ) : (
            <GenderSetup />
          )}
        </section>

        <section className="space-y-2">
          <h3 className="text-xs font-bold text-gray-500">내가 등록한 화장실</h3>
          <MyToiletRequests />
        </section>

        <AccountActions />
      </div>
    </Sheet>
  );
}

/** 저장하면 key(현재 닉네임)가 바뀌어 입력 칸이 새 값으로 다시 시작한다 */
function NicknameEditor({ current }: { current: string }) {
  const { update } = useMe();
  const { run, pending, error } = useAction();
  const [draft, setDraft] = useState(current);
  const trimmed = draft.trim();
  const canSave = trimmed !== current && trimmed.length >= NICKNAME_MIN;

  const save = (e: FormEvent) => {
    e.preventDefault();
    if (canSave) run(() => updateMyProfile({ nickname: trimmed }), update);
  };

  return (
    <form onSubmit={save} className="space-y-1">
      <div className="flex gap-2">
        <input
          aria-label="닉네임"
          type="text"
          maxLength={NICKNAME_MAX}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          className="focus:border-brand-500 min-w-0 flex-1 rounded-xl border border-gray-200 p-3 focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending || !canSave}
          className="bg-brand-600 shrink-0 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-40"
        >
          {pending ? "저장 중…" : "저장"}
        </button>
      </div>
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </form>
  );
}

function MyToiletRequests() {
  const { data, error, loading } = useApi<ToiletRequest[]>("/api/me/toilet-requests");
  if (error) return <p className="text-xs text-rose-500">{error.message}</p>;
  if (loading || !data) return <p className="text-xs text-gray-400">불러오는 중…</p>;
  if (data.length === 0)
    return <p className="text-xs text-gray-400">아직 등록한 화장실이 없어요.</p>;

  return (
    <ul className="space-y-2">
      {data.map((r) => {
        const status = REQUEST_STATUS[r.status];
        return (
          <li key={r.id} className="space-y-1 rounded-xl border border-gray-200 p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="truncate font-bold">
                {r.buildingName ?? "건물 정보 없음"} {floorLabel(r.floor)}{" "}
                {r.gender ? GENDER_LABEL[r.gender] : ""}
              </p>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${status.className}`}
              >
                {status.label}
              </span>
            </div>
            <p className="text-xs text-gray-400">{timeAgo(r.createdAt)}</p>
            {r.status === "CLOSED" && r.rejectReason && (
              <p className="text-xs text-rose-600">사유: {r.rejectReason}</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** 로그아웃·탈퇴 뒤에는 로그인 전 첫 화면으로 간다 */
function AccountActions() {
  const router = useRouter();
  const { run, pending, error } = useAction();
  const [confirmWithdraw, setConfirmWithdraw] = useState(false);
  const goHome = () => router.replace("/");

  return (
    <section className="space-y-3 border-t border-gray-100 pt-5">
      <button
        type="button"
        disabled={pending}
        onClick={() => run(logout, goHome)}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-gray-100 py-3 font-bold text-gray-700 transition hover:bg-gray-200 disabled:opacity-50"
      >
        <LogOut size={16} /> 로그아웃
      </button>

      {confirmWithdraw ? (
        <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3">
          <p className="text-xs font-bold text-rose-700">
            정말 탈퇴할까요? 같은 카카오 계정으로는 다시 가입할 수 없어요.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmWithdraw(false)}
              className="flex-1 rounded-lg bg-white py-2 text-xs font-bold text-gray-600"
            >
              취소
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => withdraw({ confirm: true }), goHome)}
              className="flex-1 rounded-lg bg-rose-600 py-2 text-xs font-bold text-white disabled:opacity-50"
            >
              탈퇴하기
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirmWithdraw(true)}
          className="w-full text-center text-xs text-gray-400 hover:underline"
        >
          회원 탈퇴
        </button>
      )}
      {error && <p className="text-xs text-rose-600">{error}</p>}
    </section>
  );
}
