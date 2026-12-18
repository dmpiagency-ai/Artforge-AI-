import { z } from "zod";
import {
  HexColorSchema,
  InputAssetCategorySchema,
  IsoDateTimeSchema,
  Sha256HashSchema,
  SourceAssetMimeTypeSchema,
  SourceAssetStatusSchema
} from "../domain/enums.js";
import { NormalizedBoundingBoxSchema } from "./geometry.js";

export const SourceAssetSchema = z.object({
  assetId: z.string().min(1),
  projectId: z.string().min(1),
  ownerUserId: z.string().min(1),
  storagePath: z.string().min(1),
  sha256Hash: Sha256HashSchema,
  mimeType: SourceAssetMimeTypeSchema,
  width: z.number().int().min(512).max(8192),
  height: z.number().int().min(512).max(8192),
  hasAlphaChannel: z.boolean(),
  detectedCategory: InputAssetCategorySchema.optional(),
  isolatedSubjectAssetPath: z.string().min(1).optional(),
  subjectMaskAssetPath: z.string().min(1).optional(),
  status: SourceAssetStatusSchema,
  createdAt: IsoDateTimeSchema
});
export type SourceAsset = z.infer<typeof SourceAssetSchema>;

export const MaterialPropertySchema = z.enum([
  "GLOSSY_GLASS",
  "MATTE_PLASTIC",
  "BRUSHED_METAL",
  "FABRIC",
  "LIQUID",
  "ORGANIC",
  "PAPER_PACKAGING"
]);
export type MaterialProperty = z.infer<typeof MaterialPropertySchema>;

export const TransparencyLevelSchema = z.enum([
  "OPAQUE",
  "TRANSLUCENT",
  "TRANSPARENT"
]);
export type TransparencyLevel = z.infer<typeof TransparencyLevelSchema>;

export const KeyLightDirectionSchema = z.enum([
  "TOP_LEFT",
  "TOP_RIGHT",
  "FRONT",
  "BACK_RIM",
  "DIFFUSE_AMBIENT",
  "HARSH_FLASH"
]);
export type KeyLightDirection = z.infer<typeof KeyLightDirectionSchema>;

export const DiagnosedDefectCodeSchema = z.enum([
  "CLUTTERED_BACKGROUND",
  "FLAT_AMATEUR_LIGHTING",
  "AI_ARTIFACT_DISTORTION",
  "POOR_TYPOGRAPHIC_HIERARCHY",
  "LOW_CONTRAST_COPY",
  "OFF_CENTER_AWKWARD_FRAMING",
  "LOW_RESOLUTION"
]);
export type DiagnosedDefectCode = z.infer<typeof DiagnosedDefectCodeSchema>;

export const DefectSeveritySchema = z.enum(["LOW", "MEDIUM", "HIGH"]);
export type DefectSeverity = z.infer<typeof DefectSeveritySchema>;

export const CriticalIdentityZoneSchema = z.object({
  label: z.string().min(1).max(120),
  box: NormalizedBoundingBoxSchema,
  transcribedText: z.string().max(500).optional()
});
export type CriticalIdentityZone = z.infer<typeof CriticalIdentityZoneSchema>;

export const DiagnosedDefectSchema = z.object({
  code: DiagnosedDefectCodeSchema,
  severity: DefectSeveritySchema,
  remediationHint: z.string().min(1).max(300)
});
export type DiagnosedDefect = z.infer<typeof DiagnosedDefectSchema>;

export const ExtractedPaletteSchema = z.object({
  dominantHex: HexColorSchema,
  secondaryHex: HexColorSchema,
  accentHex: HexColorSchema
});
export type ExtractedPalette = z.infer<typeof ExtractedPaletteSchema>;

export const ExistingAdClaimsSchema = z.object({
  headline: z.string().max(240).optional(),
  subheadline: z.string().max(320).optional(),
  callToAction: z.string().max(80).optional(),
  priceOrDiscount: z.string().max(80).optional()
});
export type ExistingAdClaims = z.infer<typeof ExistingAdClaimsSchema>;

export const VisualAnalysisProfileSchema = z.object({
  analysisId: z.string().min(1),
  sourceAssetHash: Sha256HashSchema,
  inputCategory: InputAssetCategorySchema,
  subject: z.object({
    primarySubjectLabel: z.string().min(1).max(160),
    productIndustry: z.string().min(1).max(120),
    boundingBox: NormalizedBoundingBoxSchema,
    criticalIdentityZones: z.array(CriticalIdentityZoneSchema),
    materialProperties: z.array(MaterialPropertySchema).min(1),
    transparencyLevel: TransparencyLevelSchema
  }),
  cameraAndLighting: z.object({
    cameraElevationDegrees: z.number().min(-90).max(90),
    estimatedFocalLengthMm: z.number().min(10).max(400),
    horizonRatioY: z.number().min(0).max(1),
    keyLightDirection: KeyLightDirectionSchema,
    colorTemperatureKelvinEstimate: z.number().int().min(1500).max(15000),
    contactSurfacePresent: z.boolean()
  }),
  diagnosedDefects: z.array(DiagnosedDefectSchema),
  extractedPalette: ExtractedPaletteSchema,
  existingAdClaims: ExistingAdClaimsSchema.optional()
});
export type VisualAnalysisProfile = z.infer<typeof VisualAnalysisProfileSchema>;
