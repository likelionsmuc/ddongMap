export const initialBuildings = [
  {
    id: 1,
    name: '상명대 디자인관',
    distance: 120,
    rating: 4.5,
    reviewCount: 24,
    tags: ['칸수많음', '휴지있음', '비데'],
    status: '쾌적함',
    latTop: '35%',
    latLeft: '30%',
    floors: [1, 2, 3, 4],
    reviews: [
      { id: 101, floor: '1층', writer: '익명디자인', rating: 5, content: '1층 칸수 많고 완전 깨끗해요!' },
      { id: 102, floor: '3층', writer: '상명미대생', rating: 4, content: '비데 작동 잘 됨 쾌적함' }
    ]
  },
  {
    id: 2,
    name: '상명대 본관 (본부동)',
    distance: 180,
    rating: 4.3,
    reviewCount: 18,
    tags: ['비데', '손세정제', '조용함'],
    status: '매우 쾌적',
    latTop: '25%',
    latLeft: '48%',
    floors: [1, 2, 3, 4, 5],
    reviews: [
      { id: 103, floor: '2층', writer: '행정팀', rating: 4.5, content: '본관 2층 화장실 사람 적고 관리 깔끔함' }
    ]
  },
  {
    id: 3,
    name: '상명대 계당관',
    distance: 250,
    rating: 3.5,
    reviewCount: 15,
    tags: ['휴지있음', '보통'],
    status: '무난함',
    latTop: '65%',
    latLeft: '70%',
    floors: [1, 2, 3],
    reviews: [
      { id: 104, floor: '1층', writer: '체육전공', rating: 3.5, content: '체육관 수업 끝나고 사람이 좀 몰림' }
    ]
  },
  {
    id: 4,
    name: '상명대 송백관',
    distance: 380,
    rating: 2.1,
    reviewCount: 8,
    tags: ['휴지없음', '고장신고', '혼잡'],
    status: '별로/관리필요',
    latTop: '45%',
    latLeft: '15%',
    floors: [1, 2, 3],
    reviews: [
      { id: 105, floor: '2층', writer: '새내기', rating: 2.0, content: '2층 수압 낮고 휴지 비어있을 때 많음 ㅠㅠ' }
    ]
  },
  {
    id: 5,
    name: '상명대 프라임관',
    distance: 450,
    rating: 4.2,
    reviewCount: 31,
    tags: ['신축', '깨끗함', '비데'],
    status: '매우 쾌적',
    latTop: '20%',
    latLeft: '75%',
    floors: [1, 2, 3, 4, 5],
    reviews: [
      { id: 106, floor: '4층', writer: '공대생', rating: 4.8, content: '공학도 최고 쉼터 4층 화장실 강추' }
    ]
  },
  {
    id: 6,
    name: '상명대 학생회관',
    distance: 210,
    rating: 3.2,
    reviewCount: 20,
    tags: ['동아리방근처', '혼잡', '휴지있음'],
    status: '보통',
    latTop: '55%',
    latLeft: '40%',
    floors: [1, 2, 3],
    reviews: [
      { id: 107, floor: '1층', writer: '동아리원', rating: 3.0, content: '학생식당 근처라 점심시간에 줄 길어요' }
    ]
  },
  {
    id: 7,
    name: '상명대 청록학사 (기숙사)',
    distance: 520,
    rating: 4.0,
    reviewCount: 12,
    tags: ['사생전용', '깨끗함', '도어락'],
    status: '쾌적함',
    latTop: '15%',
    latLeft: '20%',
    floors: [1, 2, 3, 4, 5],
    reviews: [
      { id: 108, floor: '1층 로비', writer: '기숙사생', rating: 4.0, content: '로비 화장실 손세정제 항시 구비' }
    ]
  },
  {
    id: 8,
    name: '상명대 한누리관',
    distance: 310,
    rating: 3.8,
    reviewCount: 19,
    tags: ['강의실많음', '보통'],
    status: '무난함',
    latTop: '75%',
    latLeft: '35%',
    floors: [1, 2, 3, 4, 5, 6],
    reviews: [
      { id: 109, floor: '3층', writer: '인문대생', rating: 3.8, content: '3층 화장실 나름 깨끗함' }
    ]
  }
];

export const getRatingColor = (rating) => {
  if (rating >= 4.0) return { bg: 'bg-emerald-500', text: 'text-emerald-600', border: 'border-emerald-500', label: '🟢 좋음' };
  if (rating >= 3.0) return { bg: 'bg-amber-500', text: 'text-amber-600', border: 'border-amber-500', label: '🟡 보통' };
  return { bg: 'bg-rose-500', text: 'text-rose-600', border: 'border-rose-500', label: '🔴 별로' };
};