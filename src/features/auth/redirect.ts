/**
 * 로그인 후 돌아갈 경로. 같은 사이트 안의 경로만 허용해서 오픈 리다이렉트(피싱 사이트로 보내기)를 막는다.
 * "/toilets/1" ✅  "//evil.com" ❌  "https://evil.com" ❌  "/\evil.com" ❌
 */
export function safeRedirectPath(value: string | null | undefined): string {
  if (!value) return "/";
  if (!value.startsWith("/")) return "/";
  if (value.startsWith("//") || value.startsWith("/\\")) return "/";
  // 제어문자(줄바꿈 등)로 헤더를 깨뜨리는 경우 방지
  if (/[\u0000-\u001f\u007f]/.test(value)) return "/";
  if (value.length > 500) return "/";
  return value;
}
