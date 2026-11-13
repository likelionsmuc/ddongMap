import React, { useState } from 'react';
import { X, Star, AlertTriangle, MessageSquare, Send, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import { getRatingColor } from '../data/dummyData';

export default function BuildingDetailModal({ building, onClose }) {
  const [activeSubTab, setActiveSubTab] = useState('info');
  const [communityGender, setCommunityGender] = useState('all');
  const [reportNotice, setReportNotice] = useState(false);
  const color = getRatingColor(building.rating);

  const handleReport = () => {
    setReportNotice(true);
    window.setTimeout(() => setReportNotice(false), 1800);
  };

  // 제보 버튼의 기존 alert 호출을 앱 안쪽 알림으로 연결합니다.
  const alert = handleReport;

  const [buildingPosts, setBuildingPosts] = useState([
    { id: 1, writer: '익명학우', floor: '2층', content: `${building.name} 2층 휴지 여유있습니다!`, likes: 3 },
    { id: 2, writer: '상명재학생', floor: '1층', content: '1층 세면대 수압 세고 깨끗해서 좋아요.', likes: 5 }
  ]);
  const [newPost, setNewPost] = useState('');
  const [communityFloor, setCommunityFloor] = useState(building.floors?.[0] ?? 1);

  const handleAddPost = (e) => {
    e.preventDefault();
    if (!newPost.trim()) return;
    setBuildingPosts([{ id: Date.now(), writer: '익명', floor: '1층', content: newPost, likes: 0 }, ...buildingPosts]);
    setBuildingPosts((currentPosts) => currentPosts.map((post, index) => (
      index === 0 ? { ...post, floor: `${communityFloor}층` } : post
    )));
    setNewPost('');
  };

  const visibleBuildingPosts = buildingPosts.filter((post) => {
    const gender = post.gender || (post.id % 2 === 0 ? 'male' : 'female');
    return communityGender === 'all' || gender === communityGender;
  });

  return (
    // 핸드폰 프레임 내부 격리 모달 (투명 검은 배경)
    <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] z-50 flex flex-col justify-end transition-all">
      {/* 윗쪽 터치 시 닫히는 영역 */}
      <div className="flex-1 min-h-[10%]" onClick={onClose} />
      
      {/* 바텀시트 컨테이너 */}
      <div className="w-full bg-white rounded-t-[28px] max-h-[88%] h-[85%] flex flex-col overflow-hidden shadow-2xl transition-all animate-in slide-in-from-bottom duration-300">
        
        {/* 드래그 핸들바 */}
        <div className="w-full flex justify-center py-2.5 bg-blue-600 shrink-0 cursor-pointer" onClick={onClose}>
          <div className="w-12 h-1.5 bg-white/40 rounded-full" />
        </div>

        {/* 건물 헤더 (여유 있는 패딩 적용) */}
        <div className="bg-blue-600 px-5 pb-4 text-white flex justify-between items-start shrink-0">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold">{building.name}</h2>
              <span className="bg-white/20 text-white text-xs px-2.5 py-0.5 rounded-full font-extrabold">
                ★ {building.rating}
              </span>
            </div>
            <p className="text-xs text-blue-100 mt-1">
              거리 {building.distance}m • 상태: <span className="font-bold underline">{color.label}</span>
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-white/20 text-white transition">
            <X size={20} />
          </button>
        </div>

        {/* 3개 서브 탭 (높이 및 글씨 크기 확대) */}
        <div className="flex border-b text-xs font-bold bg-gray-50 shrink-0">
          <button 
            onClick={() => setActiveSubTab('info')} 
            className={`flex-1 py-3 text-center flex items-center justify-center gap-1.5 border-b-2 transition ${activeSubTab === 'info' ? 'border-blue-600 text-blue-600 bg-white font-extrabold' : 'border-transparent text-gray-500'}`}
          >
            <Star size={15} /> 리뷰/정보
          </button>
          <button 
            onClick={() => setActiveSubTab('report')} 
            className={`flex-1 py-3 text-center flex items-center justify-center gap-1.5 border-b-2 transition ${activeSubTab === 'report' ? 'border-blue-600 text-blue-600 bg-white font-extrabold' : 'border-transparent text-gray-500'}`}
          >
            <AlertTriangle size={15} /> 제보하기
          </button>
          <button 
            onClick={() => setActiveSubTab('community')} 
            className={`flex-1 py-3 text-center flex items-center justify-center gap-1.5 border-b-2 transition ${activeSubTab === 'community' ? 'border-blue-600 text-blue-600 bg-white font-extrabold' : 'border-transparent text-gray-500'}`}
          >
            <MessageSquare size={15} /> 커뮤니티
          </button>
        </div>

        {/* 본문 콘텐츠 스크롤 영역 */}
        <div className="p-5 overflow-y-auto flex-1 space-y-5 text-xs">
          
          {/* 1. 리뷰/정보 탭 */}
          {activeSubTab === 'info' && (
            <div className="space-y-4">
              <div>
                <h4 className="font-bold text-gray-800 text-xs mb-2">🏷️ 건물 편의 특징</h4>
                <div className="flex gap-2 flex-wrap">
                  {building.tags.map((tag, i) => (
                    <span key={i} className="bg-blue-50 text-blue-700 font-bold px-2.5 py-1 rounded-lg text-xs border border-blue-100">
                      #{tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="border-t pt-4">
                <h4 className="font-bold text-gray-800 text-xs mb-3">⭐ 실시간 리뷰 ({building.reviews ? building.reviews.length : 0})</h4>
                <div className="space-y-2.5">
                  {building.reviews && building.reviews.map(rev => (
                    <div key={rev.id} className="bg-gray-50 p-3 rounded-xl border border-gray-200 space-y-1">
                      <div className="flex justify-between text-xs text-gray-500">
                        <span className="font-bold text-blue-600">{rev.writer} ({rev.floor})</span>
                        <span className="text-amber-500 font-bold">★ {rev.rating}</span>
                      </div>
                      <p className="text-gray-800 font-medium text-xs leading-relaxed">{rev.content}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 2. 제보하기 탭 */}
          {activeSubTab === 'report' && (
            <div className="space-y-4">
              <p className="text-gray-600 text-xs font-medium">현재 {building.name} 화장실의 실시간 상태를 제보해 주세요!</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button onClick={() => alert('제보가 등록되었습니다.')} className="p-4 bg-red-50 border border-red-200 rounded-xl flex items-center justify-center gap-2 text-red-700 font-bold text-xs hover:bg-red-100 transition">
                  <XCircle size={18} className="text-red-500" /> 휴지 없음
                </button>
                <button onClick={() => alert('제보가 등록되었습니다.')} className="p-4 bg-orange-50 border border-orange-200 rounded-xl flex items-center justify-center gap-2 text-orange-700 font-bold text-xs hover:bg-orange-100 transition">
                  <AlertCircle size={18} className="text-orange-500" /> 세면대/변기 고장
                </button>
                <button onClick={() => alert('제보가 등록되었습니다.')} className="p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-center gap-2 text-amber-700 font-bold text-xs hover:bg-amber-100 transition">
                  <AlertTriangle size={18} className="text-amber-500" /> 줄 길음 (혼잡)
                </button>
                <button onClick={() => alert('제보가 등록되었습니다.')} className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-center gap-2 text-emerald-700 font-bold text-xs hover:bg-emerald-100 transition">
                  <CheckCircle2 size={18} className="text-emerald-500" /> 청소완료/쾌적
                </button>
              </div>
            </div>
          )}

          {/* 3. 건물 전용 커뮤니티 탭 */}
          {activeSubTab === 'community' && (
            <div className="space-y-4">
              <div className="flex gap-2 rounded-xl bg-blue-50 p-1.5">
                {[
                  ['all', '전체'],
                  ['female', '여자 커뮤니티'],
                  ['male', '남자 커뮤니티'],
                ].map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setCommunityGender(value)}
                    className={`flex-1 rounded-lg px-2 py-2 text-[11px] font-bold transition ${communityGender === value ? 'bg-blue-600 text-white shadow-sm' : 'text-blue-700 hover:bg-white'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-blue-100 bg-blue-50/50 p-3">
                <label className="mb-2 block text-[11px] font-bold text-blue-900" htmlFor="community-floor">
                  층 선택
                </label>
                <select
                  id="community-floor"
                  value={communityFloor}
                  onChange={(e) => setCommunityFloor(Number(e.target.value))}
                  className="w-full rounded-lg border border-blue-200 bg-white p-2.5 text-xs font-bold text-gray-700 focus:border-blue-500 focus:outline-none"
                >
                  {(building.floors || [1]).map((floor) => (
                    <option key={floor} value={floor}>{floor}층</option>
                  ))}
                </select>
              </div>

              <form onSubmit={handleAddPost} className="flex flex-col gap-2">
                <label className="text-[11px] font-bold text-gray-700" htmlFor="building-community-post">
                  글 작성
                </label>
                <input 
                  id="building-community-post"
                  type="text" 
                  placeholder={`${building.name} 익명 제보/소식 작성...`}
                  value={newPost}
                  onChange={(e) => setNewPost(e.target.value)}
                  className="flex-1 p-2.5 border rounded-xl focus:outline-none focus:border-blue-500 text-xs"
                />
                <button type="submit" className="flex items-center justify-center gap-1 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700">
                  <Send size={13} /> 등록
                </button>
              </form>

              <div className="space-y-2.5">
                {visibleBuildingPosts.map(p => (
                  <div key={p.id} className="bg-gray-50 p-3 rounded-xl border border-gray-200 space-y-1">
                    <div className="flex justify-between text-xs text-gray-400">
                      <span className="font-bold text-blue-600">{p.writer} ({p.floor})</span>
                    </div>
                    <p className="text-gray-800 text-xs font-medium leading-relaxed">{p.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

        </div>
      </div>

      {reportNotice && (
        <div className="absolute inset-0 z-[70] flex items-center justify-center px-8 pointer-events-none">
          <div className="rounded-3xl bg-blue-500 px-7 py-5 text-center text-white shadow-2xl ring-4 ring-white/70 animate-in zoom-in-95 duration-200">
            <div className="mb-1 text-3xl">🧻✨</div>
            <p className="text-sm font-extrabold">제보가 등록되었어요!</p>
            <p className="mt-1 text-[11px] text-blue-100">더 쾌적한 화장실을 만들어주셔서 감사해요</p>
          </div>
        </div>
      )}
    </div>
  );
}
