import "server-only";

import { getServerEnv } from "@/lib/env";

import { createDbClient, type Db } from "./client";

export type { Db };

// 개발 모드의 HMR 로 모듈이 다시 로드돼도 커넥션 풀을 새로 만들지 않도록 globalThis 에 보관
const globalForDb = globalThis as unknown as { __ddongmapDb?: Db };

/** DB 클라이언트. 서버 코드(queries.ts, actions.ts, route.ts)에서만 사용할 것. */
export function getDb(): Db {
  globalForDb.__ddongmapDb ??= createDbClient(getServerEnv()).db;
  return globalForDb.__ddongmapDb;
}
