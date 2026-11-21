import { AlertTriangle, MapPin, MessageSquare, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { LOGIN_HREF } from "../links";

const FEATURES = [
  {
    icon: MapPin,
    title: "가까운 화장실 찾기",
    body: "내 위치에서 가까운 순으로, 지도와 목록으로 한눈에.",
  },
  {
    icon: Star,
    title: "별점·리뷰",
    body: "청결·휴지·비데까지. 직접 써 본 사람들의 솔직한 평가.",
  },
  {
    icon: AlertTriangle,
    title: "3초 실시간 제보",
    body: "휴지 없음, 고장, 청소 필요를 버튼 하나로 알려요.",
  },
  {
    icon: MessageSquare,
    title: "층별 익명 커뮤니티",
    body: "건물·층마다 열린 익명 게시판에서 소식을 나눠요.",
  },
] as const;

/** 로그인 전 첫 화면 (/, /login). error 는 카카오 로그인 실패 안내 자리 */
export function Landing({ error }: { error?: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-white text-gray-900">
      <section className="relative bg-white shadow-[0_2px_12px_rgba(0,0,0,0.08)]">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-5 pt-10 pb-14 md:grid-cols-2 md:px-8 md:pt-16 md:pb-20">
          <div className="space-y-6 text-center md:text-left">
            <div className="bg-brand-50 text-brand-600 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold">
              상명대학교 캠퍼스 화장실 지도
            </div>
            <div className="flex items-center justify-center gap-3 md:justify-start">
              <Image
                src="/logo.png"
                alt=""
                width={72}
                height={72}
                priority
                className="h-14 w-14 md:h-[72px] md:w-[72px]"
              />
              <h1 className="font-logo text-brand-600 text-5xl tracking-wide md:text-6xl">
                똥지도
              </h1>
            </div>
            <p className="text-lg leading-relaxed font-bold text-gray-700 md:text-xl">
              급할 때, 가장 가까운
              <br />
              쾌적한 화장실로.
            </p>

            {error}

            <div className="mx-auto flex max-w-sm flex-col gap-2.5 md:mx-0">
              <a
                href={LOGIN_HREF}
                className="flex items-center justify-center gap-2 rounded-2xl bg-[#FEE500] py-3.5 text-base font-bold text-[#191919] shadow-lg transition hover:brightness-95 active:scale-[0.99]"
              >
                <KakaoSymbol /> 카카오로 시작하기
              </a>
              <Link
                href="/map"
                className="rounded-2xl border border-gray-200 py-3 text-center text-sm font-bold text-gray-700 transition hover:bg-gray-50"
              >
                로그인 없이 둘러보기
              </Link>
              <p className="text-[11px] text-gray-400">
                둘러보기에서는 지도·리뷰를 볼 수 있어요. 리뷰·제보·커뮤니티는 로그인 후 이용해요.
              </p>
            </div>
          </div>

          <MapPreview />
        </div>
      </section>

      <section className="mx-auto w-full max-w-6xl px-5 py-12 md:px-8 md:py-16">
        <h2 className="mb-6 text-center text-lg font-extrabold md:mb-8 md:text-2xl">
          똥지도로 할 수 있는 것
        </h2>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <li key={title} className="rounded-2xl border border-gray-200 p-5 shadow-sm">
              <div className="bg-brand-50 text-brand-600 mb-3 inline-flex rounded-xl p-2.5">
                <Icon size={20} />
              </div>
              <h3 className="font-bold">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-gray-500">{body}</p>
            </li>
          ))}
        </ul>
      </section>

      <footer className="mt-auto border-t border-gray-100 py-6 text-center text-xs text-gray-400">
        💩 똥지도 · 상명대학교
      </footer>
    </div>
  );
}

/** 첫 화면 오른쪽 그림. 실제 데이터가 아니라 서비스 모양을 보여주는 장식이다 */
function MapPreview() {
  const pins = [
    { top: "28%", left: "24%", color: "bg-emerald-500", rating: "4.6" },
    { top: "52%", left: "62%", color: "bg-amber-400", rating: "3.4" },
    { top: "70%", left: "30%", color: "bg-emerald-500", rating: "4.2" },
    { top: "36%", left: "74%", color: "bg-rose-500", rating: "2.1" },
  ];
  return (
    <div aria-hidden className="mx-auto w-full max-w-md md:max-w-none">
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl border border-gray-200 bg-slate-100 shadow-xl">
        <div className="absolute inset-0 bg-[radial-gradient(#334155_1px,transparent_1px)] [background-size:16px_16px] opacity-20" />
        {pins.map((pin) => (
          <div
            key={pin.top + pin.left}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            style={{ top: pin.top, left: pin.left }}
          >
            <span
              className={`mb-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-extrabold text-white shadow ${pin.color}`}
            >
              {pin.rating}★
            </span>
            <span className={`rounded-full p-1.5 text-white shadow-lg ${pin.color}`}>
              <MapPin size={16} />
            </span>
          </div>
        ))}
        <div className="bg-brand-600 absolute top-[46%] left-[44%] h-4 w-4 rounded-full border-2 border-white shadow-md" />
        <div className="absolute right-3 bottom-3 rounded-lg bg-white/90 px-2 py-1 text-[10px] text-gray-600 shadow">
          🟢 쾌적 · 🟡 보통 · 🔴 별로
        </div>
      </div>
    </div>
  );
}

/** 카카오 로그인 버튼 말풍선 심볼 (카카오 디자인 가이드) */
function KakaoSymbol() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
      <path
        fill="#191919"
        d="M12 3C6.48 3 2 6.58 2 11c0 2.86 1.88 5.37 4.71 6.78l-.97 3.56c-.09.32.27.57.55.39l4.2-2.78c.5.05 1 .08 1.51.08 5.52 0 10-3.58 10-8S17.52 3 12 3z"
      />
    </svg>
  );
}
