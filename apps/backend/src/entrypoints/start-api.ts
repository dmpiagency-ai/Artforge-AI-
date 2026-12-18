import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadRuntimeConfig } from "../config/runtime-config.js";
import { createApiServer } from "./api-server.js";

function resolveWebDistDir(): string | undefined {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  const candidate = path.resolve(currentDir, "../../../web/dist-web");
  return existsSync(path.join(candidate, "index.html")) ? candidate : undefined;
}

async function main(): Promise<void> {
  const config = loadRuntimeConfig();
  const webDistDir = resolveWebDistDir();
  const server = createApiServer({ config, webDistDir });

  const shutdown = async () => {
    await server.close();
    process.exit(0);
  };

  process.on("SIGINT", () => void shutdown());
  process.on("SIGTERM", () => void shutdown());

  await server.listen({
    host: "0.0.0.0",
    port: config.apiPort
  });

  console.log(
    `[artforge-api] listening on http://0.0.0.0:${config.apiPort} (runtimeMode=${config.runtimeMode}, isSyntheticTestFixture=${config.isSyntheticTestFixture}, webUi=${webDistDir ? "enabled" : "disabled"})`
  );
}

main().catch((err) => {
  console.error(
    "[artforge-api] failed to start:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
