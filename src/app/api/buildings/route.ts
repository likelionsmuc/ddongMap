import { listBuildings } from "@/features/map/queries";
import { handleRoute } from "@/lib/api";

/** GET /api/buildings — 교내 건물과 층 목록 (지도 필터, 커뮤니티 층 선택) */
export async function GET() {
  return handleRoute(async () => Response.json(await listBuildings()));
}
