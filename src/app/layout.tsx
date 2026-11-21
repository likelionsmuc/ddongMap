import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "똥지도", template: "%s | 똥지도" },
  description: "상명대학교 캠퍼스 화장실 지도 — 별점·리뷰·실시간 제보·층별 커뮤니티",
};

// 히피체 원본은 8MB 라 제목 "똥지도" 글자만 남겨 둔 파일이다. 다른 글자에 쓰면 기본 글꼴로 보인다
const hippie = localFont({
  src: "./fonts/hippie-logo.woff2",
  variable: "--font-hippie",
  display: "block",
});

export const viewport: Viewport = {
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`h-full antialiased ${hippie.variable}`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
