import { z } from "zod";
import { CreativeDirectionIdSchema, HexColorSchema } from "../domain/enums.js";

export const DepthOfFieldSchema = z.enum([
  "MACRO_SHALLOW",
  "MEDIUM_COMMERCIAL",
  "DEEP_ARCHITECTURAL"
]);
export type DepthOfField = z.infer<typeof DepthOfFieldSchema>;

export const ShadowSharpnessSchema = z.enum([
  "SOFT_DIFFUSED",
  "MEDIUM_DIRECTIONAL",
  "CRISP_DRAMATIC"
]);
export type ShadowSharpness = z.infer<typeof ShadowSharpnessSchema>;

export const TypographicMoodSchema = z.enum([
  "SWISS_CORPORATE",
  "HIGH_IMPACT_COMMERCIAL",
  "LUXURY_EDITORIAL",
  "EXPERIMENTAL_POSTER"
]);
export type TypographicMood = z.infer<typeof TypographicMoodSchema>;

export const LetterSpacingPresetSchema = z.enum([
  "TIGHT",
  "NORMAL",
  "WIDE_TRACKED"
]);
export type LetterSpacingPreset = z.infer<typeof LetterSpacingPresetSchema>;

export const ArtDirectionBriefSchema = z.object({
  briefId: z.string().min(1),
  jobId: z.string().min(1),
  directionId: CreativeDirectionIdSchema,
  creativeConceptTitle: z.string().min(1).max(120),
  visualThesis: z.string().min(1).max(600),
  environmentDesign: z.object({
    settingDescription: z.string().min(1).max(500),
    depthOfField: DepthOfFieldSchema,
    atmosphericElements: z.array(z.string().min(1).max(120))
  }),
  lightingRig: z.object({
    keyLightSpec: z.string().min(1).max(240),
    fillRatio: z.string().min(1).max(80),
    rimLightSpec: z.string().min(1).max(240),
    shadowSharpness: ShadowSharpnessSchema,
    colorGradeLutMood: z.string().min(1).max(160)
  }),
  colorSystem: z.object({
    backgroundPrimaryHex: HexColorSchema,
    backgroundSecondaryHex: HexColorSchema,
    headlineTextHex: HexColorSchema,
    bodyTextHex: HexColorSchema,
    ctaFillHex: HexColorSchema,
    ctaTextHex: HexColorSchema,
    accentGraphicHex: HexColorSchema
  }),
  typographySystem: z.object({
    displayFontFamily: z.string().min(1).max(80),
    bodyFontFamily: z.string().min(1).max(80),
    typographicMood: TypographicMoodSchema,
    letterSpacingPreset: LetterSpacingPresetSchema
  }),
  negativeConstraints: z.array(z.string().min(1).max(240)).min(1)
});
export type ArtDirectionBrief = z.infer<typeof ArtDirectionBriefSchema>;
