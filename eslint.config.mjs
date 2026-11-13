import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // const { secret, ...rest } = row 처럼 응답에서 필드를 빼는 패턴 허용
      "@typescript-eslint/no-unused-vars": [
        "warn",
        { ignoreRestSiblings: true, argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
      ],
    },
  },
  // 포맷 관련 규칙은 Prettier 에 맡긴다 (항상 마지막에 둘 것)
  prettier,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "drizzle/**",
    // Capacitor 가 만든 안드로이드 프로젝트 (mobile/ 은 Next 와 별도 패키지)
    "mobile/android/**",
  ]),
]);

export default eslintConfig;
