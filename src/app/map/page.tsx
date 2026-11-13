import type { Metadata } from "next";

import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = { title: "지도" };

/** 앱 본 화면. 휴대폰은 전체 화면 + 아래 탭, 넓은 화면은 위 탭 + 목록·지도 나란히 */
export default function MapPage() {
  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-white text-gray-900">
      <AppShell />
    </div>
  );
}
