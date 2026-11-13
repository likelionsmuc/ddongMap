
import React from 'react';
import { XCircle, AlertCircle, AlertTriangle, CheckCircle2 } from 'lucide-react';

export default function ReportTab() {
  return (
    <div className="p-4 space-y-4">
      <h2 className="text-lg font-bold text-gray-900 border-b pb-2">📢 실시간 화장실 제보</h2>
      <p className="text-xs text-gray-500">휴지 부재, 고장 등 실시간 상태를 공유해주세요!</p>
      <div className="grid grid-cols-2 gap-3">
        <button className="p-4 bg-red-50 border border-red-200 rounded-xl text-center flex flex-col items-center gap-1">
          <XCircle className="text-red-500" />
          <span className="text-xs font-bold text-red-700">휴지 없음 제보</span>
        </button>
        <button className="p-4 bg-orange-50 border border-orange-200 rounded-xl text-center flex flex-col items-center gap-1">
          <AlertCircle className="text-orange-500" />
          <span className="text-xs font-bold text-orange-700">변기/세면대 고장</span>
        </button>
        <button className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-center flex flex-col items-center gap-1">
          <AlertTriangle className="text-amber-500" />
          <span className="text-xs font-bold text-amber-700">혼잡함/줄 길음</span>
        </button>
        <button className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-center flex flex-col items-center gap-1">
          <CheckCircle2 className="text-emerald-500" />
          <span className="text-xs font-bold text-emerald-700">청소 완료/쾌적</span>
        </button>
      </div>
    </div>
  );
}