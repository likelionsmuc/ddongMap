"use client";

import { Star, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import type { ReviewTag } from "@/db/schema";
import { AuthGate } from "@/features/auth/components/AuthGate";
import { useAction } from "@/features/auth/components/useAction";
import { useApi, type Jsonify } from "@/lib/clientApi";
import { timeAgo } from "@/lib/format";

import { deleteReview, upsertReview } from "../actions";
import type { ReviewItem } from "../queries";

const TAG_LABEL: Record<ReviewTag, string> = {
  CLEAN: "깨끗해요",
  HAS_PAPER: "휴지 있음",
  HAS_BIDET: "비데 있음",
  HAS_LOCK: "잠금 잘 됨",
  NO_PAPER: "휴지 없음",
  DIRTY: "더러워요",
  LONG_LINE: "줄 길어요",
};
const TAGS = Object.keys(TAG_LABEL) as ReviewTag[];
const MAX_TAGS = 5;

type Review = Jsonify<ReviewItem>;
type ReviewPage = {
  summary: { average: number | null; count: number } | null;
  myReview: Review | null;
  items: Review[];
  nextCursor: number | null;
};

/** 화장실 리뷰 목록 + 내 리뷰 작성/수정/삭제 */
export function ToiletReviews({
  toiletId,
  onChanged,
}: {
  toiletId: number;
  onChanged: () => void;
}) {
  const { data, error, reload } = useApi<ReviewPage>(`/api/toilets/${toiletId}/reviews`);
  const afterChange = () => {
    reload();
    onChanged();
  };

  return (
    <div className="space-y-3">
      <h4 className="text-xs font-bold text-gray-800">
        ⭐ 실시간 리뷰 ({data?.summary?.count ?? 0})
        {data?.summary?.average != null && (
          <span className="ml-1 text-amber-500">평균 ★ {data.summary.average.toFixed(1)}</span>
        )}
      </h4>

      <AuthGate reason="로그인하면 리뷰를 남길 수 있어요.">
        {data && (
          <ReviewForm
            // 다른 화장실·내 리뷰 갱신 시 입력값을 새로 채운다
            key={`${toiletId}:${data.myReview?.id ?? 0}:${data.myReview?.updatedAt ?? ""}`}
            toiletId={toiletId}
            myReview={data.myReview}
            onDone={afterChange}
          />
        )}
      </AuthGate>

      {error && <p className="text-[11px] text-rose-500">{error.message}</p>}
      {data && data.items.length === 0 && (
        <p className="py-2 text-center text-[11px] text-gray-400">첫 리뷰를 남겨 주세요!</p>
      )}
      <div className="space-y-2.5">
        {data?.items.map((rev) => (
          <div key={rev.id} className="space-y-1 rounded-xl border border-gray-200 bg-gray-50 p-3">
            <div className="flex justify-between text-xs text-gray-500">
              <span className="text-brand-600 font-bold">
                {rev.author.isMine ? "내 리뷰" : rev.author.label} • {timeAgo(rev.createdAt)}
              </span>
              <span className="font-bold text-amber-500">★ {rev.rating}</span>
            </div>
            {rev.content && (
              <p className="text-xs leading-relaxed font-medium text-gray-800">{rev.content}</p>
            )}
            {rev.tags.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {rev.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded bg-white px-1.5 py-0.5 text-[10px] text-gray-500"
                  >
                    #{TAG_LABEL[tag]}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function ReviewForm({
  toiletId,
  myReview,
  onDone,
}: {
  toiletId: number;
  myReview: Review | null;
  onDone: () => void;
}) {
  const [rating, setRating] = useState(myReview?.rating ?? 0);
  const [content, setContent] = useState(myReview?.content ?? "");
  const [tags, setTags] = useState<ReviewTag[]>(myReview?.tags ?? []);
  const { run, pending, error } = useAction();

  const toggleTag = (tag: ReviewTag) =>
    setTags((prev) =>
      prev.includes(tag)
        ? prev.filter((t) => t !== tag)
        : prev.length < MAX_TAGS
          ? [...prev, tag]
          : prev,
    );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (rating === 0) return;
    run(
      () => upsertReview({ toiletId, rating, content: content.trim() || undefined, tags }),
      onDone,
    );
  };

  return (
    <form
      onSubmit={submit}
      className="border-brand-100 bg-brand-50/50 space-y-2 rounded-xl border p-3"
    >
      <div className="flex items-center justify-between">
        <span className="text-brand-900 text-[11px] font-bold">
          {myReview ? "내 리뷰 수정" : "리뷰 남기기"}
        </span>
        <div className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={`${n}점`}
              onClick={() => setRating(n)}
              className="p-0.5"
            >
              <Star
                size={18}
                className={n <= rating ? "fill-amber-400 text-amber-400" : "text-gray-300"}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-1">
        {TAGS.map((tag) => (
          <button
            key={tag}
            type="button"
            onClick={() => toggleTag(tag)}
            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${
              tags.includes(tag)
                ? "border-brand-600 bg-brand-600 text-white"
                : "border-brand-200 text-brand-700 bg-white"
            }`}
          >
            {TAG_LABEL[tag]}
          </button>
        ))}
      </div>
      <input
        type="text"
        maxLength={300}
        placeholder="한 줄 리뷰 (선택)"
        value={content}
        onChange={(e) => setContent(e.target.value)}
        className="focus:border-brand-500 w-full rounded-lg border bg-white p-2 text-xs focus:outline-none"
      />
      {error && <p className="text-[11px] text-rose-600">{error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={pending || rating === 0}
          className="bg-brand-600 hover:bg-brand-700 flex-1 rounded-lg py-2 text-xs font-bold text-white disabled:opacity-50"
        >
          {rating === 0 ? "별점을 골라 주세요" : myReview ? "수정하기" : "등록하기"}
        </button>
        {myReview && (
          <button
            type="button"
            aria-label="내 리뷰 삭제"
            disabled={pending}
            onClick={() => run(() => deleteReview({ reviewId: myReview.id }), onDone)}
            className="rounded-lg bg-white px-3 text-gray-400 hover:text-rose-500 disabled:opacity-50"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </form>
  );
}
