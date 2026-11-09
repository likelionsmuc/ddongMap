import { sql } from "drizzle-orm";
import { connection } from "next/server";

import { getDb } from "@/db";
import { apiError } from "@/lib/api";

/** GET /api/health — 서버/DB 연결 상태 확인 */
export async function GET() {
  await connection(); // 빌드 시 프리렌더링하지 않고 요청 시점에 실행

  try {
    await getDb().execute(sql`SELECT 1`);
    return Response.json({ status: "ok", db: "up" });
  } catch (error) {
    console.error("[health] DB 연결 실패", error);
    return apiError(503, "DB_UNAVAILABLE", "DB 에 연결할 수 없습니다.");
  }
}
