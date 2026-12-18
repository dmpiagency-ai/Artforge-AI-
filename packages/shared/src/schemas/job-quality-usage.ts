import { z } from "zod";
import {
  AspectRatioSchema,
  CreativeDirectionIdSchema,
  GeneratedAssetMimeTypeSchema,
  GeneratedAssetRoleSchema,
  GoogleApiSurfaceSchema,
  HexColorSchema,
  IsoDateTimeSchema,
  OutputResolutionTierSchema,
  ProviderAuthModeSchema,
  ProviderRuntimeModeSchema,
  QualityTierSchema
} from "../domain/enums.js";
import { JobStatusSchema } from "../domain/job-state-machine.js";

export const QualityDimensionSchema = z.enum([
  "PRODUCT_FIDELITY",
  "TYPOGRAPHY_AND_CONTRAST",
  "COMPOSITION_AND_SAFE_ZONES",
  "BRAND_COHERENCE",
  "STORY_AND_CONTINUITY",
  "TECHNICAL_OUTPUT_SPEC"
]);
export type QualityDimension = z.infer<typeof QualityDimensionSchema>;

export const QualityVerdictSchema = z.enum(["PASS", "AUTO_REPAIR", "FAIL"]);
export type QualityVerdict = z.infer<typeof QualityVerdictSchema>;

export const RepairTargetStageSchema = z.enum([
  "PRODUCING_MEDIA",
  "COMPOSING_GRAPHICS",
  "PRODUCING_VIDEO"
]);
export type RepairTargetStage = z.infer<typeof RepairTargetStageSchema>;

export const QualityDimensionResultSchema = z.object({
  dimension: QualityDimensionSchema,
  score: z.number().min(0).max(1),
  calibratedThreshold: z.number().min(0).max(1),
  passed: z.boolean(),
  metricsDetail: z.record(z.string(), z.number()).optional(),
  findings: z.array(z.string().min(1).max(400))
});
export type QualityDimensionResult = z.infer<
  typeof QualityDimensionResultSchema
>;

export const RepairDirectiveSchema = z.object({
  targetStage: RepairTargetStageSchema,
  targetId: z.string().min(1).optional(),
  reasonCode: z.string().min(1).max(120),
  parameterAdjustments: z.record(z.string(), z.unknown())
});
export type RepairDirective = z.infer<typeof RepairDirectiveSchema>;

export const QualityReportSchema = z
  .object({
    reportId: z.string().min(1),
    jobId: z.string().min(1),
    attemptNumber: z.union([z.literal(1), z.literal(2), z.literal(3)]),
    overallScore: z.number().min(0).max(1),
    verdict: QualityVerdictSchema,
    dimensions: z.array(QualityDimensionResultSchema).min(1),
    repairDirectives: z.array(RepairDirectiveSchema),
    createdAt: IsoDateTimeSchema
  })
  .superRefine((report, ctx) => {
    if (report.verdict === "AUTO_REPAIR") {
      if (report.attemptNumber >= 3) {
        ctx.addIssue({
          code: "custom",
          path: ["verdict"],
          message:
            "AUTO_REPAIR is not permitted on attemptNumber 3 (maxRepairAttempts = 2)"
        });
      }
      if (report.repairDirectives.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["repairDirectives"],
          message:
            "AUTO_REPAIR verdict requires at least one targeted RepairDirective"
        });
      }
    }
  });
export type QualityReport = z.infer<typeof QualityReportSchema>;

export const JobRequestInputSchema = z.object({
  targetAspectRatios: z.array(AspectRatioSchema).min(1).max(5),
  qualityTier: QualityTierSchema,
  productOrBrandName: z.string().max(80).optional(),
  offerOrHeadlineHint: z.string().max(160).optional(),
  storyPremiseHint: z.string().max(240).optional(),
  paletteOverridesHex: z.array(HexColorSchema).max(3).optional()
});
export type JobRequestInput = z.infer<typeof JobRequestInputSchema>;

export const JobProgressSchema = z.object({
  percent: z.number().min(0).max(100),
  studioStageLabel: z.string().min(1).max(160),
  attemptNumber: z.union([z.literal(1), z.literal(2), z.literal(3)])
});
export type JobProgress = z.infer<typeof JobProgressSchema>;

export const JobWorkerLeaseSchema = z.object({
  workerInstanceId: z.string().min(1),
  leaseExpiresAt: IsoDateTimeSchema,
  cloudTaskExecutionCount: z.number().int().nonnegative()
});
export type JobWorkerLease = z.infer<typeof JobWorkerLeaseSchema>;

export const JobExecutionTelemetrySchema = z
  .object({
    runtimeMode: ProviderRuntimeModeSchema,
    isSyntheticTestFixture: z.boolean(),
    providerCallCount: z.number().int().nonnegative(),
    workerWallTimeMs: z.number().int().nonnegative().optional(),
    measuredProviderCostUsd: z.number().nonnegative()
  })
  .superRefine((telemetry, ctx) => {
    if (telemetry.runtimeMode === "live" && telemetry.isSyntheticTestFixture) {
      ctx.addIssue({
        code: "custom",
        path: ["isSyntheticTestFixture"],
        message:
          "Live runtime mode forbids synthetic test fixtures (zero fake production outputs)"
      });
    }
    if (
      telemetry.runtimeMode === "offline_deterministic" &&
      !telemetry.isSyntheticTestFixture
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["isSyntheticTestFixture"],
        message:
          "Offline deterministic runtime mode must stamp isSyntheticTestFixture: true"
      });
    }
  });
export type JobExecutionTelemetry = z.infer<typeof JobExecutionTelemetrySchema>;

export const JobErrorSummarySchema = z.object({
  code: z.string().min(1).max(80),
  userSafeMessage: z.string().min(1).max(320)
});
export type JobErrorSummary = z.infer<typeof JobErrorSummarySchema>;

export const GenerationJobSchema = z.object({
  jobId: z.string().min(1),
  idempotencyKey: z.string().min(1).max(128),
  ownerUserId: z.string().min(1),
  projectId: z.string().min(1),
  sourceAssetId: z.string().min(1),
  referenceIds: z.array(z.string().min(1)),
  directionId: CreativeDirectionIdSchema,
  directionVersion: z.string().min(1),
  requestInput: JobRequestInputSchema,
  status: JobStatusSchema,
  progress: JobProgressSchema,
  workerLease: JobWorkerLeaseSchema.optional(),
  executionTelemetry: JobExecutionTelemetrySchema,
  deliverableAssetIds: z.array(z.string().min(1)),
  finalQualityScore: z.number().min(0).max(1).optional(),
  errorSummary: JobErrorSummarySchema.optional(),
  createdAt: IsoDateTimeSchema,
  startedAt: IsoDateTimeSchema.optional(),
  completedAt: IsoDateTimeSchema.optional(),
  updatedAt: IsoDateTimeSchema
});
export type GenerationJob = z.infer<typeof GenerationJobSchema>;

export const GeneratedAssetSchema = z.object({
  generatedAssetId: z.string().min(1),
  projectId: z.string().min(1),
  jobId: z.string().min(1),
  ownerUserId: z.string().min(1),
  directionId: CreativeDirectionIdSchema,
  variantKey: z.string().min(1).max(120),
  assetRole: GeneratedAssetRoleSchema,
  storagePath: z.string().min(1),
  previewThumbnailPath: z.string().min(1).optional(),
  mimeType: GeneratedAssetMimeTypeSchema,
  byteSize: z.number().int().positive(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  durationSeconds: z.number().positive().optional(),
  aspectRatio: AspectRatioSchema,
  synthIdWatermarked: z.boolean(),
  isSyntheticTestFixture: z.boolean(),
  qualityScore: z.number().min(0).max(1),
  createdAt: IsoDateTimeSchema
});
export type GeneratedAsset = z.infer<typeof GeneratedAssetSchema>;

export const UsageProviderNameSchema = z.enum([
  "google-gemini",
  "google-nano-banana",
  "google-omni-video",
  "google-gemini-tts",
  "anthropic",
  "external-video",
  "offline-deterministic-fixture"
]);
export type UsageProviderName = z.infer<typeof UsageProviderNameSchema>;

export const UsageEventSchema = z
  .object({
    eventId: z.string().min(1),
    jobId: z.string().min(1),
    ownerUserId: z.string().min(1),
    directionId: CreativeDirectionIdSchema,
    stageName: z.string().min(1).max(120),
    runtimeMode: ProviderRuntimeModeSchema,
    providerName: UsageProviderNameSchema,
    modelId: z.string().min(1).max(120),
    apiSurface: GoogleApiSurfaceSchema,
    authMode: ProviderAuthModeSchema,
    isSyntheticTestFixture: z.boolean(),
    inputTokens: z.number().int().nonnegative().optional(),
    outputTokens: z.number().int().nonnegative().optional(),
    cachedInputTokens: z.number().int().nonnegative().optional(),
    imagesGeneratedCount: z.number().int().nonnegative().optional(),
    outputResolutionTier: OutputResolutionTierSchema.optional(),
    videoSecondsGenerated: z.number().nonnegative().optional(),
    audioCharactersSynthesized: z.number().int().nonnegative().optional(),
    latencyMs: z.number().int().nonnegative(),
    measuredOrEstimatedCostUsd: z.number().nonnegative(),
    providerRequestId: z.string().min(1).optional(),
    createdAt: IsoDateTimeSchema
  })
  .superRefine((evt, ctx) => {
    if (evt.runtimeMode === "live") {
      if (
        evt.isSyntheticTestFixture ||
        evt.providerName === "offline-deterministic-fixture" ||
        evt.apiSurface === "OFFLINE_FIXTURE" ||
        evt.authMode === "OFFLINE_NONE"
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["runtimeMode"],
          message:
            "Live UsageEvent cannot record offline fixture provenance or OFFLINE_NONE authentication"
        });
      }
    } else {
      if (
        !evt.isSyntheticTestFixture ||
        evt.apiSurface !== "OFFLINE_FIXTURE" ||
        evt.authMode !== "OFFLINE_NONE"
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["runtimeMode"],
          message:
            "Offline deterministic UsageEvent must record isSyntheticTestFixture: true, apiSurface: OFFLINE_FIXTURE, and authMode: OFFLINE_NONE"
        });
      }
    }
  });
export type UsageEvent = z.infer<typeof UsageEventSchema>;
