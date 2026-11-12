import { requireUser } from "@/features/auth/session";
import { handleRoute } from "@/lib/api";

/** GET /api/me — 로그인한 본인 정보 (성별이 null 이면 프론트에서 성별 선택 화면) */
export async function GET() {
  return handleRoute(async () => {
    const { id, nickname, role, gender } = await requireUser();
    return Response.json({ id, nickname, role, gender });
  });
}
