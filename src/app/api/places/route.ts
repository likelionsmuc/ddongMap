import type { NextRequest } from "next/server";

import { requireUser } from "@/features/auth/session";
import { lookupPlace } from "@/features/map/kakaoLocal";
import { placeLookupSchema } from "@/features/toilet/schemas";
import { handleRoute, parseOrThrow, searchParamsToObject } from "@/lib/api";

/**
 * GET /api/places?lat=..&lng=.. — 등록 화면에서 핀을 둔 곳의 주소 + 건물 이름 추천.
 * 카카오 로컬 API 사용량을 쓰므로 로그인한 사용자에게만 응답한다.
 * 위치는 조회에만 쓰고 저장하지 않는다.
 */
export async function GET(request: NextRequest) {
  return handleRoute(async () => {
    await requireUser();
    const query = parseOrThrow(
      placeLookupSchema,
      searchParamsToObject(request.nextUrl.searchParams),
    );
    return Response.json(await lookupPlace({ latitude: query.lat, longitude: query.lng }));
  });
}
