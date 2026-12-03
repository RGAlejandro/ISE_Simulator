import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/**
 * Unit and integration tests (Vitest). The browser flows are covered by the
 * Playwright suite in tests/e2e.
 *
 * This file is .mts (ESM): Vite 7 is ESM-only and Node < 20.19 cannot require() it from a CJS config.
 *
 *   npm test               — run once
 *   npm run test:watch     — re-run on change
 *   npm run test:coverage  — run with coverage; fails under the thresholds
 */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // Components render in tests too (tests/unit/components): the React 17+ JSX runtime, as in Next.
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
    restoreMocks: true,
    unstubEnvs: true,
    coverage: {
      provider: "v8",
      include: ["src/lib/**/*.ts", "src/store/**/*.ts", "src/i18n/index.ts"],
      reporter: ["text-summary", "text", "html", "lcov"],
      reportsDirectory: "coverage",
      // The build fails if coverage drops below this (regression guard).
      thresholds: { lines: 80, statements: 80, functions: 80, branches: 80 },
    },
  },
});
