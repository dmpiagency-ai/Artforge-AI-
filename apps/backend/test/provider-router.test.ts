import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import {
  InMemoryUsageEventStore,
  LiveProviderUnavailableError,
  ProviderCapabilityDisabledError,
  ProviderError,
  ProviderModelAccessError,
  ProviderRateLimitError,
  ProviderRouter,
  ProviderSafetyBlockedError,
  UsageTelemetryService,
  createDeterministicTestAdapters,
  loadRuntimeConfig,
  type ProviderExecutionContext,
  type ProviderPortBundle
} from "../src/index.js";

function createContext(
  runtimeMode: "offline_deterministic" | "live"
): ProviderExecutionContext {
  return {
    jobId: "job_router_01",
    userId: "user_router_01",
    directionId: "PERFORMANCE_MARKETING",
    stageName: "VisualIntelligence",
    runtimeMode,
    qualityTier: "STANDARD",
    timeoutMs: 10_000,
    idempotencyKey: "idem_router_01"
  };
}

async function samplePng(): Promise<Buffer> {
  return sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: { r: 10, g: 20, b: 30, alpha: 1 }
    }
  })
    .png()
    .toBuffer();
}

describe("Phase 2 — ProviderRouter Mode Guards, Retries & Telemetry", () => {
  it("routes offline_deterministic requests and records valid UsageEvents without API keys", async () => {
    const config = loadRuntimeConfig({});
    const store = new InMemoryUsageEventStore();
    const telemetryService = new UsageTelemetryService(store, config);
    const router = new ProviderRouter({ config, telemetryService });

    const png = await samplePng();
    const res = await router.analyzeSourceAsset(
      { imageBuffer: png, mimeType: "image/png", width: 512, height: 512 },
      createContext("offline_deterministic")
    );

    expect(res.usage.isSyntheticTestFixture).toBe(true);
    expect(res.usage.apiSurface).toBe("OFFLINE_FIXTURE");
    expect(res.usage.authMode).toBe("OFFLINE_NONE");

    const events = await store.listByUser("user_router_01");
    expect(events).toHaveLength(1);
    expect(events[0]?.runtimeMode).toBe("offline_deterministic");
    expect(events[0]?.isSyntheticTestFixture).toBe(true);
  });

  it("blocks optional TTS when ENABLE_OPTIONAL_TTS=false and enables it when true", async () => {
    const disabledConfig = loadRuntimeConfig({});
    const disabledRouter = new ProviderRouter({ config: disabledConfig });
    expect(disabledRouter.isSpeechSynthesisEnabled()).toBe(false);

    expect(() =>
      disabledRouter.synthesizeSpeech(
        {
          text: "Hello",
          voicePresetId: "Studio",
          languageCode: "en-US"
        },
        createContext("offline_deterministic")
      )
    ).toThrowError(ProviderCapabilityDisabledError);

    const enabledConfig = loadRuntimeConfig({ ENABLE_OPTIONAL_TTS: "true" });
    const enabledRouter = new ProviderRouter({ config: enabledConfig });
    expect(enabledRouter.isSpeechSynthesisEnabled()).toBe(true);

    const res = await enabledRouter.synthesizeSpeech(
      {
        text: "Hello studio",
        voicePresetId: "Studio",
        languageCode: "en-US"
      },
      createContext("offline_deterministic")
    );
    expect(res.data.mimeType).toBe("audio/wav");
  });

  it("refuses mismatched runtimeMode and never fakes live outputs when credentials or live adapters are missing", async () => {
    const offlineConfig = loadRuntimeConfig({});
    const offlineRouter = new ProviderRouter({ config: offlineConfig });
    const png = await samplePng();

    await expect(
      offlineRouter.analyzeSourceAsset(
        { imageBuffer: png, mimeType: "image/png", width: 512, height: 512 },
        createContext("live")
      )
    ).rejects.toThrowError(ProviderError);

    const unconfiguredLiveConfig = loadRuntimeConfig({
      PROVIDER_RUNTIME_MODE: "live"
    });
    const unconfiguredRouter = new ProviderRouter({
      config: unconfiguredLiveConfig
    });

    await expect(
      unconfiguredRouter.analyzeSourceAsset(
        { imageBuffer: png, mimeType: "image/png", width: 512, height: 512 },
        createContext("live")
      )
    ).rejects.toThrowError(LiveProviderUnavailableError);

    // Configured live mode with no liveAdapters STILL throws LiveProviderUnavailableError (no fallback to deterministic)
    const configuredLiveNoAdapters = loadRuntimeConfig({
      PROVIDER_RUNTIME_MODE: "live",
      FIREBASE_PROJECT_ID: "artforge-staging",
      GCP_PROJECT_ID: "artforge-staging"
    });
    const noLiveRouter = new ProviderRouter({
      config: configuredLiveNoAdapters
    });

    await expect(
      noLiveRouter.analyzeSourceAsset(
        { imageBuffer: png, mimeType: "image/png", width: 512, height: 512 },
        createContext("live")
      )
    ).rejects.toThrowError(LiveProviderUnavailableError);
  });

  it("retries retryable 429/503 errors with backoff and halts immediately on SAFETY or MODEL_ACCESS_DENIED without falling back to offline", async () => {
    const liveConfig = loadRuntimeConfig({
      PROVIDER_RUNTIME_MODE: "live",
      FIREBASE_PROJECT_ID: "artforge-prod",
      GCP_PROJECT_ID: "artforge-prod"
    });

    const deterministic = createDeterministicTestAdapters();
    const detSpy = vi.spyOn(deterministic.vision, "analyzeSourceAsset");

    let attempts = 0;
    const fakeLive: ProviderPortBundle = {
      ...deterministic,
      vision: {
        providerId: "mock-live-vision",
        analyzeSourceAsset: async (input, ctx) => {
          attempts += 1;
          if (attempts < 3) {
            throw new ProviderRateLimitError({
              providerName: "google-gemini",
              modelId: "gemini-4-hydrogen",
              message: "429 RESOURCE_EXHAUSTED"
            });
          }
          const base = await deterministic.vision.analyzeSourceAsset(input, ctx);
          return {
            data: base.data,
            usage: {
              providerName: "google-gemini",
              modelId: "gemini-4-hydrogen",
              apiSurface: "GENERATE_CONTENT",
              authMode: "GCP_ADC_SERVICE_IDENTITY",
              isSyntheticTestFixture: false,
              inputTokens: 1200,
              outputTokens: 450,
              latencyMs: 320,
              measuredOrEstimatedCostUsd: 0.0015
            }
          };
        },
        detectIdentityZones: deterministic.vision.detectIdentityZones
      }
    };

    const sleepCalls: number[] = [];
    const store = new InMemoryUsageEventStore();
    const telemetryService = new UsageTelemetryService(store, liveConfig);
    const router = new ProviderRouter({
      config: liveConfig,
      telemetryService,
      deterministicAdapters: deterministic,
      liveAdapters: fakeLive,
      retryDelaysMs: [10, 20, 40],
      sleep: async (ms) => {
        sleepCalls.push(ms);
      }
    });

    const png = await samplePng();
    const ok = await router.analyzeSourceAsset(
      { imageBuffer: png, mimeType: "image/png", width: 512, height: 512 },
      createContext("live")
    );
    expect(attempts).toBe(3);
    expect(sleepCalls).toHaveLength(2);
    expect(ok.usage.isSyntheticTestFixture).toBe(false);
    expect(detSpy).toHaveBeenCalledTimes(1); // called once inside fakeLive helper, NOT as fallback

    // Non-retryable SAFETY block: 0 retries, never falls back
    let safetyCalls = 0;
    const safetyLive: ProviderPortBundle = {
      ...fakeLive,
      vision: {
        providerId: "mock-live-safety",
        analyzeSourceAsset: async () => {
          safetyCalls += 1;
          throw new ProviderSafetyBlockedError({
            providerName: "google-gemini",
            modelId: "gemini-4-hydrogen",
            message: "Blocked by safety policy"
          });
        },
        detectIdentityZones: deterministic.vision.detectIdentityZones
      }
    };

    const safetyRouter = new ProviderRouter({
      config: liveConfig,
      deterministicAdapters: deterministic,
      liveAdapters: safetyLive,
      retryDelaysMs: [10, 20],
      sleep: async () => undefined
    });

    await expect(
      safetyRouter.analyzeSourceAsset(
        { imageBuffer: png, mimeType: "image/png", width: 512, height: 512 },
        createContext("live")
      )
    ).rejects.toThrowError(ProviderSafetyBlockedError);
    expect(safetyCalls).toBe(1);

    // Non-retryable MODEL_ACCESS_DENIED: 0 retries
    let accessCalls = 0;
    const accessLive: ProviderPortBundle = {
      ...fakeLive,
      vision: {
        providerId: "mock-live-access",
        analyzeSourceAsset: async () => {
          accessCalls += 1;
          throw new ProviderModelAccessError({
            providerName: "google-gemini",
            modelId: "gemini-4-carbon",
            httpStatus: 403,
            message: "Model not eligible in region"
          });
        },
        detectIdentityZones: deterministic.vision.detectIdentityZones
      }
    };
    const accessRouter = new ProviderRouter({
      config: liveConfig,
      deterministicAdapters: deterministic,
      liveAdapters: accessLive,
      retryDelaysMs: [10, 20],
      sleep: async () => undefined
    });

    await expect(
      accessRouter.analyzeSourceAsset(
        { imageBuffer: png, mimeType: "image/png", width: 512, height: 512 },
        createContext("live")
      )
    ).rejects.toThrowError(ProviderModelAccessError);
    expect(accessCalls).toBe(1);
  });
});
