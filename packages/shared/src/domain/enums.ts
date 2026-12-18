import { z } from "zod";

export const CreativeDirectionIdSchema = z.enum([
  "CINEMATIC_PRODUCT_FILM",
  "CORPORATE_CREATIVE_ADS",
  "PERFORMANCE_MARKETING",
  "MICRO_DRAMA_PRODUCT_STORY",
  "ARTISTIC_GRAPHIC_DESIGN"
]);
export type CreativeDirectionId = z.infer<typeof CreativeDirectionIdSchema>;

export const AspectRatioSchema = z.enum(["1:1", "4:5", "9:16", "16:9", "2:3"]);
export type AspectRatio = z.infer<typeof AspectRatioSchema>;

export const DeliverableModalitySchema = z.enum([
  "STATIC_GRAPHIC",
  "VECTOR_SVG",
  "ANIMATED_AD",
  "CINEMATIC_VIDEO",
  "STORYBOARD_PACK",
  "VARIATION_SET"
]);
export type DeliverableModality = z.infer<typeof DeliverableModalitySchema>;

export const ComplexityTierSchema = z.enum([
  "STANDARD_GRAPHIC",
  "MULTI_VARIANT_CAMPAIGN",
  "ANIMATED_CAMPAIGN",
  "CINEMATIC_VIDEO",
  "NARRATIVE_STORY_VIDEO"
]);
export type ComplexityTier = z.infer<typeof ComplexityTierSchema>;

export const InputAssetCategorySchema = z.enum([
  "RAW_PRODUCT_PHOTO",
  "GENERIC_AI_IMAGE",
  "WEAK_ADVERTISEMENT"
]);
export type InputAssetCategory = z.infer<typeof InputAssetCategorySchema>;

export const SourceAssetMimeTypeSchema = z.enum([
  "image/png",
  "image/jpeg",
  "image/webp"
]);
export type SourceAssetMimeType = z.infer<typeof SourceAssetMimeTypeSchema>;

export const SourceAssetStatusSchema = z.enum([
  "QUARANTINED",
  "VERIFIED",
  "REJECTED"
]);
export type SourceAssetStatus = z.infer<typeof SourceAssetStatusSchema>;

export const ReferenceAssetRoleSchema = z.enum([
  "BRAND_LOGO",
  "STYLE_INSPIRATION",
  "PACKAGING_SECONDARY_ANGLE"
]);
export type ReferenceAssetRole = z.infer<typeof ReferenceAssetRoleSchema>;

export const ReferenceAssetMimeTypeSchema = z.enum([
  "image/png",
  "image/svg+xml",
  "image/webp"
]);
export type ReferenceAssetMimeType = z.infer<typeof ReferenceAssetMimeTypeSchema>;

export const GeneratedAssetRoleSchema = z.enum([
  "MASTER_IMAGE",
  "VECTOR_SVG_OVERLAY",
  "CLEAN_SCENE_PLATE",
  "MASTER_VIDEO",
  "STORYBOARD_FRAME",
  "COPY_AND_SCRIPT_JSON"
]);
export type GeneratedAssetRole = z.infer<typeof GeneratedAssetRoleSchema>;

export const GeneratedAssetMimeTypeSchema = z.enum([
  "image/png",
  "image/webp",
  "image/svg+xml",
  "video/mp4",
  "application/json"
]);
export type GeneratedAssetMimeType = z.infer<typeof GeneratedAssetMimeTypeSchema>;

export const ProviderRuntimeModeSchema = z.enum([
  "offline_deterministic",
  "live"
]);
export type ProviderRuntimeMode = z.infer<typeof ProviderRuntimeModeSchema>;

export const GoogleApiSurfaceSchema = z.enum([
  "GENERATE_CONTENT",
  "INTERACTIONS",
  "OFFLINE_FIXTURE"
]);
export type GoogleApiSurface = z.infer<typeof GoogleApiSurfaceSchema>;

export const ProviderAuthModeSchema = z.enum([
  "GCP_ADC_SERVICE_IDENTITY",
  "SCOPED_API_KEY",
  "OFFLINE_NONE"
]);
export type ProviderAuthMode = z.infer<typeof ProviderAuthModeSchema>;

export const QualityTierSchema = z.enum(["STANDARD", "PREMIUM"]);
export type QualityTier = z.infer<typeof QualityTierSchema>;

export const ExecutionQualityTierSchema = z.enum(["DRAFT", "STANDARD", "PREMIUM"]);
export type ExecutionQualityTier = z.infer<typeof ExecutionQualityTierSchema>;

export const OutputResolutionTierSchema = z.enum(["1K", "2K", "4K", "8K"]);
export type OutputResolutionTier = z.infer<typeof OutputResolutionTierSchema>;

export const HexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Expected 6-digit hexadecimal color (#RRGGBB)");

export const Sha256HashSchema = z
  .string()
  .regex(/^[0-9a-fA-F]{64}$/, "Expected 64-character hexadecimal SHA-256 hash");

export const IsoDateTimeSchema = z.iso.datetime();
