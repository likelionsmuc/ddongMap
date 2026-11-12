"use server";

import { z } from "zod";

import { runAction, type ActionResult } from "@/lib/action";
import { alreadyExists } from "@/lib/errors";

import { setUserGenderIfEmpty } from "./queries";
import { setGenderSchema, type SetGenderInput } from "./schemas";
import { endSession, requireUser } from "./session";
import type { CurrentUser } from "./types";

/** 로그아웃. 이미 로그아웃 상태여도 성공 */
export async function logout(): Promise<ActionResult<null>> {
  return runAction(z.undefined(), undefined, async () => {
    await endSession();
    return null;
  });
}

/** 성별 최초 1회 설정 (API 명세서 3-5). 이미 있으면 같은 값이어도 409 */
export async function setMyGender(input: SetGenderInput): Promise<ActionResult<CurrentUser>> {
  return runAction(setGenderSchema, input, async ({ gender }) => {
    const user = await requireUser();
    const message = "성별은 한 번만 설정할 수 있어요. 변경은 관리자에게 문의해 주세요.";
    if (user.gender) throw alreadyExists(message);
    // 동시에 두 번 눌러도 DB 에서 한 번만 성공한다
    if (!(await setUserGenderIfEmpty(user.id, gender))) throw alreadyExists(message);
    return { ...user, gender };
  });
}
