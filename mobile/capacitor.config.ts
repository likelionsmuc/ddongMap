import { existsSync, writeFileSync } from "node:fs";

import type { CapacitorConfig } from "@capacitor/cli";

// 서버 주소는 배포 환경마다 달라서 mobile/.env 에서 읽는다 (.env.example 참고)
if (existsSync(".env")) process.loadEnvFile(".env");

const serverUrl = process.env.CAP_SERVER_URL;
if (!serverUrl) {
  throw new Error(
    "mobile/.env 에 CAP_SERVER_URL 을 넣어 주세요. 예: CAP_SERVER_URL=https://ddongmap.vercel.app",
  );
}
const server = new URL(serverUrl);

// 오프라인 화면(www/offline.html)의 "다시 시도" 버튼이 돌아갈 주소. cap sync 때마다 새로 쓴다
writeFileSync(
  "www/server-url.js",
  `window.DDM_SERVER_URL = ${JSON.stringify(server.origin)};
`,
);

/**
 * 똥지도 앱은 배포된 웹(server.url)을 그대로 띄운다.
 * Server Action·로그인 쿠키·proxy 가 모두 Next 서버에서 돌아가서 정적 파일로 묶을 수 없기 때문이다.
 * 웹을 배포하면 앱을 다시 만들지 않아도 바로 반영된다.
 */
const config: CapacitorConfig = {
  appId: "kr.ac.smu.ddongmap",
  appName: "똥지도",
  // server.url 을 쓰면 이 폴더는 오프라인 안내 화면(errorPath)으로만 쓰인다
  webDir: "www",
  appendUserAgent: "DdongMapApp",
  server: {
    url: server.origin,
    errorPath: "offline.html",
    // 내 PC 개발 서버(http://192.168.x.x:3000)로 테스트할 때만 켜진다
    cleartext: server.protocol === "http:",
    // 카카오 로그인 화면을 외부 브라우저가 아니라 앱 안에서 열어야 세션 쿠키가 앱에 남는다
    allowNavigation: ["kauth.kakao.com", "accounts.kakao.com", "*.kakao.com"],
  },
  android: {
    // 운영 서버는 https 만 쓴다. http 주소는 위 cleartext 로만 허용한다
    allowMixedContent: false,
  },
  plugins: {
    SystemBars: {
      // 상태바·내비게이션바 영역을 Capacitor 가 비워 준다 (웹은 viewport-fit 기본값)
      insetsHandling: "native",
    },
  },
};

export default config;
