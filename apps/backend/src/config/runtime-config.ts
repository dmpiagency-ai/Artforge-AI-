import { z } from "zod";
import {
  type ApiErrorCode,
  type GoogleApiSurface,
  type ProviderAuthMode,
  type ProviderRuntimeMode,
  ProviderRuntimeModeSchema
} from "@artforge/shared";

export const NodeEnvSchema = z.enum([
  "development",
  "test",
  "staging",
  "production"
]);
export type NodeEnv = z.infer<typeof NodeEnvSchema>;

export type ProviderCapabilitySlot =
  | "reasoningVision"
  | "imagePrimary"
  | "imageMultiRef"
  | "video"
  | "optionalTts";

export interface ModelCapabilityBinding {
  readonly capability: ProviderCapabilitySlot;
  readonly enabled: boolean;
  readonly modelId: string;
  readonly apiSurface: GoogleApiSurface;
  readonly authMode: ProviderAuthMode;
  readonly gcpProjectId?: string;
  readonly gcpLocation?: string;
  readonly hasScopedApiKey: boolean;
}

export interface FirebaseEmulatorHosts {
  readonly authHost: string;
  readonly firestoreHost: string;
  readonly storageHost: string;
}

export interface RuntimeConfig {
  readonly nodeEnv: NodeEnv;
  readonly runtimeMode: ProviderRuntimeMode;
  readonly allowOfflineTestAdapters: boolean;
  readonly isSyntheticTestFixture: boolean;
  readonly apiPort: number;
  readonly workerPort: number;
  readonly firebase: {
    readonly projectId: string;
    readonly storageBucket: string;
    readonly useEmulators: boolean;
    readonly emulators: FirebaseEmulatorHosts;
  };
  readonly models: Readonly<Record<ProviderCapabilitySlot, ModelCapabilityBinding>>;
  readonly liveReadiness: {
    readonly ready: boolean;
    readonly missingRequirements: readonly string[];
  };
}

export class RuntimeConfigurationError extends Error {
  public readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "RuntimeConfigurationError";
    this.code = code;
  }
}

export class LiveProviderUnavailableError extends Error {
  public readonly code: ApiErrorCode = "LIVE_PROVIDER_UNAVAILABLE";
  public readonly missingRequirements: readonly string[];

  constructor(message: string, missingRequirements: readonly string[]) {
    super(message);
    this.name = "LiveProviderUnavailableError";
    this.missingRequirements = missingRequirements;
  }
}

export const DEFAULT_FIREBASE_EMULATOR_HOSTS: FirebaseEmulatorHosts = {
  authHost: "127.0.0.1:9099",
  firestoreHost: "127.0.0.1:8080",
  storageHost: "127.0.0.1:9199"
};

export const DEFAULT_DEMO_FIREBASE_PROJECT_ID = "demo-artforge-ai";

function parseBooleanFlag(
  raw: string | undefined,
  defaultValue: boolean,
  varName: string
): boolean {
  if (raw === undefined || raw.trim() === "") {
    return defaultValue;
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === "true" || normalized === "1") {
    return true;
  }
  if (normalized === "false" || normalized === "0") {
    return false;
  }
  throw new RuntimeConfigurationError(
    "INVALID_BOOLEAN_ENV",
    `Environment variable ${varName} must be "true" or "false", received "${raw}"`
  );
}

function parsePort(
  raw: string | undefined,
  defaultPort: number,
  varName: string
): number {
  if (raw === undefined || raw.trim() === "") {
    return defaultPort;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new RuntimeConfigurationError(
      "INVALID_PORT_ENV",
      `Environment variable ${varName} must be a valid TCP port (1..65535), received "${raw}"`
    );
  }
  return parsed;
}

function nonEmptyOrUndefined(raw: string | undefined): string | undefined {
  const trimmed = raw?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : undefined;
}

/**
 * Non-blocking runtime configuration loader.
 *
 * Defaults to `PROVIDER_RUNTIME_MODE=offline_deterministic`, booting cleanly with zero API keys
 * and binding local Firebase Emulator hosts. In `live` mode, synthetic test adapters are strictly
 * disabled and missing credentials/ADC configurations are tracked so production runs never fake
 * deliverables.
 */
export function loadRuntimeConfig(
  env: Readonly<Record<string, string | undefined>> = process.env
): RuntimeConfig {
  const rawNodeEnv = nonEmptyOrUndefined(env.NODE_ENV) ?? "development";
  const nodeEnvResult = NodeEnvSchema.safeParse(rawNodeEnv);
  if (!nodeEnvResult.success) {
    throw new RuntimeConfigurationError(
      "INVALID_NODE_ENV",
      `Invalid NODE_ENV "${rawNodeEnv}". Expected development, test, staging, or production.`
    );
  }
  const nodeEnv = nodeEnvResult.data;
  const isDeployedCloudEnv = nodeEnv === "staging" || nodeEnv === "production";

  const rawRuntimeMode =
    nonEmptyOrUndefined(env.PROVIDER_RUNTIME_MODE) ?? "offline_deterministic";
  const runtimeModeResult = ProviderRuntimeModeSchema.safeParse(rawRuntimeMode);
  if (!runtimeModeResult.success) {
    throw new RuntimeConfigurationError(
      "INVALID_PROVIDER_RUNTIME_MODE",
      `Invalid PROVIDER_RUNTIME_MODE "${rawRuntimeMode}". Expected "offline_deterministic" or "live".`
    );
  }
  const runtimeMode = runtimeModeResult.data;

  if (isDeployedCloudEnv && runtimeMode === "offline_deterministic") {
    throw new RuntimeConfigurationError(
      "PRODUCTION_FORBIDS_OFFLINE_MODE",
      `NODE_ENV="${nodeEnv}" forbids PROVIDER_RUNTIME_MODE="offline_deterministic". Staging and production must run in "live" mode.`
    );
  }

  const defaultAllowTestAdapters = runtimeMode === "offline_deterministic";
  const allowOfflineTestAdapters = parseBooleanFlag(
    env.ALLOW_OFFLINE_TEST_ADAPTERS,
    defaultAllowTestAdapters,
    "ALLOW_OFFLINE_TEST_ADAPTERS"
  );

  if (runtimeMode === "live" && allowOfflineTestAdapters) {
    throw new RuntimeConfigurationError(
      "LIVE_MODE_FORBIDS_TEST_ADAPTERS",
      'PROVIDER_RUNTIME_MODE="live" forbids ALLOW_OFFLINE_TEST_ADAPTERS=true. Live mode never falls back to synthetic test fixtures.'
    );
  }

  if (runtimeMode === "offline_deterministic" && !allowOfflineTestAdapters) {
    throw new RuntimeConfigurationError(
      "OFFLINE_MODE_REQUIRES_TEST_ADAPTERS",
      'PROVIDER_RUNTIME_MODE="offline_deterministic" requires ALLOW_OFFLINE_TEST_ADAPTERS=true.'
    );
  }

  const defaultUseEmulators = runtimeMode === "offline_deterministic";
  const useEmulators = parseBooleanFlag(
    env.USE_FIREBASE_EMULATORS,
    defaultUseEmulators,
    "USE_FIREBASE_EMULATORS"
  );

  if (isDeployedCloudEnv && useEmulators) {
    throw new RuntimeConfigurationError(
      "PRODUCTION_FORBIDS_EMULATORS",
      `NODE_ENV="${nodeEnv}" forbids USE_FIREBASE_EMULATORS=true.`
    );
  }

  const configuredProjectId = nonEmptyOrUndefined(env.FIREBASE_PROJECT_ID);
  const firebaseProjectId =
    configuredProjectId ??
    (runtimeMode === "offline_deterministic"
      ? DEFAULT_DEMO_FIREBASE_PROJECT_ID
      : "");

  if (
    isDeployedCloudEnv &&
    (firebaseProjectId.length === 0 || firebaseProjectId.startsWith("demo-"))
  ) {
    throw new RuntimeConfigurationError(
      "INVALID_PRODUCTION_FIREBASE_PROJECT",
      `NODE_ENV="${nodeEnv}" requires a real non-demo FIREBASE_PROJECT_ID.`
    );
  }

  const storageBucket =
    nonEmptyOrUndefined(env.FIREBASE_STORAGE_BUCKET) ??
    `${firebaseProjectId || DEFAULT_DEMO_FIREBASE_PROJECT_ID}.firebasestorage.app`;

  const emulators: FirebaseEmulatorHosts = {
    authHost:
      nonEmptyOrUndefined(env.FIREBASE_AUTH_EMULATOR_HOST) ??
      DEFAULT_FIREBASE_EMULATOR_HOSTS.authHost,
    firestoreHost:
      nonEmptyOrUndefined(env.FIRESTORE_EMULATOR_HOST) ??
      DEFAULT_FIREBASE_EMULATOR_HOSTS.firestoreHost,
    storageHost:
      nonEmptyOrUndefined(env.FIREBASE_STORAGE_EMULATOR_HOST) ??
      DEFAULT_FIREBASE_EMULATOR_HOSTS.storageHost
  };

  const apiPort = parsePort(env.API_PORT, 8081, "API_PORT");
  const workerPort = parsePort(env.WORKER_PORT, 8082, "WORKER_PORT");

  const enableOptionalTts = parseBooleanFlag(
    env.ENABLE_OPTIONAL_TTS,
    false,
    "ENABLE_OPTIONAL_TTS"
  );

  const gcpProjectId = nonEmptyOrUndefined(env.GCP_PROJECT_ID);
  const gcpLocation = nonEmptyOrUndefined(env.GCP_LOCATION) ?? "us-central1";

  const reasoningApiKey = nonEmptyOrUndefined(env.GEMINI_REASONING_API_KEY);
  const imageApiKey = nonEmptyOrUndefined(env.GEMINI_IMAGE_API_KEY);
  const videoApiKey = nonEmptyOrUndefined(env.GEMINI_VIDEO_API_KEY);
  const ttsApiKey = nonEmptyOrUndefined(env.GEMINI_TTS_API_KEY);

  const resolveLiveAuthMode = (hasKey: boolean): ProviderAuthMode =>
    hasKey ? "SCOPED_API_KEY" : "GCP_ADC_SERVICE_IDENTITY";

  const isOffline = runtimeMode === "offline_deterministic";

  const models: Record<ProviderCapabilitySlot, ModelCapabilityBinding> = {
    reasoningVision: {
      capability: "reasoningVision",
      enabled: true,
      modelId:
        nonEmptyOrUndefined(env.MODEL_REASONING_VISION) ?? "gemini-4-hydrogen",
      apiSurface: isOffline ? "OFFLINE_FIXTURE" : "GENERATE_CONTENT",
      authMode: isOffline
        ? "OFFLINE_NONE"
        : resolveLiveAuthMode(Boolean(reasoningApiKey)),
      gcpProjectId: isOffline ? undefined : gcpProjectId,
      gcpLocation: isOffline ? undefined : gcpLocation,
      hasScopedApiKey: Boolean(reasoningApiKey)
    },
    imagePrimary: {
      capability: "imagePrimary",
      enabled: true,
      modelId:
        nonEmptyOrUndefined(env.MODEL_IMAGE_PRIMARY) ?? "gemini-nano-banana-3",
      apiSurface: isOffline ? "OFFLINE_FIXTURE" : "INTERACTIONS",
      authMode: isOffline
        ? "OFFLINE_NONE"
        : resolveLiveAuthMode(Boolean(imageApiKey)),
      gcpProjectId: isOffline ? undefined : gcpProjectId,
      gcpLocation: isOffline ? undefined : gcpLocation,
      hasScopedApiKey: Boolean(imageApiKey)
    },
    imageMultiRef: {
      capability: "imageMultiRef",
      enabled: true,
      modelId:
        nonEmptyOrUndefined(env.MODEL_IMAGE_MULTI_REF) ??
        "gemini-nano-banana-2.1",
      apiSurface: isOffline ? "OFFLINE_FIXTURE" : "GENERATE_CONTENT",
      authMode: isOffline
        ? "OFFLINE_NONE"
        : resolveLiveAuthMode(Boolean(imageApiKey)),
      gcpProjectId: isOffline ? undefined : gcpProjectId,
      gcpLocation: isOffline ? undefined : gcpLocation,
      hasScopedApiKey: Boolean(imageApiKey)
    },
    video: {
      capability: "video",
      enabled: true,
      modelId:
        nonEmptyOrUndefined(env.MODEL_VIDEO_PRIMARY) ?? "gemini-omni-1.2-flash",
      apiSurface: isOffline ? "OFFLINE_FIXTURE" : "INTERACTIONS",
      authMode: isOffline
        ? "OFFLINE_NONE"
        : resolveLiveAuthMode(Boolean(videoApiKey)),
      gcpProjectId: isOffline ? undefined : gcpProjectId,
      gcpLocation: isOffline ? undefined : gcpLocation,
      hasScopedApiKey: Boolean(videoApiKey)
    },
    optionalTts: {
      capability: "optionalTts",
      enabled: enableOptionalTts,
      modelId:
        nonEmptyOrUndefined(env.MODEL_OPTIONAL_TTS) ?? "gemini-3.8-flash-tts",
      apiSurface: isOffline ? "OFFLINE_FIXTURE" : "GENERATE_CONTENT",
      authMode: isOffline
        ? "OFFLINE_NONE"
        : resolveLiveAuthMode(Boolean(ttsApiKey)),
      gcpProjectId: isOffline ? undefined : gcpProjectId,
      gcpLocation: isOffline ? undefined : gcpLocation,
      hasScopedApiKey: Boolean(ttsApiKey)
    }
  };

  const missingRequirements: string[] = [];
  if (runtimeMode === "live") {
    if (!configuredProjectId) {
      missingRequirements.push("FIREBASE_PROJECT_ID");
    }
    for (const binding of Object.values(models)) {
      if (!binding.enabled) {
        continue;
      }
      if (!binding.hasScopedApiKey && !binding.gcpProjectId) {
        missingRequirements.push(
          `${binding.capability}: requires GCP_PROJECT_ID (for GCP_ADC_SERVICE_IDENTITY) or a capability-scoped API key`
        );
      }
    }
  }

  return {
    nodeEnv,
    runtimeMode,
    allowOfflineTestAdapters,
    isSyntheticTestFixture: isOffline,
    apiPort,
    workerPort,
    firebase: {
      projectId: firebaseProjectId,
      storageBucket,
      useEmulators,
      emulators
    },
    models,
    liveReadiness: {
      ready: runtimeMode === "live" ? missingRequirements.length === 0 : false,
      missingRequirements
    }
  };
}

/**
 * Guard invoked before admitting or executing any live generation request.
 * In `offline_deterministic` mode, returns immediately (offline test fixtures are explicitly active).
 * In `live` mode, refuses to run or fake outputs when live credentials or GCP ADC project bindings are missing.
 */
export function assertExecutionModeReady(config: RuntimeConfig): void {
  if (config.runtimeMode === "offline_deterministic") {
    return;
  }

  if (!config.liveReadiness.ready) {
    throw new LiveProviderUnavailableError(
      `Live runtime mode cannot execute without configured provider credentials/ADC: ${config.liveReadiness.missingRequirements.join("; ")}`,
      config.liveReadiness.missingRequirements
    );
  }
}

/**
 * Applies standard Firebase Admin SDK emulator environment variables when `config.firebase.useEmulators` is enabled.
 */
export function applyFirebaseEmulatorEnv(
  config: RuntimeConfig,
  targetEnv: Record<string, string | undefined> = process.env
): void {
  if (!config.firebase.useEmulators) {
    return;
  }
  targetEnv.GCLOUD_PROJECT = config.firebase.projectId;
  targetEnv.FIREBASE_AUTH_EMULATOR_HOST = config.firebase.emulators.authHost;
  targetEnv.FIRESTORE_EMULATOR_HOST = config.firebase.emulators.firestoreHost;
  targetEnv.FIREBASE_STORAGE_EMULATOR_HOST =
    config.firebase.emulators.storageHost;
}
