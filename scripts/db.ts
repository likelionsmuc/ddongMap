import { loadEnvConfig } from "@next/env";

import { createDbClient } from "@/db/client";
import { getServerEnv } from "@/lib/env";

/** Next.js 와 같은 규칙으로 .env / .env.local 을 읽어 DB 에 연결한다. 끝나면 pool.end() 할 것 */
export function connectDb() {
  loadEnvConfig(process.cwd());
  const env = getServerEnv();
  // 공용 DB 에 쓰는 스크립트라 어느 DB 에 쓰는지 꼭 보여 준다
  console.log(`대상 DB: ${env.DB_NAME}`);
  return createDbClient(env, 1);
}

/** 스크립트 공통 실행: 에러면 메시지만 보여 주고 종료 코드 1 */
export function runScript(main: () => Promise<void>) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
