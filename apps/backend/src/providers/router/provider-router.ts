import { randomUUID } from "node:crypto";
import type { z } from "zod";
import {
  type ArtDirectionBrief,
  type UsageEvent,
  type VisualAnalysisProfile
} from "@artforge/shared";
import {
  LiveProviderUnavailableError,
  type RuntimeConfig,
  assertExecutionModeReady
} from "../../config/runtime-config.js";
import type { UsageTelemetryService } from "../../services/usage-telemetry.service.js";
import { createDeterministicTestAdapters } from "../deterministic/deterministic-adapters.js";
import {
  type AnalyzeSourceAssetInput,
  type EvaluateDeliverableRequest,
  type GenerateImageRequest,
  type GenerateVideoClipRequest,
  type GeneratedImagePayload,
  type GeneratedVideoClipPayload,
  type IdentityZoneDetection,
  type MaskedSceneEditRequest,
  ProviderCapabilityDisabledError,
  ProviderError,
  type ProviderExecutionContext,
  type ProviderPortBundle,
  type ProviderResult,
  type QualityEvaluationOutput,
  type SegmentSubjectOutput,
  type SegmentSubjectRequest,
  type StructuredReasoningRequest,
  type SynthesizeArtDirectionInput,
  type SynthesizeSpeechPayload,
  type SynthesizeSpeechRequest,
  type UpscaleImageRequest
} from "../interfaces/index.js";

export const DEFAULT_PROVIDER_RETRY_DELAYS_MS: readonly number[] = [
  1000, 3000, 8000
];

export interface ProviderRouterDependencies {
  readonly config: RuntimeConfig;
  readonly telemetryService?: UsageTelemetryService;
  readonly deterministicAdapters?: ProviderPortBundle;
  readonly liveAdapters?: ProviderPortBundle;
  readonly retryDelaysMs?: readonly number[];
  readonly sleep?: (ms: number) => Promise<void>;
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Central provider gateway enforcing:
 * - Strict isolation between `offline_deterministic` and `live` runtime modes
 * - Zero fake fallback in `live` mode
 * - Bounded exponential backoff retries ONLY on retryable transient/rate-limit errors
 * - Optional TTS gating
 * - Automatic `/usageEvents` metering for every completed provider call
 */
export class ProviderRouter {
  private readonly config: RuntimeConfig;
  private readonly telemetryService?: UsageTelemetryService;
  private readonly deterministicAdapters: ProviderPortBundle;
  private readonly liveAdapters?: ProviderPortBundle;
  private readonly retryDelaysMs: readonly number[];
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(deps: ProviderRouterDependencies) {
    this.config = deps.config;
    this.telemetryService = deps.telemetryService;
    this.deterministicAdapters =
      deps.deterministicAdapters ?? createDeterministicTestAdapters();
    this.liveAdapters = deps.liveAdapters;
    this.retryDelaysMs =
      deps.retryDelaysMs ?? DEFAULT_PROVIDER_RETRY_DELAYS_MS;
    this.sleep = deps.sleep ?? defaultSleep;
  }

  public isSpeechSynthesisEnabled(): boolean {
    return this.config.models.optionalTts.enabled;
  }

  private resolveBundle(ctx: ProviderExecutionContext): ProviderPortBundle {
    if (ctx.runtimeMode !== this.config.runtimeMode) {
      throw new ProviderError({
        code: "VALIDATION_ERROR",
        providerName:
          this.config.runtimeMode === "offline_deterministic"
            ? "offline-deterministic-fixture"
            : "google-gemini",
        modelId: "provider-router",
        retryable: false,
        httpStatus: 400,
        message: `Execution context runtimeMode="${ctx.runtimeMode}" does not match configured runtimeMode="${this.config.runtimeMode}".`
      });
    }

    if (this.config.runtimeMode === "offline_deterministic") {
      if (!this.config.allowOfflineTestAdapters) {
        throw new LiveProviderUnavailableError(
          "Offline test adapters are disabled.",
          ["ALLOW_OFFLINE_TEST_ADAPTERS=true"]
        );
      }
      return this.deterministicAdapters;
    }

    // Live mode: hard forbid synthetic test adapters and validate readiness.
    if (this.config.allowOfflineTestAdapters) {
      throw new LiveProviderUnavailableError(
        "Live mode forbids offline test adapters.",
        ["ALLOW_OFFLINE_TEST_ADAPTERS=false"]
      );
    }

    assertExecutionModeReady(this.config);

    if (!this.liveAdapters) {
      throw new LiveProviderUnavailableError(
        "Live runtime mode requires configured live provider adapters; synthetic fallback is forbidden.",
        ["liveAdapters"]
      );
    }

    return this.liveAdapters;
  }

  private async executeWithRetryAndMetering<T>(
    ctx: ProviderExecutionContext,
    operation: (bundle: ProviderPortBundle) => Promise<ProviderResult<T>>
  ): Promise<ProviderResult<T>> {
    const bundle = this.resolveBundle(ctx);
    let attempt = 0;

    for (;;) {
      if (ctx.abortSignal?.aborted) {
        throw new ProviderError({
          code: "INTERNAL_ERROR",
          providerName:
            this.config.runtimeMode === "offline_deterministic"
              ? "offline-deterministic-fixture"
              : "google-gemini",
          modelId: "provider-router",
          retryable: false,
          message: `Provider call aborted for stage "${ctx.stageName}".`
        });
      }

      try {
        const result = await operation(bundle);
        await this.recordUsage(ctx, result);
        return result;
      } catch (err) {
        const retryable = err instanceof ProviderError && err.retryable;
        if (!retryable || attempt >= this.retryDelaysMs.length) {
          throw err;
        }
        const baseDelay = this.retryDelaysMs[attempt] ?? 1000;
        const jitter = Math.floor(baseDelay * 0.1 * Math.random());
        attempt += 1;
        await this.sleep(baseDelay + jitter);
      }
    }
  }

  private async recordUsage<T>(
    ctx: ProviderExecutionContext,
    result: ProviderResult<T>
  ): Promise<void> {
    if (!this.telemetryService) {
      return;
    }

    const evt: UsageEvent = {
      eventId: `evt_${randomUUID()}`,
      jobId: ctx.jobId,
      ownerUserId: ctx.userId,
      directionId: ctx.directionId,
      stageName: ctx.stageName,
      runtimeMode: this.config.runtimeMode,
      providerName: result.usage.providerName,
      modelId: result.usage.modelId,
      apiSurface: result.usage.apiSurface,
      authMode: result.usage.authMode,
      isSyntheticTestFixture: result.usage.isSyntheticTestFixture,
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      cachedInputTokens: result.usage.cachedInputTokens,
      imagesGeneratedCount: result.usage.imagesGeneratedCount,
      outputResolutionTier: result.usage.outputResolutionTier,
      videoSecondsGenerated: result.usage.videoSecondsGenerated,
      audioCharactersSynthesized: result.usage.audioCharactersSynthesized,
      latencyMs: result.usage.latencyMs,
      measuredOrEstimatedCostUsd: result.usage.measuredOrEstimatedCostUsd,
      providerRequestId: result.usage.providerRequestId,
      createdAt: new Date().toISOString()
    };

    await this.telemetryService.recordProviderUsageEvent(evt);
  }

  public analyzeSourceAsset(
    input: AnalyzeSourceAssetInput,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<VisualAnalysisProfile>> {
    return this.executeWithRetryAndMetering(ctx, (b) =>
      b.vision.analyzeSourceAsset(input, ctx)
    );
  }

  public detectIdentityZones(
    input: { readonly imageBuffer: Buffer; readonly mimeType: string },
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<IdentityZoneDetection[]>> {
    return this.executeWithRetryAndMetering(ctx, (b) =>
      b.vision.detectIdentityZones(input, ctx)
    );
  }

  public generateStructured<TSchema extends z.ZodType>(
    req: StructuredReasoningRequest<TSchema>,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<z.infer<TSchema>>> {
    return this.executeWithRetryAndMetering(ctx, (b) =>
      b.reasoning.generateStructured(req, ctx)
    );
  }

  public synthesizeArtDirectionBrief(
    input: SynthesizeArtDirectionInput,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<ArtDirectionBrief>> {
    return this.executeWithRetryAndMetering(ctx, (b) =>
      b.artDirection.synthesizeBrief(input, ctx)
    );
  }

  public generateImage(
    req: GenerateImageRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>> {
    return this.executeWithRetryAndMetering(ctx, (b) =>
      b.imageGeneration.generateImage(req, ctx)
    );
  }

  public segmentSubject(
    req: SegmentSubjectRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<SegmentSubjectOutput>> {
    return this.executeWithRetryAndMetering(ctx, (b) =>
      b.imageEditing.segmentSubject(req, ctx)
    );
  }

  public editWithProtectionMask(
    req: MaskedSceneEditRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>> {
    return this.executeWithRetryAndMetering(ctx, (b) =>
      b.imageEditing.editWithProtectionMask(req, ctx)
    );
  }

  public upscaleImage(
    req: UpscaleImageRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>> {
    return this.executeWithRetryAndMetering(ctx, (b) =>
      b.imageEditing.upscaleImage(req, ctx)
    );
  }

  public generateVideoClip(
    req: GenerateVideoClipRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedVideoClipPayload>> {
    return this.executeWithRetryAndMetering(ctx, (b) =>
      b.videoGeneration.generateClip(req, ctx)
    );
  }

  public evaluateDeliverable(
    req: EvaluateDeliverableRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<QualityEvaluationOutput>> {
    return this.executeWithRetryAndMetering(ctx, (b) =>
      b.qualityEvaluation.evaluateDeliverable(req, ctx)
    );
  }

  public synthesizeSpeech(
    req: SynthesizeSpeechRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<SynthesizeSpeechPayload>> {
    if (!this.config.models.optionalTts.enabled) {
      throw new ProviderCapabilityDisabledError({
        providerName:
          this.config.runtimeMode === "offline_deterministic"
            ? "offline-deterministic-fixture"
            : "google-gemini-tts",
        modelId: this.config.models.optionalTts.modelId,
        message:
          "Optional SpeechSynthesisProvider (TTS) is disabled (ENABLE_OPTIONAL_TTS=false)."
      });
    }

    return this.executeWithRetryAndMetering(ctx, (b) => {
      if (!b.speechSynthesis) {
        throw new ProviderCapabilityDisabledError({
          providerName:
            this.config.runtimeMode === "offline_deterministic"
              ? "offline-deterministic-fixture"
              : "google-gemini-tts",
          modelId: this.config.models.optionalTts.modelId,
          message: "No SpeechSynthesisProvider adapter is bound."
        });
      }
      return b.speechSynthesis.synthesizeSpeech(req, ctx);
    });
  }
}
