import type { ProviderRuntimeMode } from "@artforge/shared";
import {
  applyFirebaseEmulatorEnv,
  assertExecutionModeReady,
  loadRuntimeConfig,
  type RuntimeConfig
} from "./config/runtime-config.js";

export * from "./config/runtime-config.js";
export * from "./persistence/firebase-admin.js";
export * from "./services/internal-quota-rate-limit.service.js";
export * from "./services/usage-telemetry.service.js";
export * from "./services/asset-intake.service.js";
export * from "./directions/catalog-data.js";
export * from "./services/creative-direction-catalog.service.js";
export * from "./services/studio-production.service.js";
export * from "./entrypoints/api-server.js";
export * from "./providers/index.js";

export interface Phase0BootstrapStatus {
  readonly phase: 0;
  readonly service: "@artforge/backend";
  readonly runtimeMode: ProviderRuntimeMode;
  readonly allowOfflineTestAdapters: boolean;
  readonly isSyntheticTestFixture: boolean;
  readonly useFirebaseEmulators: boolean;
  readonly firebaseProjectId: string;
}

/**
 * Boots the Phase 0 backend foundation without making external network calls
 * or requiring paid AI / cloud credentials in default `offline_deterministic` mode.
 */
export function bootstrapPhase0Backend(
  env: Readonly<Record<string, string | undefined>> = process.env
): { config: RuntimeConfig; status: Phase0BootstrapStatus } {
  const config = loadRuntimeConfig(env);
  assertExecutionModeReady(config);

  return {
    config,
    status: {
      phase: 0,
      service: "@artforge/backend",
      runtimeMode: config.runtimeMode,
      allowOfflineTestAdapters: config.allowOfflineTestAdapters,
      isSyntheticTestFixture: config.isSyntheticTestFixture,
      useFirebaseEmulators: config.firebase.useEmulators,
      firebaseProjectId: config.firebase.projectId
    }
  };
}

export { applyFirebaseEmulatorEnv };
