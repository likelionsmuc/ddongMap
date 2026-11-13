import Link from "next/link";
import { Suspense } from "react";

const ERROR_MESSAGE: Record<string, string> = {
  kakao: "카카오 로그인에 실패했어요. 잠시 후 다시 시도해 주세요.",
  withdrawn: "탈퇴한 계정이에요. 같은 카카오 계정으로는 다시 가입할 수 없어요.",
  suspended: "이용이 정지된 계정이에요. 자세한 내용은 관리자에게 문의해 주세요.",
  config: "지금은 로그인을 사용할 수 없어요. 관리자에게 알려 주세요.",
};

/** 카카오 로그인 실패 시 돌아오는 화면 (/login?error=...) */
export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-800 p-6">
      <div className="w-full max-w-[360px] space-y-5 rounded-3xl bg-white p-6 text-center text-gray-900 shadow-2xl">
        <div>
          <div className="text-4xl">💩</div>
          <h1 className="font-maplestory mt-1 text-2xl text-blue-600">먼쾌귀</h1>
          <p className="text-[11px] text-gray-500">먼가 쾌변하는 귀여운 녀석들 • 상명대학교</p>
        </div>
        <Suspense>
          <ErrorMessage searchParams={searchParams} />
        </Suspense>
        <a
          href="/api/auth/kakao?redirect=/"
          className="block rounded-xl bg-[#FEE500] py-3 text-sm font-bold text-[#191919] transition hover:brightness-95"
        >
          카카오로 로그인
        </a>
        <Link href="/" className="block text-xs text-gray-400 hover:underline">
          로그인 없이 둘러보기
        </Link>
      </div>
    </div>
  );
}

async function ErrorMessage({ searchParams }: Pick<PageProps<"/login">, "searchParams">) {
  const { error } = await searchParams;
  const message = typeof error === "string" ? ERROR_MESSAGE[error] : undefined;
  if (!message) return null;
  return <p className="rounded-xl bg-rose-50 p-3 text-xs font-bold text-rose-600">{message}</p>;
}
