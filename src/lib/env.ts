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
