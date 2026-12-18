import { describe, expect, it } from "vitest";
import {
  DEFAULT_DEMO_FIREBASE_PROJECT_ID,
  DEFAULT_FIREBASE_EMULATOR_HOSTS,
  LiveProviderUnavailableError,
  RuntimeConfigurationError,
  applyFirebaseEmulatorEnv,
  assertExecutionModeReady,
  bootstrapPhase0Backend,
  loadRuntimeConfig
} from "../src/index.js";

describe("@artforge/backend — Phase 0 RuntimeConfig & offline default mode", () => {
  it("defaults to offline_deterministic mode and boots without any API keys", () => {
    const { config, status } = bootstrapPhase0Backend({});

    expect(config.runtimeMode).toBe("offline_deterministic");
    expect(config.allowOfflineTestAdapters).toBe(true);
    expect(config.isSyntheticTestFixture).toBe(true);
    expect(config.firebase.useEmulators).toBe(true);
    expect(config.firebase.projectId).toBe(DEFAULT_DEMO_FIREBASE_PROJECT_ID);
    expect(config.firebase.emulators).toEqual(DEFAULT_FIREBASE_EMULATOR_HOSTS);

    expect(config.models.reasoningVision.apiSurface).toBe("OFFLINE_FIXTURE");
    expect(config.models.reasoningVision.authMode).toBe("OFFLINE_NONE");
    expect(config.models.optionalTts.enabled).toBe(false);

    expect(status).toEqual({
      phase: 0,
      service: "@artforge/backend",
      runtimeMode: "offline_deterministic",
      allowOfflineTestAdapters: true,
      isSyntheticTestFixture: true,
      useFirebaseEmulators: true,
      firebaseProjectId: "demo-artforge-ai"
    });
  });

  it("populates Firebase Emulator environment variables cleanly when useEmulators is true", () => {
    const config = loadRuntimeConfig({});
    const targetEnv: Record<string, string | undefined> = {};

    applyFirebaseEmulatorEnv(config, targetEnv);

    expect(targetEnv.GCLOUD_PROJECT).toBe("demo-artforge-ai");
    expect(targetEnv.FIREBASE_AUTH_EMULATOR_HOST).toBe("127.0.0.1:9099");
    expect(targetEnv.FIRESTORE_EMULATOR_HOST).toBe("127.0.0.1:8080");
    expect(targetEnv.FIREBASE_STORAGE_EMULATOR_HOST).toBe("127.0.0.1:9199");
  });

  it("forbids offline_deterministic mode or Firebase Emulators in staging and production", () => {
    expect(() =>
      loadRuntimeConfig({
        NODE_ENV: "production",
        PROVIDER_RUNTIME_MODE: "offline_deterministic"
      })
    ).toThrowError(RuntimeConfigurationError);

    expect(() =>
      loadRuntimeConfig({
        NODE_ENV: "staging",
        PROVIDER_RUNTIME_MODE: "live",
        FIREBASE_PROJECT_ID: "artforge-staging",
        USE_FIREBASE_EMULATORS: "true"
      })
    ).toThrowError(RuntimeConfigurationError);

    expect(() =>
      loadRuntimeConfig({
        NODE_ENV: "production",
        PROVIDER_RUNTIME_MODE: "live",
        FIREBASE_PROJECT_ID: "demo-artforge-ai"
      })
    ).toThrowError(RuntimeConfigurationError);
  });

  it("enforces zero fake fallback in live mode when credentials or ADC are missing", () => {
    expect(() =>
      loadRuntimeConfig({
        PROVIDER_RUNTIME_MODE: "live",
        ALLOW_OFFLINE_TEST_ADAPTERS: "true"
      })
    ).toThrowError(RuntimeConfigurationError);

    const unconfiguredLive = loadRuntimeConfig({
      PROVIDER_RUNTIME_MODE: "live"
    });

    expect(unconfiguredLive.allowOfflineTestAdapters).toBe(false);
    expect(unconfiguredLive.isSyntheticTestFixture).toBe(false);
    expect(unconfiguredLive.liveReadiness.ready).toBe(false);
    expect(unconfiguredLive.liveReadiness.missingRequirements.length).toBeGreaterThan(
      0
    );

    expect(() => assertExecutionModeReady(unconfiguredLive)).toThrowError(
      LiveProviderUnavailableError
    );
  });

  it("configures initial live Google model candidates and correct API surfaces when GCP ADC is provided", () => {
    const liveAdcConfig = loadRuntimeConfig({
      NODE_ENV: "production",
      PROVIDER_RUNTIME_MODE: "live",
      FIREBASE_PROJECT_ID: "artforge-prod-gcp",
      GCP_PROJECT_ID: "artforge-prod-gcp",
      GCP_LOCATION: "us-central1",
      ENABLE_OPTIONAL_TTS: "true"
    });

    expect(liveAdcConfig.liveReadiness.ready).toBe(true);
    expect(liveAdcConfig.allowOfflineTestAdapters).toBe(false);

    expect(liveAdcConfig.models.reasoningVision.modelId).toBe(
      "gemini-4-hydrogen"
    );
    expect(liveAdcConfig.models.reasoningVision.apiSurface).toBe(
      "GENERATE_CONTENT"
    );
    expect(liveAdcConfig.models.reasoningVision.authMode).toBe(
      "GCP_ADC_SERVICE_IDENTITY"
    );

    expect(liveAdcConfig.models.imagePrimary.modelId).toBe(
      "gemini-nano-banana-3"
    );
    expect(liveAdcConfig.models.imagePrimary.apiSurface).toBe("INTERACTIONS");

    expect(liveAdcConfig.models.imageMultiRef.modelId).toBe(
      "gemini-nano-banana-2.1"
    );
    expect(liveAdcConfig.models.imageMultiRef.apiSurface).toBe(
      "GENERATE_CONTENT"
    );

    expect(liveAdcConfig.models.video.modelId).toBe("gemini-omni-1.2-flash");
    expect(liveAdcConfig.models.video.apiSurface).toBe("INTERACTIONS");

    expect(liveAdcConfig.models.optionalTts.enabled).toBe(true);
    expect(liveAdcConfig.models.optionalTts.modelId).toBe(
      "gemini-3.8-flash-tts"
    );
    expect(liveAdcConfig.models.optionalTts.apiSurface).toBe(
      "GENERATE_CONTENT"
    );

    expect(() => assertExecutionModeReady(liveAdcConfig)).not.toThrow();
  });
});
