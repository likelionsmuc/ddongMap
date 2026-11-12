import type { USER_ROLES, UserGender } from "@/db/schema";

/** 로그인한 사용자. 커뮤니티 응답에는 절대 넣지 않는다 (익명성). */
export type CurrentUser = {
  id: number;
  nickname: string;
  role: (typeof USER_ROLES)[number];
  gender: UserGender | null;
};

export type KakaoProfile = {
  providerId: string;
  nickname: string;
  profileImageUrl: string | null;
  gender: UserGender | null;
};
