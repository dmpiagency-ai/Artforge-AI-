import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@artforge/shared": path.resolve(rootDir, "packages/shared/src/index.ts")
    }
  },
  test: {
    environment: "node",
    include: [
      "packages/*/test/**/*.test.ts",
      "apps/*/test/**/*.test.ts",
      "tests/**/*.test.ts"
    ],
    exclude: ["tests/emulator/**"],
    globals: false,
    passWithNoTests: false
  }
});
