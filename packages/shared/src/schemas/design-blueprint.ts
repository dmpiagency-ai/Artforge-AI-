import { z } from "zod";
import { AspectRatioSchema, HexColorSchema } from "../domain/enums.js";
import { NormalizedRectSchema } from "./geometry.js";

export const BlueprintTextRoleSchema = z.enum([
  "EYEBROW",
  "HEADLINE",
  "SUBHEADLINE",
  "BENEFIT_BULLET",
  "CTA_BUTTON",
  "CAPTION",
  "LEGAL"
]);
export type BlueprintTextRole = z.infer<typeof BlueprintTextRoleSchema>;

export const FontWeightSchema = z.union([
  z.literal(400),
  z.literal(500),
  z.literal(600),
  z.literal(700),
  z.literal(800)
]);
export type FontWeight = z.infer<typeof FontWeightSchema>;

export const TextAlignmentSchema = z.enum(["LEFT", "CENTER", "RIGHT"]);
export type TextAlignment = z.infer<typeof TextAlignmentSchema>;

export const GridArchetypeSchema = z.enum([
  "HERO_CENTER_PEDESTAL",
  "SPLIT_ASYMMETRIC_LEFT",
  "SPLIT_ASYMMETRIC_RIGHT",
  "EDITORIAL_POSTER_OVERLAP",
  "PERFORMANCE_CALLOUT_MATRIX"
]);
export type GridArchetype = z.infer<typeof GridArchetypeSchema>;

export const VectorAccentTypeSchema = z.enum([
  "DIVIDER_RULE",
  "BADGE_PILL",
  "EDITORIAL_FRAME",
  "CALLOUT_POINTER"
]);
export type VectorAccentType = z.infer<typeof VectorAccentTypeSchema>;

export const BlueprintContainerStyleSchema = z.object({
  fillHex: HexColorSchema,
  borderRadiusPx: z.number().min(0).max(500),
  paddingPx: z.number().min(0).max(500),
  strokeHex: HexColorSchema.optional()
});
export type BlueprintContainerStyle = z.infer<typeof BlueprintContainerStyleSchema>;

export const BlueprintTextElementSchema = z
  .object({
    elementId: z.string().min(1),
    role: BlueprintTextRoleSchema,
    content: z.string().min(1).max(400),
    zone: NormalizedRectSchema,
    fontFamily: z.string().min(1).max(80),
    fontWeight: FontWeightSchema,
    maxFontSizePx: z.number().positive().max(1000),
    minFontSizePx: z.number().positive().max(1000),
    lineHeightMultiplier: z.number().min(0.8).max(2.5),
    alignment: TextAlignmentSchema,
    colorHex: HexColorSchema,
    containerStyle: BlueprintContainerStyleSchema.optional()
  })
  .refine((el) => el.minFontSizePx <= el.maxFontSizePx, {
    message: "BlueprintTextElement requires minFontSizePx <= maxFontSizePx"
  });
export type BlueprintTextElement = z.infer<typeof BlueprintTextElementSchema>;

export const ProductPlacementSchema = z.object({
  targetBounds: NormalizedRectSchema,
  rotationDegrees: z.number().min(-180).max(180),
  scaleFactor: z.number().gt(0).max(4),
  preserveOriginalPixels: z.boolean(),
  contactShadowSpec: z.object({
    opacity: z.number().min(0).max(1),
    blurRadiusPx: z.number().min(0).max(500),
    offsetYPx: z.number().min(-200).max(500)
  })
});
export type ProductPlacement = z.infer<typeof ProductPlacementSchema>;

export const LogoPlacementSchema = z.object({
  zone: NormalizedRectSchema,
  monochromeOverrideHex: HexColorSchema.optional()
});
export type LogoPlacement = z.infer<typeof LogoPlacementSchema>;

export const VectorAccentSchema = z.object({
  type: VectorAccentTypeSchema,
  zone: NormalizedRectSchema,
  strokeOrFillHex: HexColorSchema
});
export type VectorAccent = z.infer<typeof VectorAccentSchema>;

export const DesignBlueprintSchema = z.object({
  blueprintId: z.string().min(1),
  jobId: z.string().min(1),
  variationKey: z.string().min(1).max(80),
  aspectRatio: AspectRatioSchema,
  canvasWidthPx: z.number().int().min(512).max(8192),
  canvasHeightPx: z.number().int().min(512).max(8192),
  gridArchetype: GridArchetypeSchema,
  productPlacement: ProductPlacementSchema,
  negativeSpaceSafeZones: z.array(NormalizedRectSchema),
  textElements: z.array(BlueprintTextElementSchema),
  logoPlacement: LogoPlacementSchema.optional(),
  vectorAccents: z.array(VectorAccentSchema)
});
export type DesignBlueprint = z.infer<typeof DesignBlueprintSchema>;
