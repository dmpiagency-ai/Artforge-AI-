import { z } from "zod";
import { PixelDimensionsSchema } from "./geometry.js";

export const CommercialAngleSchema = z.enum([
  "PROBLEM_SOLUTION",
  "DIRECT_BENEFIT_HOOK",
  "AUTHORITY_SOCIAL_PROOF",
  "OFFER_URGENCY",
  "BRAND_MANIFESTO"
]);
export type CommercialAngle = z.infer<typeof CommercialAngleSchema>;

export const ExternalAdCopySchema = z.object({
  primaryText: z.string().min(1).max(600),
  linkHeadline: z.string().min(1).max(120),
  linkDescription: z.string().min(1).max(200)
});
export type ExternalAdCopy = z.infer<typeof ExternalAdCopySchema>;

export const CampaignAngleVariantSchema = z.object({
  variantId: z.string().min(1),
  commercialAngle: CommercialAngleSchema,
  eyebrow: z.string().min(1).max(60).optional(),
  headline: z.string().min(1).max(140),
  subheadline: z.string().min(1).max(220).optional(),
  benefitCallouts: z.array(z.string().min(1).max(120)).max(6),
  ctaLabel: z.string().min(1).max(48),
  externalAdCopy: ExternalAdCopySchema.optional()
});
export type CampaignAngleVariant = z.infer<typeof CampaignAngleVariantSchema>;

export const CampaignPlanSchema = z.object({
  campaignPlanId: z.string().min(1),
  jobId: z.string().min(1),
  inferredValueProposition: z.string().min(1).max(400),
  targetAudienceSegment: z.string().min(1).max(240),
  variants: z.array(CampaignAngleVariantSchema).min(1).max(6)
});
export type CampaignPlan = z.infer<typeof CampaignPlanSchema>;

export const CharacterContinuityAnchorSchema = z.object({
  characterId: z.string().min(1),
  name: z.string().min(1).max(80),
  visualDescription: z.string().min(1).max(600),
  referenceFrameStoragePath: z.string().min(1).optional()
});
export type CharacterContinuityAnchor = z.infer<
  typeof CharacterContinuityAnchorSchema
>;

export const ShotSizeSchema = z.enum([
  "EXTREME_CLOSE_UP",
  "MACRO_INSERT",
  "CLOSE_UP",
  "MEDIUM_SHOT",
  "WIDE_ESTABLISHING"
]);
export type ShotSize = z.infer<typeof ShotSizeSchema>;

export const CameraMovementSchema = z.enum([
  "STATIC_LOCKED",
  "SLOW_DOLLY_IN",
  "ORBIT_ARC",
  "RACK_FOCUS",
  "HANDHELD_INTIMATE",
  "PEDESTAL_RISE"
]);
export type CameraMovement = z.infer<typeof CameraMovementSchema>;

export const NarrativeBeatSchema = z.enum([
  "HOOK_TENSION",
  "ESCALATION",
  "PRODUCT_CATALYST",
  "HERO_REVEAL",
  "EMOTIONAL_RESOLUTION"
]);
export type NarrativeBeat = z.infer<typeof NarrativeBeatSchema>;

export const ProductPresenceSchema = z.enum([
  "NONE",
  "SUBTLE_PROP",
  "HERO_FOCUS"
]);
export type ProductPresence = z.infer<typeof ProductPresenceSchema>;

export const DialogueOrVoiceoverSchema = z.object({
  speaker: z.string().min(1).max(80),
  line: z.string().min(1).max(320)
});
export type DialogueOrVoiceover = z.infer<typeof DialogueOrVoiceoverSchema>;

export const StoryShotSpecSchema = z.object({
  shotNumber: z.number().int().positive(),
  durationSeconds: z.number().min(2.5).max(6.0),
  shotSize: ShotSizeSchema,
  cameraMovement: CameraMovementSchema,
  narrativeBeat: NarrativeBeatSchema,
  scenePromptSpec: z.string().min(1).max(1000),
  productPresence: ProductPresenceSchema,
  characterIdsPresent: z.array(z.string().min(1)),
  dialogueOrVoiceover: DialogueOrVoiceoverSchema.optional(),
  keyframeAssetPath: z.string().min(1).optional(),
  videoClipAssetPath: z.string().min(1).optional()
});
export type StoryShotSpec = z.infer<typeof StoryShotSpecSchema>;

export const StoryPackageSchema = z.object({
  storyId: z.string().min(1),
  jobId: z.string().min(1),
  title: z.string().min(1).max(140),
  logline: z.string().min(1).max(400),
  emotionalArcSummary: z.string().min(1).max(600),
  characters: z.array(CharacterContinuityAnchorSchema),
  shots: z.array(StoryShotSpecSchema).min(1).max(6)
});
export type StoryPackage = z.infer<typeof StoryPackageSchema>;

export const ShotTransitionTypeSchema = z.enum([
  "HARD_CUT",
  "CROSS_DISSOLVE",
  "DIP_TO_BLACK",
  "WHIP_PAN"
]);
export type ShotTransitionType = z.infer<typeof ShotTransitionTypeSchema>;

export const ShotTransitionSchema = z
  .object({
    fromShot: z.number().int().positive(),
    toShot: z.number().int().positive(),
    type: ShotTransitionTypeSchema,
    durationSeconds: z.number().min(0).max(2.5)
  })
  .refine((tr) => tr.fromShot < tr.toShot, {
    message: "ShotTransition requires fromShot < toShot"
  });
export type ShotTransition = z.infer<typeof ShotTransitionSchema>;

export const GraphicEntranceAnimationSchema = z.enum([
  "FADE_UP_EASE_OUT",
  "MASK_REVEAL",
  "CRISP_CUT"
]);
export type GraphicEntranceAnimation = z.infer<
  typeof GraphicEntranceAnimationSchema
>;

export const GraphicOverlaySpecSchema = z
  .object({
    svgOverlayAssetPath: z.string().min(1),
    startTimeSeconds: z.number().min(0),
    endTimeSeconds: z.number().gt(0),
    entranceAnimation: GraphicEntranceAnimationSchema
  })
  .refine((ov) => ov.startTimeSeconds < ov.endTimeSeconds, {
    message: "GraphicOverlaySpec requires startTimeSeconds < endTimeSeconds"
  });
export type GraphicOverlaySpec = z.infer<typeof GraphicOverlaySpecSchema>;

export const SfxCueSchema = z.object({
  sfxTrackId: z.string().min(1),
  startTimeSeconds: z.number().min(0),
  gainDb: z.number().min(-48).max(12)
});
export type SfxCue = z.infer<typeof SfxCueSchema>;

export const VoiceoverModeSchema = z.enum(["NONE", "OPTIONAL_TTS"]);
export type VoiceoverMode = z.infer<typeof VoiceoverModeSchema>;

export const MotionAudioSpecSchema = z.object({
  licensedMusicTrackId: z.string().min(1).optional(),
  sfxCues: z.array(SfxCueSchema).optional(),
  voiceoverMode: VoiceoverModeSchema,
  targetIntegratedLufs: z.literal(-14)
});
export type MotionAudioSpec = z.infer<typeof MotionAudioSpecSchema>;

export const MotionTimelineSpecSchema = z.object({
  timelineId: z.string().min(1),
  jobId: z.string().min(1),
  totalDurationSeconds: z.number().gt(0).max(45),
  fps: z.union([z.literal(24), z.literal(30)]),
  resolution: PixelDimensionsSchema,
  shotTransitions: z.array(ShotTransitionSchema),
  graphicOverlays: z.array(GraphicOverlaySpecSchema),
  audioSpec: MotionAudioSpecSchema
});
export type MotionTimelineSpec = z.infer<typeof MotionTimelineSpecSchema>;
