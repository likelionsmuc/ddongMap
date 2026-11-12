import { contentBlocked } from "./errors";

/**
 * 욕설·비방·신상정보 필터 (요구사항 6-5).
 * 완벽한 필터는 불가능하므로 명백한 경우만 저장 전에 막고, 나머지는 이용자 신고(3회 블라인드)로 처리한다.
 */
const BANNED_WORDS = [
  "시발",
  "씨발",
  "씨바",
  "ㅅㅂ",
  "ㅆㅂ",
  "병신",
  "ㅂㅅ",
  "븅신",
  "좆",
  "존나",
  "ㅈㄴ",
  "개새끼",
  "개새기",
  "새끼",
  "미친놈",
  "미친년",
  "닥쳐",
  "느금",
  "니애미",
  "애미",
  "애비",
  "fuck",
  "shit",
];

/** 금칙어를 포함하지만 평범한 단어 — 검사 전에 지운다 (예: "시발점") */
const ALLOWED_WORDS = ["시발점", "시발역", "새끼손가락", "새끼발가락"];

/** 휴대폰 번호 (010-1234-5678, 01012345678, 010 1234 5678) */
const PHONE_PATTERN = /01[016789][\s.-]?\d{3,4}[\s.-]?\d{4}/;
/** 학번처럼 보이는 8~10자리 숫자 */
const STUDENT_ID_PATTERN = /(?<!\d)\d{8,10}(?!\d)/;
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

export type BlockReason = "BANNED_WORD" | "PHONE" | "STUDENT_ID" | "EMAIL";

/** 띄어쓰기·특수문자를 끼워 넣어 피하는 경우("시 발", "시.발")까지 잡기 위해 정규화 */
function normalizeForWords(text: string) {
  return text.toLowerCase().replace(/[\s.,_\-~!@#$%^&*()+=?/\\|'"`:;<>[\]{}]/g, "");
}

export function findBlockedContent(text: string): BlockReason | null {
  const normalized = ALLOWED_WORDS.reduce(
    (acc, word) => acc.replaceAll(word, ""),
    normalizeForWords(text),
  );
  if (BANNED_WORDS.some((word) => normalized.includes(word))) return "BANNED_WORD";
  if (PHONE_PATTERN.test(text)) return "PHONE";
  if (EMAIL_PATTERN.test(text)) return "EMAIL";
  if (STUDENT_ID_PATTERN.test(text)) return "STUDENT_ID";
  return null;
}

const MESSAGES: Record<BlockReason, string> = {
  BANNED_WORD: "욕설이나 비방 표현은 쓸 수 없어요.",
  PHONE: "전화번호 같은 개인정보는 쓸 수 없어요.",
  STUDENT_ID: "학번 같은 개인정보는 쓸 수 없어요.",
  EMAIL: "이메일 같은 개인정보는 쓸 수 없어요.",
};

/** 걸리면 422 CONTENT_BLOCKED 를 던진다. null/빈 문자열은 통과. */
export function assertCleanContent(text: string | null | undefined) {
  if (!text) return;
  const reason = findBlockedContent(text);
  if (reason) throw contentBlocked(MESSAGES[reason]);
}
