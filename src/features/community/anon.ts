/** 게시글 스레드 안 익명 번호. 글쓴이 = 1, 처음 댓글 다는 사람부터 2, 3 … */
export const POST_AUTHOR_ANON_NO = 1;

export function anonLabel(anonNo: number) {
  return `익명 ${String(anonNo).padStart(2, "0")}`;
}

/** 이미 번호가 있으면 그대로, 없으면 지금까지 쓴 최대 번호 + 1 */
export function nextAnonNo(existing: number | null, maxInThread: number | null) {
  return existing ?? (maxInThread ?? 0) + 1;
}

export type Author = { label: string; isPostAuthor: boolean; isMine: boolean };

export function toAuthor(anonNo: number, isMine: boolean): Author {
  return {
    label: anonLabel(anonNo),
    isPostAuthor: anonNo === POST_AUTHOR_ANON_NO,
    isMine,
  };
}

/** 삭제·블라인드된 댓글은 순서 유지를 위해 자리만 남긴다 */
export const DELETED_COMMENT_AUTHOR: Author = {
  label: "삭제된 댓글",
  isPostAuthor: false,
  isMine: false,
};
