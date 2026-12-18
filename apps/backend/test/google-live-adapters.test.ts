import type { GoogleGenAIOptions } from "@google/genai";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  EnvScopedSecretResolver,
  GoogleGenAiClientFactory,
  LiveProviderUnavailableError,
  ModelEligibilityProbe,
  ProviderError,
  ProviderSafetyBlockedError,
  ProviderSchemaValidationError,
  createGoogleLiveAdapters,
  loadRuntimeConfig,
  type GoogleSdkClient,
  type ProviderExecutionContext
} from "../src/index.js";

const LIVE_CTX: ProviderExecutionContext = {
  jobId: "job_live_test_01",
  userId: "user_live_test_01",
  directionId: "ARTISTIC_GRAPHIC_DESIGN",
  stageName: "LiveAdapterUnitTest",
  runtimeMode: "live",
  qualityTier: "PREMIUM",
  timeoutMs: 15_000,
  idempotencyKey: "idem_live_01"
};

describe("Phase 2 — Google Credential Resolver, Probe & Live Adapters (Mocked SDK)", () => {
  it("isolates capability-scoped API keys, ignores VITE_* vars, and supports ADC regional & global bindings", async () => {
    const resolver = new EnvScopedSecretResolver({
      GEMINI_REASONING_API_KEY: "AIzaReasoningSecret1234567",
      GEMINI_API_KEY: "AIzaCatchAllShouldNotBeUsed",
      VITE_GEMINI_API_KEY: "AIzaClientLeakShouldBeIgnored"
    });

    expect(await resolver.resolveSecret("GEMINI_REASONING_API_KEY")).toBe(
      "AIzaReasoningSecret1234567"
    );
    expect(await resolver.resolveSecret("GEMINI_IMAGE_API_KEY")).toBeUndefined();
    expect(await resolver.resolveSecret("VITE_GEMINI_API_KEY")).toBeUndefined();

    // Offline config blocks live client initialization
    const offlineConfig = loadRuntimeConfig({});
    const offlineFactory = new GoogleGenAiClientFactory({
      config: offlineConfig
    });
    await expect(
      offlineFactory.getClientForCapability("reasoningVision")
    ).rejects.toThrowError(LiveProviderUnavailableError);

    // Offline ModelEligibilityProbe performs zero network calls
    const offlineProbe = new ModelEligibilityProbe({
      config: offlineConfig,
      clientFactory: offlineFactory
    });
    const offlineReport = await offlineProbe.probeAll();
    expect(offlineReport.networkProbed).toBe(false);
    expect(offlineReport.eligibleCount).toBe(0);

    // Live ADC config with global location + scoped reasoning API key
    const capturedOptions: GoogleGenAIOptions[] = [];
    const liveConfig = loadRuntimeConfig({
      PROVIDER_RUNTIME_MODE: "live",
      FIREBASE_PROJECT_ID: "artforge-prod",
      GCP_PROJECT_ID: "artforge-prod",
      GCP_LOCATION: "global",
      GEMINI_REASONING_API_KEY: "AIzaReasoningSecret1234567"
    });

    const mockSdk: GoogleSdkClient = {
      models: {
        generateContent: async () => ({ text: "{}" }),
        get: async ({ model }) => {
          if (model.includes("omni")) {
            throw new Error("404 NOT_FOUND: model unavailable in region");
          }
          return { name: model };
        }
      },
      interactions: {
        create: async () => ({ id: "int_1", status: "completed" })
      }
    };

    const liveFactory = new GoogleGenAiClientFactory({
      config: liveConfig,
      secretResolver: new EnvScopedSecretResolver({
        GEMINI_REASONING_API_KEY: "AIzaReasoningSecret1234567"
      }),
      sdkFactory: (opts) => {
        capturedOptions.push(opts);
        return mockSdk;
      }
    });

    const reasoningBinding = await liveFactory.getClientForCapability(
      "reasoningVision"
    );
    expect(reasoningBinding.binding.authMode).toBe("SCOPED_API_KEY");
    expect(capturedOptions[0]).toMatchObject({
      apiKey: "AIzaReasoningSecret1234567"
    });

    const imageBinding = await liveFactory.getClientForCapability(
      "imagePrimary"
    );
    expect(imageBinding.binding.authMode).toBe("GCP_ADC_SERVICE_IDENTITY");
    expect(capturedOptions[1]).toMatchObject({
      vertexai: true,
      project: "artforge-prod",
      location: "global"
    });

    const liveProbe = new ModelEligibilityProbe({
      config: liveConfig,
      clientFactory: liveFactory
    });
    const probeReport = await liveProbe.probeAll();
    expect(probeReport.networkProbed).toBe(true);
    expect(probeReport.totalEnabled).toBe(4); // optionalTts disabled
    expect(probeReport.eligibleCount).toBe(3); // reasoning, imagePrimary, imageMultiRef pass; video fails 404
    const videoProbe = probeReport.results.find((r) => r.capability === "video");
    expect(videoProbe?.eligible).toBe(false);
    expect(videoProbe?.reason).toContain("404");
  });

  it("executes 1-turn Zod JSON repair in GoogleGeminiReasoningVisionAdapter and halts on unrepairable output or SAFETY block", async () => {
    const liveConfig = loadRuntimeConfig({
      PROVIDER_RUNTIME_MODE: "live",
      FIREBASE_PROJECT_ID: "artforge-prod",
      GCP_PROJECT_ID: "artforge-prod",
      MODEL_REASONING_VISION: "gemini-4-hydrogen"
    });

    let callCount = 0;
    const repairSdk: GoogleSdkClient = {
      models: {
        generateContent: async () => {
          callCount += 1;
          if (callCount === 1) {
            return {
              text: '{"headline": ""}', // fails min(1)
              usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 10 }
            };
          }
          return {
            text: '{"headline": "Luminous Horizon"}',
            usageMetadata: { promptTokenCount: 140, candidatesTokenCount: 15 }
          };
        },
        get: async ({ model }) => ({ name: model })
      },
      interactions: {
        create: async () => ({ id: "int_unused" })
      }
    };

    const adapters = createGoogleLiveAdapters({
      config: liveConfig,
      clientFactory: new GoogleGenAiClientFactory({
        config: liveConfig,
        sdkFactory: () => repairSdk
      })
    });

    const OutputSchema = z.object({ headline: z.string().min(1) });
    const repaired = await adapters.reasoning.generateStructured(
      {
        systemInstruction: "Return headline JSON",
        promptPayload: { brand: "Lumen" },
        outputSchema: OutputSchema
      },
      LIVE_CTX
    );

    expect(callCount).toBe(2);
    expect(repaired.data.headline).toBe("Luminous Horizon");
    expect(repaired.usage.modelId).toBe("gemini-4-hydrogen");
    expect(repaired.usage.apiSurface).toBe("GENERATE_CONTENT");
    expect(repaired.usage.isSyntheticTestFixture).toBe(false);
    expect(repaired.usage.inputTokens).toBe(240);

    // Fails with ProviderSchemaValidationError if repair turn also invalid
    const badSdk: GoogleSdkClient = {
      models: {
        generateContent: async () => ({ text: "not-json" }),
        get: async () => ({})
      },
      interactions: { create: async () => ({ id: "int_unused" }) }
    };
    const badAdapters = createGoogleLiveAdapters({
      config: liveConfig,
      clientFactory: new GoogleGenAiClientFactory({
        config: liveConfig,
        sdkFactory: () => badSdk
      })
    });
    await expect(
      badAdapters.reasoning.generateStructured(
        {
          systemInstruction: "Return headline JSON",
          promptPayload: {},
          outputSchema: OutputSchema
        },
        LIVE_CTX
      )
    ).rejects.toThrowError(ProviderSchemaValidationError);

    // Safety finishReason triggers ProviderSafetyBlockedError
    const safetySdk: GoogleSdkClient = {
      models: {
        generateContent: async () => ({
          candidates: [{ finishReason: "SAFETY" }]
        }),
        get: async () => ({})
      },
      interactions: { create: async () => ({ id: "int_unused" }) }
    };
    const safetyAdapters = createGoogleLiveAdapters({
      config: liveConfig,
      clientFactory: new GoogleGenAiClientFactory({
        config: liveConfig,
        sdkFactory: () => safetySdk
      })
    });
    await expect(
      safetyAdapters.reasoning.generateStructured(
        {
          systemInstruction: "Return headline JSON",
          promptPayload: {},
          outputSchema: OutputSchema
        },
        LIVE_CTX
      )
    ).rejects.toThrowError(ProviderSafetyBlockedError);
  });

  it("routes Nano Banana 3/2.1, Omni Video, and optional TTS to their verified API surfaces", async () => {
    const liveConfig = loadRuntimeConfig({
      PROVIDER_RUNTIME_MODE: "live",
      FIREBASE_PROJECT_ID: "artforge-prod",
      GCP_PROJECT_ID: "artforge-prod",
      ENABLE_OPTIONAL_TTS: "true"
    });

    const recordedCalls: Array<{ surface: string; model: string }> = [];
    const mediaSdk: GoogleSdkClient = {
      models: {
        generateContent: async (params) => {
          const model = String(params.model);
          recordedCalls.push({ surface: "GENERATE_CONTENT", model });
          if (model.includes("tts")) {
            return {
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        inlineData: {
                          mimeType: "audio/wav",
                          data: Buffer.from("RIFFfakewav").toString("base64")
                        }
                      }
                    ]
                  }
                }
              ],
              usageMetadata: { promptTokenCount: 20, candidatesTokenCount: 40 }
            };
          }
          return {
            candidates: [
              {
                content: {
                  parts: [
                    {
                      inlineData: {
                        mimeType: "image/png",
                        data: Buffer.from("png-bytes").toString("base64")
                      }
                    }
                  ]
                }
              }
            ],
            usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 100 }
          };
        },
        get: async ({ model }) => ({ name: model })
      },
      interactions: {
        create: async (params) => {
          const model = String(params.model);
          recordedCalls.push({ surface: "INTERACTIONS", model });
          if (model.includes("omni")) {
            return {
              id: "int_vid_01",
              status: "completed",
              output_video: {
                data: Buffer.from("mp4-bytes").toString("base64"),
                mime_type: "video/mp4"
              },
              usage: { total_input_tokens: 80, total_output_tokens: 160 }
            };
          }
          return {
            id: "int_img_01",
            status: "completed",
            output_image: {
              data: Buffer.from("rgba-png").toString("base64"),
              mime_type: "image/png"
            },
            usage: { total_input_tokens: 60, total_output_tokens: 120 }
          };
        }
      }
    };

    const adapters = createGoogleLiveAdapters({
      config: liveConfig,
      clientFactory: new GoogleGenAiClientFactory({
        config: liveConfig,
        sdkFactory: () => mediaSdk
      })
    });

    // 1. Nano Banana 3 segmentation via Interactions API
    const seg = await adapters.imageEditing.segmentSubject(
      {
        sourceImageBuffer: Buffer.from("src"),
        mimeType: "image/png",
        targetSubjectDescription: "watch"
      },
      LIVE_CTX
    );
    expect(seg.usage.apiSurface).toBe("INTERACTIONS");
    expect(seg.usage.modelId).toBe("gemini-nano-banana-3");

    // 2. Nano Banana 2.1 multi-ref generation via GenerateContent API
    const multiRefImg = await adapters.imageGeneration.generateImage(
      {
        prompt: "Storyboard frame",
        aspectRatio: "16:9",
        resolution: "2K",
        backgroundMode: "opaque",
        referenceImages: [
          {
            buffer: Buffer.from("ref1"),
            mimeType: "image/png",
            role: "CHARACTER_ANCHOR"
          },
          {
            buffer: Buffer.from("ref2"),
            mimeType: "image/png",
            role: "SUBJECT_IDENTITY"
          }
        ]
      },
      LIVE_CTX
    );
    expect(multiRefImg.data.synthIdWatermarked).toBe(true);
    expect(multiRefImg.usage.modelId).toBe("gemini-nano-banana-2.1");
    expect(multiRefImg.usage.apiSurface).toBe("GENERATE_CONTENT");

    // 3. Enforce maxReferenceImages = 14
    const tooManyRefs = Array.from({ length: 15 }, () => ({
      buffer: Buffer.from("x"),
      mimeType: "image/png" as const,
      role: "STYLE_ANCHOR" as const
    }));
    await expect(
      adapters.imageGeneration.generateImage(
        {
          prompt: "Overflow",
          aspectRatio: "1:1",
          resolution: "1K",
          backgroundMode: "opaque",
          referenceImages: tooManyRefs
        },
        LIVE_CTX
      )
    ).rejects.toThrowError(ProviderError);

    // 4. Gemini Omni Video via Interactions API
    const clip = await adapters.videoGeneration.generateClip(
      {
        prompt: "Macro reveal",
        startKeyframePng: Buffer.from("kf"),
        durationSeconds: 8,
        aspectRatio: "16:9",
        cameraMotionDirective: "ORBIT_ARC",
        generateNativeAudio: true
      },
      LIVE_CTX
    );
    expect(clip.usage.modelId).toBe("gemini-omni-1.2-flash");
    expect(clip.usage.apiSurface).toBe("INTERACTIONS");
    expect(clip.data.durationSeconds).toBe(8);

    // 5. Optional TTS via GenerateContent API (v1beta)
    const tts = await adapters.speechSynthesis!.synthesizeSpeech(
      {
        text: "Crafted for studio clarity.",
        voicePresetId: "StudioNarrator",
        languageCode: "en-US"
      },
      LIVE_CTX
    );
    expect(tts.usage.modelId).toBe("gemini-3.8-flash-tts");
    expect(tts.usage.apiSurface).toBe("GENERATE_CONTENT");
    expect(tts.data.mimeType).toBe("audio/wav");

    expect(recordedCalls).toEqual([
      { surface: "INTERACTIONS", model: "gemini-nano-banana-3" },
      { surface: "GENERATE_CONTENT", model: "gemini-nano-banana-2.1" },
      { surface: "INTERACTIONS", model: "gemini-omni-1.2-flash" },
      { surface: "GENERATE_CONTENT", model: "gemini-3.8-flash-tts" }
    ]);
  });
});
