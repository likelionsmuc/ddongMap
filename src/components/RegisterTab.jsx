import React from 'react';

export default function RegisterTab({ setActiveTab }) {
  return (
    <div className="p-4 space-y-4">
      <h2 className="text-lg font-bold text-gray-900 border-b pb-2">➕ 신규 화장실 등록</h2>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); alert('등록 신청 완료!'); setActiveTab('map'); }}>
        <div>
          <label className="text-xs font-bold text-gray-700 block mb-1">건물명</label>
          <input type="text" placeholder="예: 상명대 학술정보관" className="w-full text-sm p-2 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500" required />
        </div>
        <div>
          <label className="text-xs font-bold text-gray-700 block mb-1">층수 선택</label>
          <select className="w-full text-sm p-2 border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500">
            <option>1층</option><option>2층</option><option>3층</option><option>4층</option>
          </select>
        </div>
        <div>
          <label className="text-xs font-bold text-gray-700 block mb-1">구분</label>
          <div className="flex gap-2">
            <button type="button" className="flex-1 py-2 text-xs border rounded-lg bg-blue-50 text-blue-600 font-bold border-blue-200">남자 화장실</button>
            <button type="button" className="flex-1 py-2 text-xs border rounded-lg bg-pink-50 text-pink-600 font-bold border-pink-200">여자 화장실</button>
          </div>
        </div>
        <div>
          <label className="text-xs font-bold text-gray-700 block mb-1">편의 요소</label>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="flex items-center gap-1 border p-2 rounded"><input type="checkbox" /> 휴지 구비됨</label>
            <label className="flex items-center gap-1 border p-2 rounded"><input type="checkbox" /> 비데 있음</label>
            <label className="flex items-center gap-1 border p-2 rounded"><input type="checkbox" /> 장애인 화장실</label>
            <label className="flex items-center gap-1 border p-2 rounded"><input type="checkbox" /> 손세정제 있음</label>
          </div>
        </div>
        <button type="submit" className="w-full bg-blue-600 text-white font-bold py-3 rounded-xl mt-4 shadow hover:bg-blue-700 transition">
          화장실 등록 신청하기
        </button>
      </form>
    </div>
  );
}