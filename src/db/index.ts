import "server-only";

import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import { getServerEnv } from "@/lib/env";

import * as schema from "./schema";

function createDb() {
  const env = getServerEnv();
  const pool = mysql.createPool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    ssl: env.DB_SSL ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined,
    connectionLimit: 5,
  });
  return drizzle(pool, { schema, mode: "default" });
}

export type Db = ReturnType<typeof createDb>;

// 개발 모드의 HMR 로 모듈이 다시 로드돼도 커넥션 풀을 새로 만들지 않도록 globalThis 에 보관
const globalForDb = globalThis as unknown as { __ddongmapDb?: Db };

/** DB 클라이언트. 서버 코드(queries.ts, actions.ts, route.ts)에서만 사용할 것. */
export function getDb(): Db {
  globalForDb.__ddongmapDb ??= createDb();
  return globalForDb.__ddongmapDb;
}
