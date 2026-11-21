"use client";

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Droplets,
  MessageSquare,
  Sparkles,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import { useState } from "react";

import type { ReportStatus, ReportType } from "@/db/schema";
import { AuthGate } from "@/features/auth/components/AuthGate";
import { useAction } from "@/features/auth/components/useAction";
import type { Toilet } from "@/features/map/campus";
import { useApi, type Jsonify } from "@/lib/clientApi";
import { timeAgo } from "@/lib/format";

import { confirmReportResolved, createReport } from "../actions";
import type { ReportView } from "../queries";

const REPORT_BUTTONS: { type: ReportType; label: string; icon: LucideIcon; color: string }[] = [
  {
    type: "NO_PAPER",
    label: "휴지 없음",
    icon: XCircle,
    color: "bg-red-50 border-red-200 text-red-700 hover:bg-red-100 [&>svg]:text-red-500",
  },
  {
    type: "FACILITY_BROKEN",
    label: "세면대/변기 고장",
    icon: AlertCircle,
    color:
      "bg-orange-50 border-orange-200 text-orange-700 hover:bg-orange-100 [&>svg]:text-orange-500",
  },
  {
    type: "DIRTY",
    label: "청결 문제",
    icon: AlertTriangle,
    color: "bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100 [&>svg]:text-amber-500",
  },
  {
    type: "NO_SOAP",
    label: "비누 없음",
    icon: Droplets,
    color: "bg-sky-50 border-sky-200 text-sky-700 hover:bg-sky-100 [&>svg]:text-sky-500",
  },
  {
    type: "BIDET_BROKEN",
    label: "비데 고장",
    icon: Sparkles,
    color:
      "bg-violet-50 border-violet-200 text-violet-700 hover:bg-violet-100 [&>svg]:text-violet-500",
  },
  {
    type: "ETC",
    label: "기타",
    icon: MessageSquare,
    color: "bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 [&>svg]:text-slate-500",
  },
];

export const REPORT_TYPE_LABEL = Object.fromEntries(
  REPORT_BUTTONS.map((b) => [b.type, b.label]),
) as Record<ReportType, string>;

const STATUS_LABEL: Record<ReportStatus, string> = {
  RECEIVED: "접수됨",
  CHECKING: "확인 중",
  RESOLVED: "해결됨",
};

type ReportPage = { items: Jsonify<ReportView>[]; nextCursor: number | null };

/**
 * 3초 제보 버튼 + 지금 열려 있는 제보 목록(해결 확인).
 * layout="tab" 은 제보 탭의 세로형 큰 버튼.
 */
export function ReportPanel({
  toilet,
  onReported,
  layout = "row",
}: {
  toilet: Toilet;
  onReported: () => void;
  layout?: "row" | "tab";
}) {
  const reports = useApi<ReportPage>(`/api/toilets/${toilet.id}/reports`);
  const { run, pending, error } = useAction();
  const [etcOpen, setEtcOpen] = useState(false);
  const [etcContent, setEtcContent] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 1800);
  };

  const report = (type: ReportType, content?: string) =>
    run(
      () => createReport({ toiletId: toilet.id, type, content }),
      ({ merged }) => {
        setEtcOpen(false);
        setEtcContent("");
        reports.reload();
        onReported();
        showNotice(merged ? "같은 제보에 힘을 보탰어요!" : "제보가 등록되었어요!");
      },
    );

  const buttons = REPORT_BUTTONS.filter((b) => b.type !== "BIDET_BROKEN" || toilet.hasBidet);

  return (
    <div className="space-y-4">
      <AuthGate reason="로그인하면 3초 만에 제보할 수 있어요.">
        <div className="space-y-3">
          <div className={`grid grid-cols-2 ${layout === "tab" ? "gap-3" : "gap-2.5"}`}>
            {buttons.map(({ type, label, icon: Icon, color }) => (
              <button
                key={type}
                type="button"
                disabled={pending}
                onClick={() => (type === "ETC" ? setEtcOpen((v) => !v) : report(type))}
                className={`rounded-xl border p-4 text-xs font-bold transition disabled:opacity-50 ${color} ${
                  layout === "tab"
                    ? "flex flex-col items-center gap-1 text-center"
                    : "flex items-center justify-center gap-2"
                }`}
              >
                <Icon size={layout === "tab" ? 24 : 18} /> {label}
              </button>
            ))}
          </div>
          {etcOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (etcContent.trim()) report("ETC", etcContent.trim());
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                maxLength={200}
                autoFocus
                placeholder="어떤 문제가 있나요?"
                value={etcContent}
                onChange={(e) => setEtcContent(e.target.value)}
                className="focus:border-brand-500 flex-1 rounded-lg border p-2 text-xs focus:outline-none"
              />
              <button
                type="submit"
                disabled={pending || !etcContent.trim()}
                className="bg-brand-600 rounded-lg px-3 text-xs font-bold text-white disabled:opacity-50"
              >
                제보
              </button>
            </form>
          )}
          {error && <p className="text-[11px] text-rose-600">{error}</p>}
        </div>
      </AuthGate>

      <div className="space-y-2 border-t pt-4">
        <h4 className="text-xs font-bold text-gray-800">
          🚨 처리 중인 제보 ({reports.data?.items.length ?? 0})
        </h4>
        {reports.error && <p className="text-[11px] text-rose-500">{reports.error.message}</p>}
        {reports.data?.items.length === 0 && (
          <p className="text-[11px] text-gray-400">지금은 문제가 없어요 👍</p>
        )}
        {reports.data?.items.map((r) => (
          <OpenReport
            key={r.id}
            report={r}
            onResolved={() => {
              reports.reload();
              onReported();
            }}
          />
        ))}
      </div>

      {notice && (
        <div className="pointer-events-none absolute inset-0 z-[70] flex items-center justify-center px-8">
          <div className="animate-in zoom-in-95 bg-brand-600 rounded-3xl px-7 py-5 text-center text-white shadow-2xl ring-4 ring-white/70 duration-200">
            <div className="mb-1 text-3xl">🧻✨</div>
            <p className="text-sm font-extrabold">{notice}</p>
            <p className="text-brand-100 mt-1 text-[11px]">
              더 쾌적한 화장실을 만들어주셔서 감사해요
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

/** 다른 이용자가 "해결됐어요"를 눌러 표가 모이면 해결 처리된다 */
function OpenReport({
  report,
  onResolved,
}: {
  report: Jsonify<ReportView>;
  onResolved: () => void;
}) {
  const { run, pending, error } = useAction();
  return (
    <div className="space-y-1 rounded-xl border border-gray-200 bg-gray-50 p-3">
      <div className="flex items-center justify-between">
        <span className="font-bold text-gray-800">
          {REPORT_TYPE_LABEL[report.type]}
          {report.duplicateCount > 1 && (
            <span className="ml-1 text-[10px] text-rose-500">+{report.duplicateCount - 1}명</span>
          )}
        </span>
        <span className="text-[10px] text-gray-400">
          {STATUS_LABEL[report.status]} • {timeAgo(report.lastReportedAt)}
        </span>
      </div>
      {report.content && <p className="text-[11px] text-gray-600">{report.content}</p>}
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => confirmReportResolved({ reportId: report.id }), onResolved)}
        className="flex items-center gap-1 text-[11px] font-bold text-emerald-600 hover:underline disabled:opacity-50"
      >
        <CheckCircle2 size={13} /> 해결됐어요 ({report.resolveVotes}/{report.resolveVotesRequired})
      </button>
      {error && <p className="text-[11px] text-rose-600">{error}</p>}
    </div>
  );
}
