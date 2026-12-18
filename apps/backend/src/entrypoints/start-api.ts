import { loadRuntimeConfig } from "../config/runtime-config.js";
import { createApiServer } from "./api-server.js";

async function main(): Promise<void> {
  const config = loadRuntimeConfig();
  const server = createApiServer({ config });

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
    `[artforge-api] listening on http://0.0.0.0:${config.apiPort} (runtimeMode=${config.runtimeMode}, isSyntheticTestFixture=${config.isSyntheticTestFixture})`
  );
}

main().catch((err) => {
  console.error(
    "[artforge-api] failed to start:",
    err instanceof Error ? err.message : String(err)
  );
  process.exit(1);
});
