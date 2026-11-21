"use client";

import { useState, type FormEvent } from "react";

import type { UserGender } from "@/db/schema";

import { updateMyProfile } from "../actions";
import { NICKNAME_MAX, NICKNAME_MIN } from "../schemas";
import { useMe } from "./MeProvider";
import { useAction } from "./useAction";

const GENDER_CHOICES: { gender: UserGender; label: string; on: string }[] = [
  { gender: "FEMALE", label: "여자", on: "border-pink-500 bg-pink-500 text-white" },
  { gender: "MALE", label: "남자", on: "border-blue-600 bg-blue-600 text-white" },
];

/**
 * 처음 로그인했을 때 뜨는 창: 닉네임 + 성별.
 * 닉네임은 카카오 이름으로 미리 채워 두고, 성별은 아직 없을 때만 묻는다 (한 번 정하면 못 바꾼다).
 * "나중에" 를 누르면 이번 방문 동안은 다시 안 뜬다. 성별은 커뮤니티를 쓸 때 다시 물어본다.
 */
export function Onboarding({ onClose }: { onClose: () => void }) {
  const { me, update } = useMe();
  const [nickname, setNickname] = useState(me?.nickname ?? "");
  const [gender, setGender] = useState<UserGender | null>(null);
  const { run, pending, error } = useAction();
  if (!me) return null;

  const askGender = !me.gender;
  const trimmed = nickname.trim();
  const missing =
    trimmed.length < NICKNAME_MIN
      ? `닉네임을 ${NICKNAME_MIN}자 이상 적어 주세요`
      : askGender && !gender
        ? "성별을 골라 주세요"
        : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (missing) return;
    run(
      () => updateMyProfile({ nickname: trimmed, ...(askGender && gender ? { gender } : {}) }),
      (user) => {
        update(user);
        onClose();
      },
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-[2px] sm:items-center sm:p-4"
    >
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-5 rounded-t-[28px] bg-white p-6 shadow-2xl sm:rounded-3xl"
      >
        <div>
          <h2 id="onboarding-title" className="text-lg font-bold text-gray-900">
            반가워요!
          </h2>
          <p className="mt-1 text-xs text-gray-500">시작하기 전에 두 가지만 정해 주세요.</p>
        </div>

        <section className="space-y-1.5">
          <label htmlFor="onboarding-nickname" className="text-xs font-bold text-gray-700">
            닉네임
          </label>
          <input
            id="onboarding-nickname"
            type="text"
            autoFocus
            maxLength={NICKNAME_MAX}
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            className="focus:border-brand-500 w-full rounded-lg border border-gray-300 p-2.5 text-sm focus:outline-none"
          />
          <p className="text-[11px] text-gray-400">
            {NICKNAME_MIN}~{NICKNAME_MAX}자 · 나중에 내 정보에서 바꿀 수 있어요. 리뷰·커뮤니티 글은
            닉네임 없이 익명으로 올라가요.
          </p>
        </section>

        {askGender && (
          <section className="space-y-1.5">
            <span className="text-xs font-bold text-gray-700">성별</span>
            <div className="flex gap-2">
              {GENDER_CHOICES.map((g) => (
                <button
                  key={g.gender}
                  type="button"
                  aria-pressed={gender === g.gender}
                  onClick={() => setGender(g.gender)}
                  className={`flex-1 rounded-lg border py-2.5 text-sm font-bold ${
                    gender === g.gender ? g.on : "border-gray-200 bg-gray-50 text-gray-500"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-gray-400">
              커뮤니티가 성별 게시판으로 나뉘어 있어요. 한 번 정하면 바꿀 수 없어요 (관리자 문의).
            </p>
          </section>
        )}

        {error && <p className="text-xs text-rose-600">{error}</p>}
        <div className="space-y-2">
          <button
            type="submit"
            disabled={pending || missing !== null}
            className="bg-brand-600 hover:bg-brand-700 w-full rounded-xl py-3 text-sm font-bold text-white shadow transition disabled:opacity-50"
          >
            {pending ? "저장하는 중…" : (missing ?? "시작하기")}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-1 text-center text-xs text-gray-400 hover:underline"
          >
            나중에 할게요
          </button>
        </div>
      </form>
    </div>
  );
}
