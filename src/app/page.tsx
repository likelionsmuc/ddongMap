
'use client';

import { useState } from 'react';
import Header from '../components/Header';
import Navigation from '../components/Navigation';
import MapTab from '../components/MapTab';
import ReviewTab from '../components/ReviewTab';
import ReportTab from '../components/ReportTab';
import CommunityTab from '../components/CommunityTab';
import BuildingDetailModal from '../components/BuildingDetailModal';
import { initialBuildings } from '../data/dummyData';

export default function Home() {
  const [activeTab, setActiveTab] = useState('map');
  const [selectedBuilding, setSelectedBuilding] = useState<any>(null);
  const [buildings] = useState(initialBuildings);

  return (
    <div className="flex justify-center items-center bg-slate-800 min-h-screen sm:py-6">
      <div className="w-full max-w-[420px] h-screen sm:h-[840px] bg-white sm:rounded-[36px] shadow-2xl flex flex-col overflow-hidden relative sm:border-[8px] sm:border-gray-900">

        <Header />

        <main className="flex-1 overflow-y-auto relative bg-white">
          {activeTab === 'map' && (
            <MapTab
              buildings={buildings}
              onSelectBuilding={(building: any) => setSelectedBuilding(building)}
            />
          )}

          {activeTab === 'review' && (
            <ReviewTab buildings={buildings} />
          )}

          {activeTab === 'report' && (
            <ReportTab />
          )}

          {activeTab === 'community' && (
            <CommunityTab buildings={buildings} />
          )}
        </main>

        <Navigation
          activeTab={activeTab}
          setActiveTab={setActiveTab}
        />

        {selectedBuilding && (
          <BuildingDetailModal
            building={selectedBuilding}
            onClose={() => setSelectedBuilding(null)}
          />
        )}
      </div>
    </div>
  );
}