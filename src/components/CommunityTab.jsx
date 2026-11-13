import React, { useState } from 'react';
import { Filter, ThumbsUp, MessageSquare, Send } from 'lucide-react';

export default function CommunityTab({ buildings }) {
  const [commBuilding, setCommBuilding] = useState('상명대 디자인관');
  const [commFloor, setCommFloor] = useState('1층');
  const [commGender, setCommGender] = useState('전체');

  const [posts, setPosts] = useState([
    {
      id: 1,
      building: '상명대 디자인관',
      floor: '1층',
      gender: '남성',
      writer: '익명1',
      time: '10분 전',
      content: '1층 남자화장실 세 번째 칸 휴지 새로 채워졌어요! 쾌변 가능 💩',
      likes: 5,
      comments: 2
    },
    {
      id: 2,
      building: '상명대 송백관',
      floor: '2층',
      gender: '여성',
      writer: '익명2',
      time: '30분 전',
      content: '송백관 2층 여자화장실 수압이 좀 낮네요 참고하세요 ㅠㅠ',
      likes: 2,
      comments: 4
    }
  ]);

  const [newPostContent, setNewPostContent] = useState('');

  const handleAddPost = (e) => {
    e.preventDefault();
    if (!newPostContent.trim()) return;
    const newEntry = {
      id: Date.now(),
      building: commBuilding,
      floor: commFloor,
      gender: commGender === '전체' ? '공용' : commGender,
      writer: `익명${Math.floor(Math.random() * 100) + 1}`,
      time: '방금 전',
      content: newPostContent,
      likes: 0,
      comments: 0
    };
    setPosts([newEntry, ...posts]);
    setNewPostContent('');
  };

  return (
    <div className="p-4 flex flex-col h-full space-y-3">
      <div className="border-b pb-2">
        <h2 className="text-lg font-bold text-gray-900">💬 먼쾌귀 익명 커뮤니티</h2>
        <p className="text-[11px] text-gray-500">건물별, 층별, 남녀 화장실 정보를 자유롭게 공유하세요!</p>
      </div>

      <div className="bg-blue-50/50 p-2.5 rounded-xl border border-blue-100 space-y-2 text-xs">
        <div className="flex items-center gap-1 font-bold text-blue-900 mb-1">
          <Filter size={14} className="text-blue-600" /> 필터 선택
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          <select value={commBuilding} onChange={(e) => setCommBuilding(e.target.value)} className="p-1.5 border border-blue-200 rounded bg-white text-[11px]">
            {buildings.map(b => <option key={b.id} value={b.name}>{b.name.replace('상명대 ', '')}</option>)}
          </select>
          <select value={commFloor} onChange={(e) => setCommFloor(e.target.value)} className="p-1.5 border border-blue-200 rounded bg-white text-[11px]">
            <option>1층</option><option>2층</option><option>3층</option><option>4층</option>
          </select>
          <select value={commGender} onChange={(e) => setCommGender(e.target.value)} className="p-1.5 border border-blue-200 rounded bg-white text-[11px]">
            <option>전체</option><option>남성</option><option>여성</option>
          </select>
        </div>
      </div>

      <form onSubmit={handleAddPost} className="flex gap-2">
        <input 
          type="text" 
          placeholder="익명으로 소식 나누기..."
          value={newPostContent}
          onChange={(e) => setNewPostContent(e.target.value)}
          className="flex-1 p-2 text-xs border rounded-lg focus:outline-none focus:border-blue-500"
        />
        <button type="submit" className="bg-blue-600 text-white px-3 rounded-lg text-xs font-bold flex items-center gap-1 hover:bg-blue-700 transition">
          <Send size={12} /> 등록
        </button>
      </form>

      <div className="space-y-2.5 overflow-y-auto flex-1 pb-4">
        {posts.map(post => (
          <div key={post.id} className="bg-white p-3 rounded-xl border border-gray-200 space-y-1.5 text-xs shadow-sm">
            <div className="flex justify-between items-center text-gray-400 text-[10px]">
              <div className="flex items-center gap-1">
                <span className="font-bold text-blue-600">{post.writer}</span>
                <span>• {post.building} ({post.floor} / {post.gender})</span>
              </div>
              <span>{post.time}</span>
            </div>
            <p className="text-gray-800 text-xs font-medium">{post.content}</p>
            <div className="flex gap-3 text-[10px] text-gray-400 pt-1">
              <span className="flex items-center gap-0.5 hover:text-blue-600 cursor-pointer"><ThumbsUp size={10} /> {post.likes}</span>
              <span className="flex items-center gap-0.5 hover:text-blue-600 cursor-pointer"><MessageSquare size={10} /> {post.comments}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}