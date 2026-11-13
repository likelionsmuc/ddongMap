import { Landing } from "@/features/auth/components/Landing";

/** 로그인 전 첫 화면. 로그인한 사람은 proxy 가 /map 으로 보낸다 */
export default function HomePage() {
  return <Landing />;
}
