import type { ReportStatus, ReportType } from "@/db/schema";
import { alreadyExists, badRequest, forbidden, invalidState } from "@/lib/errors";

/** 이용자 해결 확인이 이만큼 모이면 RESOLVED */
export const RESOLVE_VOTES_REQUIRED = 2;

export const OPEN_REPORT_STATUSES = ["RECEIVED", "CHECKING"] as const satisfies ReportStatus[];

/** ETC 는 내용이 제각각이라 합치지 않는다 */
export const canMergeReport = (type: ReportType) => type !== "ETC";

export function assertReportFitsToilet(type: ReportType, toilet: { hasBidet: boolean }) {
  if (type === "BIDET_BROKEN" && !toilet.hasBidet) {
    throw badRequest("비데가 없는 화장실이에요.");
  }
}

const STATUS_ORDER: Record<ReportStatus, number> = { RECEIVED: 0, CHECKING: 1, RESOLVED: 2 };

/** 상태는 앞으로만: RECEIVED → CHECKING → RESOLVED (RECEIVED → RESOLVED 허용) */
export function assertStatusTransition(from: ReportStatus, to: ReportStatus) {
  if (STATUS_ORDER[to] <= STATUS_ORDER[from]) {
    throw invalidState(from === to ? "이미 같은 상태예요." : "처리 상태는 되돌릴 수 없어요.");
  }
}

/**
 * 이용자 해결 확인 한 표를 받을 수 있는지 판단하고, 받으면 해결 처리할지 알려준다.
 * - 이미 해결됨 → 400, 제보한 사람 → 403 (자기 제보를 스스로 해결 처리하는 것 방지), 이미 확인함 → 409
 */
export function decideResolveVote(input: {
  status: ReportStatus;
  isReporter: boolean;
  alreadyVoted: boolean;
  currentVotes: number;
}): { resolve: boolean } {
  if (input.status === "RESOLVED") throw invalidState("이미 해결된 제보예요.");
  if (input.isReporter) throw forbidden("내가 제보한 문제는 다른 이용자가 확인해야 해요.");
  if (input.alreadyVoted) throw alreadyExists("이미 해결 확인을 했어요.");
  return { resolve: input.currentVotes + 1 >= RESOLVE_VOTES_REQUIRED };
}

/** 비품 확인(AVAILABLE)·제보 유형 대응 — 비품 확인이 해당 제보의 해결 확인 1표가 된다 */
export const SUPPLY_REPORT_TYPES = {
  paper: "NO_PAPER",
  soap: "NO_SOAP",
  bidet: "BIDET_BROKEN",
} as const satisfies Record<string, ReportType>;
