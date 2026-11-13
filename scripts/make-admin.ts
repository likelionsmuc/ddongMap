/**
 * 관리자 지정 / 해제
 *   npm run make-admin -- <userId>           → ADMIN
 *   npm run make-admin -- <userId> --revoke  → USER
 * userId 는 그 사람이 로그인한 뒤 GET /api/me 의 id 로 확인한다.
 * 관리자를 만드는 API 는 일부러 두지 않았다 (첫 관리자는 API 로 만들 수 없고, 권한 상승 경로를 줄이기 위해).
 */
import { eq } from "drizzle-orm";

import { users } from "@/db/schema";

import { connectDb, runScript } from "./db";

runScript(async () => {
  const args = process.argv.slice(2);
  const userId = Number(args.find((a) => !a.startsWith("--")));
  const role = args.includes("--revoke") ? "USER" : "ADMIN";
  if (!Number.isSafeInteger(userId) || userId <= 0) {
    throw new Error("사용법: npm run make-admin -- <userId> [--revoke]");
  }

  const { db, pool } = connectDb();
  try {
    const [user] = await db
      .select({
        nickname: users.nickname,
        role: users.role,
        deletedAt: users.deletedAt,
        suspendedAt: users.suspendedAt,
      })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user || user.deletedAt) throw new Error(`사용자 #${userId} 가 없거나 탈퇴했습니다.`);
    if (user.role === role) {
      console.log(`#${userId} ${user.nickname} 은(는) 이미 ${role} 입니다.`);
      return;
    }
    await db.update(users).set({ role }).where(eq(users.id, userId));
    console.log(`#${userId} ${user.nickname}: ${user.role} → ${role}`);
    if (user.suspendedAt)
      console.warn("⚠️ 정지된 계정입니다. 정지를 풀기 전에는 로그인할 수 없습니다.");
  } finally {
    await pool.end();
  }
});
