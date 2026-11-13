import { useCallback, useEffect, useState } from "react";

/** Route Handler 가 돌려준 { error: { code, message } } */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** JSON 으로 받으면 Date 는 ISO 문자열이 된다 (서버 타입을 그대로 쓰기 위한 변환) */
export type Jsonify<T> = T extends Date
  ? string
  : T extends (infer U)[]
    ? Jsonify<U>[]
    : T extends object
      ? { [K in keyof T]: Jsonify<T[K]> }
      : T;

/** 클라이언트에서 GET Route Handler 호출. 실패하면 ApiError 를 던진다. */
export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const error = body?.error;
    throw new ApiError(
      res.status,
      error?.code ?? "UNKNOWN",
      error?.message ?? "잠시 후 다시 시도해 주세요.",
    );
  }
  return body as T;
}

const toApiError = (error: unknown) =>
  error instanceof ApiError ? error : new ApiError(0, "NETWORK", "네트워크 연결을 확인해 주세요.");

type ApiState<T> = { url: string | null; data?: T; error?: ApiError };

/**
 * url 이 바뀔 때마다 다시 불러온다. url 이 null 이면 요청하지 않는다 (선택 전 등).
 * mutate 는 서버 응답(Server Action 결과)으로 화면을 바로 고칠 때 쓴다.
 */
export function useApi<T>(url: string | null) {
  const [state, setState] = useState<ApiState<T>>({ url: null });
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    getJson<T>(url).then(
      (data) => !cancelled && setState({ url, data }),
      (error) => !cancelled && setState({ url, error: toApiError(error) }),
    );
    return () => {
      cancelled = true;
    };
  }, [url, version]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  const mutate = useCallback(
    (update: (data: T) => T) =>
      setState((s) => (s.data === undefined ? s : { ...s, data: update(s.data) })),
    [],
  );

  // url 이 바뀐 직후에는 이전 url 의 결과를 보여주지 않는다
  const current: ApiState<T> = state.url === url ? state : { url };
  return {
    data: current.data,
    error: current.error,
    loading: url !== null && current.data === undefined && current.error === undefined,
    reload,
    mutate,
  };
}
