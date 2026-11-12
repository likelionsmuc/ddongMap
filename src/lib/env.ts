import { z } from "zod";

/**
 * 서버 전용 환경변수. 새 변수를 추가하면 .env.example 도 같은 PR 에서 갱신할 것.
 * (브라우저에 노출할 값은 NEXT_PUBLIC_ 접두사를 붙이고 별도로 관리)
 */
export const serverEnvSchema = z.object({
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().default(4000),
  DB_NAME: z.string().min(1),
  DB_USERNAME: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  /** TiDB Cloud 는 TLS 필수. 로컬 MySQL 을 쓸 때만 false */
  DB_SSL: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

/**
 * 로그인(카카오 + 세션) 환경변수. DB 와 따로 검증해서, 로그인 설정이 없어도 지도 조회는 동작하게 한다.
 */
export const authEnvSchema = z.object({
  /** 세션 쿠키 서명 키. `openssl rand -base64 32` 로 생성 */
  SESSION_SECRET: z.string().min(32),
  /** 카카오 디벨로퍼스 → 앱 키 → REST API 키 */
  KAKAO_REST_API_KEY: z.string().min(1),
  /** 카카오 로그인 → 보안 → Client Secret (사용 설정한 경우만) */
  KAKAO_CLIENT_SECRET: z
    .string()
    .optional()
    .transform((v) => v || undefined),
  /** 카카오 로그인 Redirect URI. 예: http://localhost:3000/api/auth/kakao/callback */
  KAKAO_REDIRECT_URI: z.url(),
});

export type AuthEnv = z.infer<typeof authEnvSchema>;

let authCached: AuthEnv | null | undefined;

/** 설정이 없거나 잘못됐으면 null (호출한 쪽에서 503 처리). 경고는 한 번만 남긴다. */
export function getAuthEnv(): AuthEnv | null {
  if (authCached !== undefined) return authCached;
  const parsed = authEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.warn(
      "[env] 로그인 환경변수가 없거나 잘못되었습니다 (로그인 기능 꺼짐):",
      parsed.error.issues.map((i) => i.path.join(".")).join(", "),
    );
  }
  authCached = parsed.success ? parsed.data : null;
  return authCached;
}

/**
 * 브라우저에 노출되는 값 (NEXT_PUBLIC_). 비밀 값은 절대 여기 두지 않는다.
 * Next.js 가 빌드 때 문자열로 치환하므로 process.env.NEXT_PUBLIC_* 를 직접 적어야 한다.
 */
export const publicEnv = {
  /** 카카오맵 JavaScript 키 — 카카오 디벨로퍼스에서 허용 도메인을 등록해 다른 사이트에서 못 쓰게 막는다 */
  kakaoMapKey: process.env.NEXT_PUBLIC_KAKAO_MAP_KEY ?? "",
};

let cached: ServerEnv | undefined;

/** 처음 호출될 때 검증한다 (빌드 시점에는 DB 환경변수가 없어도 되도록 지연 평가). */
export function getServerEnv(): ServerEnv {
  if (cached) return cached;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`환경변수가 없거나 잘못되었습니다: ${fields} (.env.example 참고)`);
  }
  cached = parsed.data;
  return cached;
}
