import { AppShell } from "@/components/AppShell";

/** 모바일 우선 한 화면 앱. 넓은 화면에서는 휴대폰 틀 안에 보여준다 */
export default function HomePage() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-800 sm:py-6">
      <div className="relative flex h-dvh w-full max-w-[420px] flex-col overflow-hidden bg-white text-gray-900 shadow-2xl sm:h-[840px] sm:rounded-[36px] sm:border-[8px] sm:border-gray-900">
        <AppShell />
      </div>
    </div>
  );
}
