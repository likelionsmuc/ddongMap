import React from 'react';
import { MapPin, ChevronRight } from 'lucide-react';
import { getRatingColor } from '../data/dummyData';

export default function MapTab({ buildings, onSelectBuilding }) {
  return (
    <div className="flex flex-col h-full">
      {/* 상단 50% 지도 */}
      <div className="h-1/2 bg-slate-200 relative overflow-hidden flex items-center justify-center border-b border-gray-300">
        <div className="absolute inset-0 opacity-20 bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px]"></div>
        
        {/* 내 위치 마커 (중앙) */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none">
          <div className="w-6 h-6 bg-blue-500/30 rounded-full animate-ping absolute"></div>
          <div className="w-4 h-4 bg-blue-600 rounded-full border-2 border-white shadow-md relative z-10"></div>
        </div>

        {/* 상명대 천안캠 전체 건물 지도 핀 마커 */}
        {buildings && buildings.map((b) => {
          const color = getRatingColor(b.rating);
          return (
            <button
              key={b.id}
              onClick={() => onSelectBuilding(b)}
              className="absolute transform -translate-x-1/2 -translate-y-1/2 transition-transform hover:scale-110 flex flex-col items-center group z-10"
              style={{
                top: b.latTop || '50%',
                left: b.latLeft || '50%',
              }}
            >
              <div className="bg-white/95 px-2 py-0.5 rounded-md shadow-md text-[10px] font-bold text-gray-800 flex items-center gap-1 border border-gray-200 mb-0.5 whitespace-nowrap">
                <span>{b.name.replace('상명대 ', '')}</span>
                <span className={`text-[9px] font-extrabold px-1 rounded text-white ${color.bg}`}>
                  {b.rating}★
                </span>
              </div>
              <div className={`p-1.5 rounded-full text-white shadow-lg ${color.bg}`}>
                <MapPin size={16} />
              </div>
            </button>
          );
        })}

        <div className="absolute bottom-2 right-2 bg-white/90 backdrop-blur px-2 py-1 rounded text-[10px] text-gray-600 shadow border z-20">
          🟢 4.0↑ 쾌적 | 🟡 3.0↑ 보통 | 🔴 3.0↓ 별로
        </div>
      </div>

      {/* 하단 50% 건물 목록 전체 */}
      <div className="h-1/2 bg-gray-50 flex flex-col">
        <div className="p-3 bg-white border-b flex items-center justify-between shrink-0">
          <h2 className="font-bold text-sm text-gray-800 flex items-center gap-1">
            🏢 캠퍼스 화장실 목록 <span className="text-blue-600 font-bold">({buildings ? buildings.length : 0})</span>
          </h2>
          <span className="text-xs text-gray-400">거리순 정렬</span>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {buildings && buildings.map((b) => {
            const color = getRatingColor(b.rating);
            return (
              <div
                key={b.id}
                onClick={() => onSelectBuilding(b)}
                className="bg-white p-3 rounded-xl border border-gray-200 shadow-sm hover:border-blue-400 transition cursor-pointer flex items-center justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-bold text-gray-900 text-sm">{b.name}</h3>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-bold text-white ${color.bg}`}>
                      {b.rating} ★
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">
                    {b.distance}m • 상태: <span className={`font-semibold ${color.text}`}>{color.label}</span>
                  </p>
                  <div className="flex gap-1 pt-1 flex-wrap">
                    {b.tags.map((tag, idx) => (
                      <span key={idx} className="bg-blue-50 text-blue-700 text-[10px] px-1.5 py-0.5 rounded font-medium">
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
                <ChevronRight size={18} className="text-gray-400 shrink-0" />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}