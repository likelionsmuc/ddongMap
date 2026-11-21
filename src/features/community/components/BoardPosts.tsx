"use client";

import { MessageSquare, Send, ThumbsUp, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { useAction } from "@/features/auth/components/useAction";
import { useApi, type Jsonify } from "@/lib/clientApi";
import { timeAgo } from "@/lib/format";

import { createComment, createPost, deletePost, toggleLike } from "../actions";
import type { PostDetail, PostListItem } from "../queries";

type Post = Jsonify<PostListItem>;
type PostPage = { items: Post[]; nextCursor: number | null };

/**
 * 건물 × 층 × 내 성별 게시판. 로그인 + 성별 설정 후에만 렌더링한다 (AuthGate needGender 안쪽).
 * compact 는 건물 상세 모달 안에서 쓰는 모양.
 */
export function BoardPosts({
  buildingId,
  floor,
  placeholder,
  compact = false,
}: {
  buildingId: number;
  floor: string;
  placeholder: string;
  compact?: boolean;
}) {
  const { data, error, reload, mutate } = useApi<PostPage>(
    `/api/communities/${buildingId}/${encodeURIComponent(floor)}/posts`,
  );
  const [content, setContent] = useState("");
  const { run, pending, error: writeError } = useAction();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    run(
      () => createPost({ buildingId, floor, content: content.trim() }),
      () => {
        setContent("");
        reload();
      },
    );
  };

  const updatePost = (id: number, patch: Partial<Post>) =>
    mutate((page) => ({
      ...page,
      items: page.items.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));

  return (
    <div className="space-y-2.5">
      <form onSubmit={submit} className={compact ? "flex flex-col gap-2" : "flex gap-2"}>
        <input
          type="text"
          maxLength={500}
          placeholder={placeholder}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className={`focus:border-brand-500 flex-1 border text-xs focus:outline-none ${
            compact ? "rounded-xl p-2.5" : "rounded-lg p-2"
          }`}
        />
        <button
          type="submit"
          disabled={pending || !content.trim()}
          className={`bg-brand-600 hover:bg-brand-700 flex items-center justify-center gap-1 text-xs font-bold text-white transition disabled:opacity-50 ${
            compact ? "rounded-xl px-4 py-2.5" : "rounded-lg px-3"
          }`}
        >
          <Send size={compact ? 13 : 12} /> 등록
        </button>
      </form>
      {writeError && <p className="text-[11px] text-rose-600">{writeError}</p>}

      {error && <p className="text-[11px] text-rose-500">{error.message}</p>}
      {data?.items.length === 0 && (
        <p className="py-4 text-center text-[11px] text-gray-400">
          아직 글이 없어요. 첫 소식을 남겨 주세요!
        </p>
      )}
      {data?.items.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          onChange={(patch) => updatePost(post.id, patch)}
          onDeleted={reload}
        />
      ))}
    </div>
  );
}

function PostCard({
  post,
  onChange,
  onDeleted,
}: {
  post: Post;
  onChange: (patch: Partial<Post>) => void;
  onDeleted: () => void;
}) {
  const { run, pending, error } = useAction();
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-1.5 rounded-xl border border-gray-200 bg-white p-3 text-xs shadow-sm">
      <div className="flex items-center justify-between text-[10px] text-gray-400">
        <span className="text-brand-600 font-bold">
          {post.author.label}
          {post.author.isMine && " (나)"}
        </span>
        <span>{timeAgo(post.createdAt)}</span>
      </div>
      <p className="text-xs font-medium whitespace-pre-wrap text-gray-800">{post.content}</p>
      <div className="flex gap-3 pt-1 text-[10px] text-gray-400">
        <button
          type="button"
          disabled={pending || post.author.isMine}
          onClick={() =>
            run(
              () => toggleLike({ targetType: "POST", targetId: post.id, liked: !post.likedByMe }),
              onChange,
            )
          }
          className={`hover:text-brand-600 flex items-center gap-0.5 disabled:hover:text-gray-400 ${
            post.likedByMe ? "text-brand-600 font-bold" : ""
          }`}
        >
          <ThumbsUp size={10} /> {post.likeCount}
        </button>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="hover:text-brand-600 flex items-center gap-0.5"
        >
          <MessageSquare size={10} /> {post.commentCount}
        </button>
        {post.author.isMine && (
          <button
            type="button"
            disabled={pending}
            aria-label="글 삭제"
            onClick={() => run(() => deletePost({ postId: post.id }), onDeleted)}
            className="ml-auto hover:text-rose-500"
          >
            <Trash2 size={11} />
          </button>
        )}
      </div>
      {error && <p className="text-[11px] text-rose-600">{error}</p>}
      {open && (
        <Comments
          postId={post.id}
          onCommented={() => onChange({ commentCount: post.commentCount + 1 })}
        />
      )}
    </div>
  );
}

function Comments({ postId, onCommented }: { postId: number; onCommented: () => void }) {
  const { data, error, reload } = useApi<Jsonify<PostDetail>>(`/api/posts/${postId}`);
  const [content, setContent] = useState("");
  const { run, pending, error: writeError } = useAction();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    run(
      () => createComment({ postId, content: content.trim() }),
      () => {
        setContent("");
        reload();
        onCommented();
      },
    );
  };

  return (
    <div className="mt-2 space-y-1.5 border-t pt-2">
      {error && <p className="text-[11px] text-rose-500">{error.message}</p>}
      {data?.comments.map((c) => (
        <div key={c.id} className="rounded-lg bg-gray-50 px-2 py-1.5">
          <span
            className={`mr-1 text-[10px] font-bold ${c.isDeleted ? "text-gray-300" : "text-brand-600"}`}
          >
            {c.author.label}
            {c.author.isPostAuthor && " (글쓴이)"}
          </span>
          {c.content && <span className="text-[11px] text-gray-700">{c.content}</span>}
        </div>
      ))}
      <form onSubmit={submit} className="flex gap-1.5">
        <input
          type="text"
          maxLength={300}
          placeholder="댓글 달기"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="focus:border-brand-500 flex-1 rounded-lg border p-1.5 text-[11px] focus:outline-none"
        />
        <button
          type="submit"
          disabled={pending || !content.trim()}
          className="bg-brand-600 rounded-lg px-2.5 text-[11px] font-bold text-white disabled:opacity-50"
        >
          등록
        </button>
      </form>
      {writeError && <p className="text-[11px] text-rose-600">{writeError}</p>}
    </div>
  );
}
