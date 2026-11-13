import React from 'react';

export default function ReviewTab({ buildings }) {
  return (
    <div className="p-4 space-y-4">
      <h2 className="text-lg font-bold text-gray-900 border-b pb-2">⭐ 건물/층별 리뷰</h2>
      <div className="space-y-3">
        {buildings.map(b => (
          <div key={b.id} className="bg-white p-3 rounded-xl border border-gray-200 space-y-2 shadow-sm">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-sm text-gray-900">{b.name}</h3>
              <span className="text-xs text-blue-600 font-bold">★ {b.rating}</span>
            </div>
            <p className="text-xs text-gray-600">최근 리뷰: "3층 화장실 엄청 깨끗하고 사람 적어서 편해요!"</p>
            <button className="text-xs text-blue-600 font-bold hover:underline">리뷰 작성하기 →</button>
          </div>
        ))}
      </div>
    </div>
  );
}