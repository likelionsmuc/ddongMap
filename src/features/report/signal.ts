import type { ReportType, SignalLevel } from "@/db/schema";

/**
 * 위험 신호등 계산 (API 명세서 10장). 초기값이라 운영하며 조정한다.
 *   점수 = Σ 유형 가중치 × 인원 보정 × 시간 감쇄
 */
export const REPORT_WEIGHTS: Record<ReportType, number> = {
  FACILITY_BROKEN: 3,
  DIRTY: 2,
  BIDET_BROKEN: 2,
  NO_PAPER: 1.5,
  NO_SOAP: 1,
  ETC: 1,
};

const HOUR = 60 * 60 * 1000;
/** 3시간마다 영향이 절반으로 */
export const DECAY_HALF_LIFE_MS = 3 * HOUR;
/** 24시간 넘게 새 합류가 없으면 점수에서 뺀다 */
export const REPORT_EXPIRE_MS = 24 * HOUR;
/** 저장된 신호등이 이보다 오래됐으면 시간 감쇄를 반영해 다시 계산 */
export const SIGNAL_STALE_MS = 15 * 60 * 1000;
/** 같은 문제를 알린 사람이 많을수록 가중 (최대 3배) */
const MAX_CROWD_BONUS_PEOPLE = 4;

export type OpenReportForSignal = {
  type: ReportType;
  duplicateCount: number;
  lastReportedAt: Date;
};

export function reportScore(report: OpenReportForSignal, now: Date): number {
  // 서버 시계 차이로 미래 시각이 찍혀도 음수 경과 시간이 되지 않도록
  const ageMs = Math.max(0, now.getTime() - report.lastReportedAt.getTime());
  if (ageMs > REPORT_EXPIRE_MS) return 0;
  const extraPeople = Math.min(Math.max(report.duplicateCount - 1, 0), MAX_CROWD_BONUS_PEOPLE);
  const crowd = 1 + 0.5 * extraPeople;
  const decay = 0.5 ** (ageMs / DECAY_HALF_LIFE_MS);
  return REPORT_WEIGHTS[report.type] * crowd * decay;
}

export function signalScore(reports: OpenReportForSignal[], now: Date): number {
  return reports.reduce((sum, r) => sum + reportScore(r, now), 0);
}

export function scoreToLevel(score: number): SignalLevel {
  if (score < 1) return "GREEN";
  if (score < 3) return "YELLOW";
  if (score < 6) return "ORANGE";
  return "RED";
}

export function computeSignal(reports: OpenReportForSignal[], now: Date): SignalLevel {
  return scoreToLevel(signalScore(reports, now));
}

/**
 * 다시 계산이 필요한지. GREEN 은 새 제보가 들어올 때만 바뀌므로(그때 바로 다시 계산) 시간이 지나도 그대로 둔다.
 */
export function needsSignalRefresh(level: SignalLevel, updatedAt: Date | null, now: Date): boolean {
  if (level === "GREEN") return false;
  return !updatedAt || now.getTime() - updatedAt.getTime() > SIGNAL_STALE_MS;
}
