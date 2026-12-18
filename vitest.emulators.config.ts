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
    include: ["tests/emulator/**/*.test.ts"],
    globals: false,
    passWithNoTests: false,
    testTimeout: 30_000,
    hookTimeout: 30_000,
    fileParallelism: false
  }
});
