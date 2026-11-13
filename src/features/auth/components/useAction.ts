import { useState, useTransition } from "react";

import type { ActionResult } from "@/lib/action";

import { useMe } from "./MeProvider";

/**
 * Server Action 호출 공통 처리: 진행 중 표시 + 실패 메시지.
 * 세션이 만료돼 UNAUTHORIZED 가 오면 로그인 상태를 다시 확인해 로그인 안내가 뜨게 한다.
 */
export function useAction() {
  const { refresh } = useMe();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const run = <T>(action: () => Promise<ActionResult<T>>, onSuccess?: (data: T) => void) =>
    startTransition(async () => {
      setError(null);
      const result = await action().catch(() => null);
      if (!result) return setError("네트워크 연결을 확인해 주세요.");
      if (result.ok) return onSuccess?.(result.data);
      if (result.error.code === "UNAUTHORIZED") refresh();
      setError(result.error.message);
    });

  return { run, pending, error, clearError: () => setError(null) };
}
