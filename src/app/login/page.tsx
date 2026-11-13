import { Suspense } from "react";

import { Landing } from "@/features/auth/components/Landing";

const ERROR_MESSAGE: Record<string, string> = {
  kakao: "카카오 로그인에 실패했어요. 잠시 후 다시 시도해 주세요.",
  withdrawn: "탈퇴한 계정이에요. 같은 카카오 계정으로는 다시 가입할 수 없어요.",
  suspended: "이용이 정지된 계정이에요. 자세한 내용은 관리자에게 문의해 주세요.",
  config: "지금은 로그인을 사용할 수 없어요. 관리자에게 알려 주세요.",
};

/** 카카오 로그인 실패 시 돌아오는 화면 (/login?error=...). 첫 화면에 안내만 더한다 */
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Landing
      error={
        <Suspense>
          <ErrorMessage searchParams={searchParams} />
        </Suspense>
      }
    />
  );
}

async function ErrorMessage({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? ERROR_MESSAGE[error] : undefined;
  if (!message) return null;
  return (
    <p
      role="alert"
      className="mx-auto max-w-sm rounded-xl bg-white p-3 text-sm font-bold text-rose-600 shadow md:mx-0"
    >
      {message}
    </p>
  );
}
