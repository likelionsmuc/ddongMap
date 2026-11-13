import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";

import type { ServerEnv } from "@/lib/env";

import * as schema from "./schema";

/**
 * DB 커넥션 풀 + drizzle 클라이언트.
 * server-only 가 없는 파일이라 scripts/ (시드·관리자 지정) 에서도 쓴다. 앱 코드는 getDb() 를 쓸 것.
 */
export function createDbClient(env: ServerEnv, connectionLimit = 5) {
  const pool = mysql.createPool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    ssl: env.DB_SSL ? { minVersion: "TLSv1.2", rejectUnauthorized: true } : undefined,
    connectionLimit,
  });
  return { pool, db: drizzle(pool, { schema, mode: "default" }) };
}

export type Db = ReturnType<typeof createDbClient>["db"];
