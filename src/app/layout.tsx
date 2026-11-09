import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "ddongMap",
  description: "내 주변 화장실 지도",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
