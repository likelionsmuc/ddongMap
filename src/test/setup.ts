import { vi } from "vitest";

// connection() 은 Next.js 요청 컨텍스트 밖에서 호출하면 에러를 던진다. Route Handler 를 직접 호출하는 테스트를 위해 no-op 으로 바꾼다.
vi.mock("next/server", async (importOriginal) => {
  const actual = await importOriginal<typeof import("next/server")>();
  return { ...actual, connection: async () => {} };
});
