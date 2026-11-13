"use server";

import { z } from "zod";

import { runAction, type ActionResult } from "@/lib/action";
import { assertCleanContent } from "@/lib/contentFilter";
import { alreadyExists, badRequest, forbidden, invalidState, notFound } from "@/lib/errors";

import {
  findUserForAdmin,
  setUserGenderIfEmpty,
  setUserNickname,
  setUserSuspension,
  WITHDRAWN_NICKNAME,
  withdrawUser,
  type AdminUserView,
} from "./queries";
import {
  setGenderSchema,
  suspendUserSchema,
  unsuspendUserSchema,
  updateProfileSchema,
  withdrawSchema,
  type SetGenderInput,
  type SuspendUserInput,
  type UnsuspendUserInput,
  type UpdateProfileInput,
  type WithdrawInput,
} from "./schemas";
import { endSession, requireAdmin, requireUser } from "./session";
import type { CurrentUser } from "./types";

/** 로그아웃. 이미 로그아웃 상태여도 성공 */
export async function logout(): Promise<ActionResult<null>> {
  return runAction(z.undefined(), undefined, async () => {
    await endSession();
    return null;
  });
}

const GENDER_ONCE = "성별은 한 번만 설정할 수 있어요. 변경은 관리자에게 문의해 주세요.";

/** 성별 최초 1회 설정 (API 명세서 3-5). 이미 있으면 같은 값이어도 409 */
export async function setMyGender(input: SetGenderInput): Promise<ActionResult<CurrentUser>> {
  return runAction(setGenderSchema, input, async ({ gender }) => {
    const user = await requireUser();
    if (user.gender) throw alreadyExists(GENDER_ONCE);
    // 동시에 두 번 눌러도 DB 에서 한 번만 성공한다
    if (!(await setUserGenderIfEmpty(user.id, gender))) throw alreadyExists(GENDER_ONCE);
    return { ...user, gender };
  });
}

/**
 * 닉네임 + (아직 없으면) 성별 설정 (API 명세서 3-5-1). 첫 로그인 화면과 내 정보에서 쓴다.
 * 성별은 이미 정해져 있으면 보내지 않거나 같은 값만 보낼 수 있다.
 */
export async function updateMyProfile(
  input: UpdateProfileInput,
): Promise<ActionResult<CurrentUser>> {
  return runAction(updateProfileSchema, input, async ({ nickname, gender }) => {
    const user = await requireUser();
    assertCleanContent(nickname);
    if (nickname === WITHDRAWN_NICKNAME) throw badRequest("쓸 수 없는 닉네임이에요.");
    if (gender && user.gender && gender !== user.gender) throw alreadyExists(GENDER_ONCE);
    // 성별을 먼저 정한다: 동시 요청으로 실패하면 닉네임도 바꾸지 않는다
    if (gender && !user.gender && !(await setUserGenderIfEmpty(user.id, gender))) {
      throw alreadyExists(GENDER_ONCE);
    }
    await setUserNickname(user.id, nickname);
    return { ...user, nickname, gender: user.gender ?? gender ?? null };
  });
}

/** 회원 탈퇴 (API 명세서 3-6). 같은 카카오 계정으로는 다시 가입할 수 없다 */
export async function withdraw(input: WithdrawInput): Promise<ActionResult<null>> {
  return runAction(withdrawSchema, input, async () => {
    const user = await requireUser();
    await withdrawUser(user.id, new Date());
    await endSession();
    return null;
  });
}

type SuspensionView = Pick<AdminUserView, "id" | "suspendedAt" | "suspendReason">;

/** 정지할 수 있는 대상인지 확인한다. 관리자끼리 서로 정지해 운영이 막히는 일을 막는다 */
async function loadSuspendTarget(userId: number) {
  const target = await findUserForAdmin(userId);
  if (!target || target.deletedAt) throw notFound("사용자를 찾을 수 없습니다.");
  if (target.role === "ADMIN") throw forbidden("관리자는 정지할 수 없습니다.");
  return target;
}

/** 사용자 정지 (관리자, API 명세서 3-8). 정지되면 기존 세션도 바로 막힌다 */
export async function suspendUser(input: SuspendUserInput): Promise<ActionResult<SuspensionView>> {
  return runAction(suspendUserSchema, input, async ({ userId, reason }) => {
    await requireAdmin();
    const target = await loadSuspendTarget(userId);
    if (target.suspendedAt) throw invalidState("이미 정지된 사용자입니다.");
    const at = new Date();
    await setUserSuspension(userId, { at, reason });
    return { id: userId, suspendedAt: at, suspendReason: reason };
  });
}

/** 정지 해제 (관리자) */
export async function unsuspendUser(
  input: UnsuspendUserInput,
): Promise<ActionResult<SuspensionView>> {
  return runAction(unsuspendUserSchema, input, async ({ userId }) => {
    await requireAdmin();
    const target = await loadSuspendTarget(userId);
    if (!target.suspendedAt) throw invalidState("정지된 사용자가 아닙니다.");
    await setUserSuspension(userId, null);
    return { id: userId, suspendedAt: null, suspendReason: null };
  });
}
