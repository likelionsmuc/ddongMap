import React from 'react';
import { MapPin, Star, AlertTriangle, MessageSquare } from 'lucide-react';

export default function Navigation({ activeTab, setActiveTab }) {
  const tabs = [
    { id: 'map', label: '지도', icon: MapPin },
    { id: 'review', label: '화장실 리뷰', icon: Star },
    { id: 'report', label: '화장실 제보', icon: AlertTriangle },
    { id: 'community', label: '화장실 커뮤니티', icon: MessageSquare },
  ];

  return (
    <nav className="bg-white border-t border-gray-200 flex items-center justify-between py-2.5 shrink-0 w-full">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 flex flex-col items-center justify-center gap-1 transition text-center px-1 ${
              isActive ? 'text-blue-600 font-bold' : 'text-gray-400 hover:text-gray-600'
            }`}
          >
            <Icon size={20} />
            <span className="text-[10px] leading-tight whitespace-nowrap">{tab.label}</span>
          </button>
        );
      })}
    </nav>
  );
}