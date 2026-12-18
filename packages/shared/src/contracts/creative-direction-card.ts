import { z } from "zod";
import {
  AspectRatioSchema,
  ComplexityTierSchema,
  CreativeDirectionIdSchema,
  DeliverableModalitySchema,
  IsoDateTimeSchema
} from "../domain/enums.js";

export const CardImageMediaSchema = z.object({
  url: z.url(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  blurhash: z.string().min(6),
  alt: z.string().min(1).max(140)
});
export type CardImageMedia = z.infer<typeof CardImageMediaSchema>;

export const CardPreviewVideoSchema = z.object({
  mp4Url: z.url(),
  webmUrl: z.url().optional(),
  posterUrl: z.url(),
  durationSeconds: z.number().positive()
});
export type CardPreviewVideo = z.infer<typeof CardPreviewVideoSchema>;

export const CardVisualExampleSchema = z.object({
  exampleId: z.string().min(1),
  title: z.string().min(1).max(60),
  productCategory: z.string().min(1).max(40),
  aspectRatio: AspectRatioSchema,
  beforeImage: CardImageMediaSchema,
  afterImage: CardImageMediaSchema,
  previewVideo: CardPreviewVideoSchema.nullable(),
  transformationSummary: z.string().min(1).max(120)
});
export type CardVisualExample = z.infer<typeof CardVisualExampleSchema>;

export const CreativeDirectionStatusSchema = z.enum([
  "ACTIVE",
  "BETA",
  "MAINTENANCE"
]);
export type CreativeDirectionStatus = z.infer<
  typeof CreativeDirectionStatusSchema
>;

export const OptionalInputsConfigSchema = z.object({
  supportsBrandPalette: z.boolean(),
  supportsLogoUpload: z.boolean(),
  supportsOfferCopy: z.boolean(),
  offerCopyRecommended: z.boolean(),
  supportsStoryPremiseHint: z.boolean()
});
export type OptionalInputsConfig = z.infer<typeof OptionalInputsConfigSchema>;

export const DirectionResourceProfileSchema = z.object({
  complexityTier: ComplexityTierSchema,
  includesVideo: z.boolean(),
  supportsOptionalVoiceover: z.boolean()
});
export type DirectionResourceProfile = z.infer<
  typeof DirectionResourceProfileSchema
>;

export const EstimatedDurationSecondsSchema = z
  .object({
    p50: z.number().int().positive(),
    p90: z.number().int().positive()
  })
  .refine((est) => est.p50 <= est.p90, {
    message: "estimatedDurationSeconds requires p50 <= p90"
  });
export type EstimatedDurationSeconds = z.infer<
  typeof EstimatedDurationSecondsSchema
>;

export const CreativeDirectionCardDTOSchema = z
  .object({
    id: CreativeDirectionIdSchema,
    slug: z.string().regex(/^[a-z0-9-]+$/, "Slug must be lowercase kebab-case"),
    version: z.string().min(1),
    status: CreativeDirectionStatusSchema,
    displayOrder: z.number().int().nonnegative(),
    category: z.string().min(1).max(48).optional(),
    title: z.string().min(1).max(48),
    tagline: z.string().min(1).max(80),
    shortDescription: z.string().min(1).max(180),
    badgeLabels: z.array(z.string().min(1).max(24)).max(4),
    heroCoverImage: CardImageMediaSchema,
    heroHoverVideoUrl: z.url().nullable(),
    visualExamples: z.array(CardVisualExampleSchema).min(1).max(6),
    deliverableModalities: z.array(DeliverableModalitySchema).min(1),
    supportedAspectRatios: z.array(AspectRatioSchema).min(1),
    defaultAspectRatio: AspectRatioSchema,
    optionalInputsConfig: OptionalInputsConfigSchema,
    resourceProfile: DirectionResourceProfileSchema,
    estimatedDurationSeconds: EstimatedDurationSecondsSchema
  })
  .refine(
    (card) => card.supportedAspectRatios.includes(card.defaultAspectRatio),
    {
      path: ["defaultAspectRatio"],
      message: "defaultAspectRatio must be included in supportedAspectRatios"
    }
  );
export type CreativeDirectionCardDTO = z.infer<
  typeof CreativeDirectionCardDTOSchema
>;

export const CreativeDirectionCatalogResponseSchema = z.object({
  catalogVersion: z.string().min(1),
  generatedAt: IsoDateTimeSchema,
  directions: z.array(CreativeDirectionCardDTOSchema)
});
export type CreativeDirectionCatalogResponse = z.infer<
  typeof CreativeDirectionCatalogResponseSchema
>;
