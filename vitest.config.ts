import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    testTimeout: 20_000,
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts", "src/admin/cli.ts"],
      reporter: ["text-summary", "text"],
      thresholds: {
        "src/domain/**": { lines: 85 },
        "src/services/**": { lines: 75 },
      },
    },
  },
});
