import { requireUser } from "@/features/auth/session";
import { listToiletRequestsByUser } from "@/features/toilet/queries";
import { handleRoute } from "@/lib/api";

/** GET /api/me/toilet-requests — 내 화장실 등록 요청 (반려되면 status CLOSED + rejectReason) */
export async function GET() {
  return handleRoute(async () => {
    const user = await requireUser();
    return Response.json(await listToiletRequestsByUser(user.id));
  });
}
