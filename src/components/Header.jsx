import React from 'react';
import { Search } from 'lucide-react';

export default function Header() {
  return (
    <header className="bg-blue-600 p-4 text-white flex items-center justify-between shrink-0 shadow-md">
      <div className="flex items-center gap-2">
        <span className="text-3xl">💩</span>
        <div>
          <h1 
            className="font-extrabold text-2xl tracking-wide text-white drop-shadow-sm"
            style={{ fontFamily: "'MaplestoryOTFBold', sans-serif" }}
          >
            먼쾌귀
          </h1>
          <p className="text-[11px] text-blue-100 font-medium">
            먼가 쾌변하는 귀여운 녀석들 • 상명대학교
          </p>
        </div>
      </div>
      <button className="p-2 bg-blue-700/80 rounded-full text-white hover:bg-blue-800 transition active:scale-95">
        <Search size={18} />
      </button>
    </header>
  );
}