import type {
  CreativeDirectionId,
  ExecutionQualityTier,
  GoogleApiSurface,
  OutputResolutionTier,
  ProviderAuthMode,
  ProviderRuntimeMode,
  UsageProviderName
} from "@artforge/shared";
import type { ProviderCapabilitySlot } from "../../config/runtime-config.js";

export interface ModelEndpointBinding {
  readonly capability: ProviderCapabilitySlot;
  readonly modelId: string;
  readonly apiSurface: Exclude<GoogleApiSurface, "OFFLINE_FIXTURE">;
  readonly authMode: Exclude<ProviderAuthMode, "OFFLINE_NONE">;
  readonly gcpProjectId?: string;
  readonly gcpLocation?: string;
  readonly apiVersion?: "v1" | "v1beta";
  readonly secretName?: string;
}

export interface ProviderExecutionContext {
  readonly jobId: string;
  readonly userId: string;
  readonly directionId: CreativeDirectionId;
  readonly stageName: string;
  readonly runtimeMode: ProviderRuntimeMode;
  readonly qualityTier: ExecutionQualityTier;
  readonly timeoutMs: number;
  readonly abortSignal?: AbortSignal;
  readonly idempotencyKey: string;
}

export interface ProviderUsageMetrics {
  readonly providerName: UsageProviderName;
  readonly modelId: string;
  readonly apiSurface: GoogleApiSurface;
  readonly authMode: ProviderAuthMode;
  readonly isSyntheticTestFixture: boolean;
  readonly inputTokens?: number;
  readonly outputTokens?: number;
  readonly cachedInputTokens?: number;
  readonly imagesGeneratedCount?: number;
  readonly outputResolutionTier?: OutputResolutionTier;
  readonly videoSecondsGenerated?: number;
  readonly audioCharactersSynthesized?: number;
  readonly latencyMs: number;
  readonly measuredOrEstimatedCostUsd: number;
  readonly providerRequestId?: string;
}

export interface ProviderResult<T> {
  readonly data: T;
  readonly usage: ProviderUsageMetrics;
}
