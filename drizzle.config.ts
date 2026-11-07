import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";

import { serverEnvSchema } from "./src/lib/env";

// Next.js 와 같은 규칙으로 .env / .env.local 을 읽는다
loadEnvConfig(process.cwd());

// db:generate 는 DB 접속 없이 동작하므로, 접속 정보는 있을 때만 검증
const env = serverEnvSchema.safeParse(process.env);

export default defineConfig({
  dialect: "mysql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dbCredentials: env.success
    ? {
        host: env.data.DB_HOST,
        port: env.data.DB_PORT,
        user: env.data.DB_USERNAME,
        password: env.data.DB_PASSWORD,
        database: env.data.DB_NAME,
        ssl: env.data.DB_SSL ? { rejectUnauthorized: true } : undefined,
      }
    : { host: "", database: "" },
  strict: true,
  verbose: true,
});
