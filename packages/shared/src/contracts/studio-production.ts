import { z } from "zod";
import {
  AspectRatioSchema,
  CreativeDirectionIdSchema,
  HexColorSchema,
  IsoDateTimeSchema,
  ProviderRuntimeModeSchema,
  QualityTierSchema
} from "../domain/enums.js";

export const StudioAssetOpticalHintsSchema = z.object({
  fileName: z.string().min(1).max(160).optional(),
  mimeType: z.string().min(1).max(80).optional(),
  width: z.number().int().positive().max(16384).optional(),
  height: z.number().int().positive().max(16384).optional(),
  meanLuminance: z.number().min(0).max(255).optional(),
  contrastSpread: z.number().min(0).max(255).optional(),
  dominantHex: HexColorSchema.optional(),
  secondaryHex: HexColorSchema.optional(),
  accentHex: HexColorSchema.optional()
});
export type StudioAssetOpticalHints = z.infer<
  typeof StudioAssetOpticalHintsSchema
>;

export const StudioProduceRequestSchema = z.object({
  objectiveId: z.enum([
    "IMPROVE_IMAGE",
    "CREATE_ADVERTISEMENT",
    "TRANSFORM_DESIGN",
    "CREATE_CAMPAIGN",
    "ANIMATE_ART",
    "CREATE_VIDEO"
  ]),
  directionId: CreativeDirectionIdSchema.optional(),
  productOrBrandName: z.string().max(120).default(""),
  userIntentPrompt: z.string().max(400).default(""),
  offerOrHeadlineHint: z.string().max(160).default(""),
  targetAudienceId: z.string().min(1).max(60).default("BROAD_LIFESTYLE"),
  materialKind: z
    .enum([
      "PRODUCT_PHOTO",
      "EXISTING_AI_IMAGE",
      "EXISTING_AD_OR_DESIGN",
      "LOGO_OR_BRAND_MARK"
    ])
    .default("PRODUCT_PHOTO"),
  revisionPreset: z
    .enum(["BALANCED", "MORE_PRODUCT_FOCUS", "HIGH_CONTRAST", "CLEAN_MINIMAL"])
    .default("BALANCED"),
  targetAspectRatios: z.array(AspectRatioSchema).min(1).max(4).default(["1:1"]),
  qualityTier: QualityTierSchema.default("STANDARD"),
  hasReferenceAsset: z.boolean().default(false),
  assetHints: StudioAssetOpticalHintsSchema.optional()
});
export type StudioProduceRequest = z.infer<typeof StudioProduceRequestSchema>;

export const StudioPipelineStageRecordSchema = z.object({
  stageId: z.string().min(1),
  labelPt: z.string().min(1),
  status: z.enum(["COMPLETED", "SKIPPED"]),
  durationMs: z.number().nonnegative(),
  summaryPt: z.string().min(1)
});
export type StudioPipelineStageRecord = z.infer<
  typeof StudioPipelineStageRecordSchema
>;

export const StudioCopySuggestionSchema = z.object({
  id: z.string().min(1),
  angleLabel: z.string().min(1),
  headline: z.string().min(1).max(120),
  offerLine: z.string().min(1).max(160),
  ctaLabel: z.string().min(1).max(40)
});
export type StudioCopySuggestion = z.infer<typeof StudioCopySuggestionSchema>;

export const StudioQualityCheckItemSchema = z.object({
  id: z.string().min(1),
  labelPt: z.string().min(1),
  passed: z.boolean(),
  notePt: z.string().min(1)
});
export type StudioQualityCheckItem = z.infer<
  typeof StudioQualityCheckItemSchema
>;

export const StudioMotionScenePlanSchema = z.object({
  step: z.number().int().positive(),
  title: z.string().min(1).max(80),
  timing: z.string().min(1).max(24),
  durationSeconds: z.number().positive().max(15),
  cameraMove: z.enum(["ZOOM_IN", "PAN_RIGHT", "LIGHT_SWEEP", "HERO_LOCK"]),
  action: z.string().min(1).max(240),
  captionText: z.string().max(120)
});
export type StudioMotionScenePlan = z.infer<typeof StudioMotionScenePlanSchema>;

export const StudioProductionResultSchema = z.object({
  jobId: z.string().min(1),
  objectiveId: StudioProduceRequestSchema.shape.objectiveId,
  directionId: CreativeDirectionIdSchema,
  directionTitlePt: z.string().min(1),
  runtimeMode: ProviderRuntimeModeSchema,
  engineSource: z.enum(["DETERMINISTIC_STUDIO_ENGINE", "GEMINI_LIVE_API"]),
  isSyntheticTestFixture: z.boolean(),
  creativeConceptTitle: z.string().min(1),
  visualThesisPt: z.string().min(1),
  lightingNotePt: z.string().min(1),
  recommendedPalette: z.object({
    backgroundPrimaryHex: HexColorSchema,
    backgroundSecondaryHex: HexColorSchema,
    accentHex: HexColorSchema,
    headlineHex: HexColorSchema
  }),
  recommendedEnhancement: z.object({
    brightness: z.number().min(80).max(130),
    contrast: z.number().min(85).max(135),
    saturation: z.number().min(75).max(135),
    glowIntensity: z.number().min(0).max(100),
    layoutStyle: z.enum(["STUDIO", "EDITORIAL", "GRADIENT", "MINIMAL"])
  }),
  copySuggestions: z.array(StudioCopySuggestionSchema).min(1).max(4),
  motionScenes: z.array(StudioMotionScenePlanSchema).max(6),
  qualityChecks: z.array(StudioQualityCheckItemSchema).min(1).max(6),
  stages: z.array(StudioPipelineStageRecordSchema).min(1).max(8),
  totalLatencyMs: z.number().nonnegative(),
  createdAtIso: IsoDateTimeSchema
});
export type StudioProductionResult = z.infer<
  typeof StudioProductionResultSchema
>;

export const StudioJobSummarySchema = z.object({
  jobId: z.string().min(1),
  objectiveId: StudioProduceRequestSchema.shape.objectiveId,
  directionId: CreativeDirectionIdSchema,
  title: z.string().min(1),
  runtimeMode: ProviderRuntimeModeSchema,
  engineSource: z.enum(["DETERMINISTIC_STUDIO_ENGINE", "GEMINI_LIVE_API"]),
  createdAtIso: IsoDateTimeSchema
});
export type StudioJobSummary = z.infer<typeof StudioJobSummarySchema>;

export const StudioJobListResponseSchema = z.object({
  jobs: z.array(StudioJobSummarySchema)
});
export type StudioJobListResponse = z.infer<typeof StudioJobListResponseSchema>;
