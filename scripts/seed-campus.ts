/**
 * 캠퍼스 건물·화장실 시드 (API 명세서 12장 5번)
 *   npm run db:seed -- scripts/campus.json --dry-run   → 파일 검증만
 *   npm run db:seed -- scripts/campus.json             → DB 에 반영
 *
 * 여러 번 실행해도 된다: 건물은 이름, 화장실은 key 로 찾아서 있으면 정보만 고친다.
 * 이미 쌓인 별점·비품 상태·신호등·운영 상태(status)는 건드리지 않는다.
 * 파일에서 뺀 건물·화장실은 지우지 않는다 (리뷰·게시글이 걸려 있을 수 있음) — 필요하면 관리자가 CLOSED 처리.
 */
import { readFileSync } from "node:fs";

import { and, eq, inArray } from "drizzle-orm";

import { buildings, toilets } from "@/db/schema";
import { campusSeedSchema, toToiletRows } from "@/db/seed";

import { connectDb, runScript } from "./db";

runScript(async () => {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  if (!file) throw new Error("사용법: npm run db:seed -- <파일.json> [--dry-run]");

  const parsed = campusSeedSchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`);
    throw new Error(`시드 파일 오류\n${lines.join("\n")}`);
  }
  const seed = parsed.data;
  const toiletTotal = seed.buildings.reduce((n, b) => n + b.toilets.length, 0);
  console.log(`파일 확인: 건물 ${seed.buildings.length}개, 화장실 ${toiletTotal}개`);
  if (args.includes("--dry-run")) {
    console.log("--dry-run: DB 에는 쓰지 않았습니다.");
    return;
  }

  const { db, pool } = connectDb();
  const count = { inserted: 0, updated: 0 };
  try {
    // 중간에 실패하면 전부 되돌린다 (반쯤 들어간 상태 방지)
    await db.transaction(async (tx) => {
      // mysql2 는 FOUND_ROWS 플래그를 켜서 affectedRows 로 추가/수정을 구분할 수 없다 → 미리 조회
      const keys = seed.buildings.flatMap((b) => b.toilets.map((t) => t.key));
      const existingRows =
        keys.length === 0
          ? []
          : await tx
              .select({ key: toilets.externalId })
              .from(toilets)
              .where(and(eq(toilets.source, "SEED"), inArray(toilets.externalId, keys)));
      const existing = new Set(existingRows.map((r) => r.key));

      for (const b of seed.buildings) {
        const building = { latitude: b.latitude, longitude: b.longitude, floors: b.floors };
        await tx
          .insert(buildings)
          .values({ name: b.name, ...building })
          .onDuplicateKeyUpdate({ set: building });
        const [{ id }] = await tx
          .select({ id: buildings.id })
          .from(buildings)
          .where(eq(buildings.name, b.name));

        for (const row of toToiletRows(b, id)) {
          const { source: _s, externalId: _e, status: _st, ...info } = row;
          await tx.insert(toilets).values(row).onDuplicateKeyUpdate({ set: info });
          count[existing.has(row.externalId) ? "updated" : "inserted"]++;
        }
      }
    });
    console.log(
      `완료: 건물 ${seed.buildings.length}개 반영, 화장실 추가 ${count.inserted} / 기존 정보 갱신 ${count.updated}`,
    );
  } finally {
    await pool.end();
  }
});
