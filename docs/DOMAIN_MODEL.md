# ARTFORGE AI — Domain Model

**Document ID:** `DOC-03-DOMAIN-MODEL`  
**Version:** `1.1.0`  
**Status:** `Architecture Baseline — Reviewed & Corrected`

---

## 1. Bounded Contexts & Ubiquitous Language

ARTFORGE AI's domain logic is partitioned into six clear bounded contexts so creative intelligence, media rendering, and commercial billing never leak into one another:

1. **Identity, Access & Cost Telemetry Context:** `User`, `WorkspaceMembership`, `InternalQuotaPolicy` (test quotas, daily caps, concurrency limits), `UsageEvent` (immutable provider & compute cost tracking—public credit wallets and monetization are deferred until empirical costs are measured).
2. **Studio Project & Asset Context:** `Project`, `SourceAsset` (uploaded product photo, weak ad, or generic AI image), `BrandKit` (palette, logo asset, font preference), `ReferenceAsset`.
3. **Creative Direction Catalog Context:** `CreativeDirectionManifest` (internal engine rules + public `CreativeDirectionCardDTO` projection).
4. **Creative Intelligence & Blueprint Context:** `VisualAnalysisProfile`, `ArtDirectionBrief`, `DesignBlueprint`, `CampaignPlan`, `StoryPackage`, `MotionTimelineSpec`.
5. **Production Execution Context:** `GenerationJob`, `PipelineCheckpoint`, `GeneratedAsset` (deliverables & intermediate plates).
6. **Quality Governance Context:** `QualityReport`, `DimensionScore`, `RepairDirective`.

---

## 2. Domain Entity Relationship Overview

```mermaid
erDiagram
    USER ||--|| INTERNAL_QUOTA_POLICY : governed_by
    USER ||--o{ PROJECT : owns
    USER ||--o{ BRAND_KIT : configures
    PROJECT ||--o{ SOURCE_ASSET : contains
    PROJECT ||--o{ REFERENCE_ASSET : attaches
    PROJECT ||--o{ GENERATION_JOB : runs
    CREATIVE_DIRECTION_MANIFEST ||--o{ GENERATION_JOB : governs
    SOURCE_ASSET ||--o| VISUAL_ANALYSIS_PROFILE : yields_cached
    GENERATION_JOB ||--|| ART_DIRECTION_BRIEF : produces
    GENERATION_JOB ||--|| DESIGN_BLUEPRINT : compiles
    GENERATION_JOB ||--o| CAMPAIGN_PLAN : formulates
    GENERATION_JOB ||--o| STORY_PACKAGE : scripts
    GENERATION_JOB ||--o| MOTION_TIMELINE_SPEC : choreographs
    GENERATION_JOB ||--o{ GENERATED_ASSET : outputs
    GENERATION_JOB ||--o{ QUALITY_REPORT : audited_by
    GENERATION_JOB ||--o{ USAGE_EVENT : meters
```

---

## 3. Core Domain Aggregates & Contracts

All domain objects are validated at boundaries using **Zod** schemas inside `packages/shared`. Below are the canonical TypeScript domain definitions.

### 3.1 Asset & Visual Intelligence Entities

#### `SourceAsset`
Represents the user's uploaded image after passing magic-byte verification, EXIF PII stripping, and SHA-256 content hashing.

```typescript
export type InputAssetCategory =
  | "RAW_PRODUCT_PHOTO"
  | "GENERIC_AI_IMAGE"
  | "WEAK_ADVERTISEMENT";

export interface SourceAsset {
  assetId: string;
  projectId: string;
  ownerUserId: string;
  storagePath: string;            // gs://<bucket>/users/{uid}/projects/{pid}/inputs/{assetId}.png
  sha256Hash: string;             // Enables deduplication & cached VisualAnalysisProfile lookup
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  width: number;
  height: number;
  hasAlphaChannel: boolean;
  detectedCategory?: InputAssetCategory;
  isolatedSubjectAssetPath?: string; // Cached RGBA cutout plate from Nano Banana 3 + Sharp
  subjectMaskAssetPath?: string;     // Binary hard-mask PNG (white = locked product pixels)
  status: "QUARANTINED" | "VERIFIED" | "REJECTED";
  createdAt: string;
}
```

#### `VisualAnalysisProfile`
Produced once per unique `sha256Hash` by `VisualIntelligenceEngine` and reused across jobs to avoid duplicate multimodal vision charges.

```typescript
export interface NormalizedBoundingBox {
  ymin: number; // 0..1000 normalized coordinates
  xmin: number;
  ymax: number;
  xmax: number;
}

export interface VisualAnalysisProfile {
  analysisId: string;
  sourceAssetHash: string;
  inputCategory: InputAssetCategory;

  subject: {
    primarySubjectLabel: string;        // e.g., "Matte black serum dropper bottle"
    productIndustry: string;            // e.g., "Skincare & Cosmetics"
    boundingBox: NormalizedBoundingBox;
    criticalIdentityZones: Array<{      // Logos, printed labels, embossing that MUST NOT warp
      label: string;
      box: NormalizedBoundingBox;
      transcribedText?: string;
    }>;
    materialProperties: Array<"GLOSSY_GLASS" | "MATTE_PLASTIC" | "BRUSHED_METAL" | "FABRIC" | "LIQUID" | "ORGANIC" | "PAPER_PACKAGING">;
    transparencyLevel: "OPAQUE" | "TRANSLUCENT" | "TRANSPARENT";
  };

  cameraAndLighting: {
    cameraElevationDegrees: number;     // e.g., 0 = eye-level, +30 = high angle, -15 = heroic low angle
    estimatedFocalLengthMm: number;     // e.g., 50, 85, 100
    horizonRatioY: number;              // 0.0 (top) to 1.0 (bottom)
    keyLightDirection: "TOP_LEFT" | "TOP_RIGHT" | "FRONT" | "BACK_RIM" | "DIFFUSE_AMBIENT" | "HARSH_FLASH";
    colorTemperatureKelvinEstimate: number;
    contactSurfacePresent: boolean;
  };

  diagnosedDefects: Array<{
    code:
      | "CLUTTERED_BACKGROUND"
      | "FLAT_AMATEUR_LIGHTING"
      | "AI_ARTIFACT_DISTORTION"
      | "POOR_TYPOGRAPHIC_HIERARCHY"
      | "LOW_CONTRAST_COPY"
      | "OFF_CENTER_AWKWARD_FRAMING"
      | "LOW_RESOLUTION";
    severity: "LOW" | "MEDIUM" | "HIGH";
    remediationHint: string;
  }>;

  extractedPalette: {
    dominantHex: string;
    secondaryHex: string;
    accentHex: string;
  };

  existingAdClaims?: {                  // Populated when inputCategory === "WEAK_ADVERTISEMENT"
    headline?: string;
    subheadline?: string;
    callToAction?: string;
    priceOrDiscount?: string;
  };
}
```

---

### 3.2 Art Direction & Spatial Blueprint Entities

#### `ArtDirectionBrief`
Produced by `ArtDirectionEngine`, combining `VisualAnalysisProfile` with the selected `CreativeDirectionManifest`'s domain rules. Never exposed as a raw prompt to users; consumed downstream by Blueprint, Image, Graphic, and Video engines.

```typescript
export interface ArtDirectionBrief {
  briefId: string;
  jobId: string;
  directionId: CreativeDirectionId;

  creativeConceptTitle: string;
  visualThesis: string;

  environmentDesign: {
    settingDescription: string;         // Tactile studio plinth, wet basalt, architectural office, etc.
    depthOfField: "MACRO_SHALLOW" | "MEDIUM_COMMERCIAL" | "DEEP_ARCHITECTURAL";
    atmosphericElements: string[];      // e.g., ["subtle water caustics", "volumetric rim haze"]
  };

  lightingRig: {
    keyLightSpec: string;               // Must stay physically compatible with product's existing specular highlights
    fillRatio: string;
    rimLightSpec: string;
    shadowSharpness: "SOFT_DIFFUSED" | "MEDIUM_DIRECTIONAL" | "CRISP_DRAMATIC";
    colorGradeLutMood: string;
  };

  colorSystem: {
    backgroundPrimaryHex: string;
    backgroundSecondaryHex: string;
    headlineTextHex: string;
    bodyTextHex: string;
    ctaFillHex: string;
    ctaTextHex: string;
    accentGraphicHex: string;
  };

  typographySystem: {
    displayFontFamily: string;          // Mapped strictly to bundled studio font registry
    bodyFontFamily: string;
    typographicMood: "SWISS_CORPORATE" | "HIGH_IMPACT_COMMERCIAL" | "LUXURY_EDITORIAL" | "EXPERIMENTAL_POSTER";
    letterSpacingPreset: "TIGHT" | "NORMAL" | "WIDE_TRACKED";
  };

  negativeConstraints: string[];        // Explicit prohibitions (e.g., "Never occlude bottle label", "Zero embedded raster text in background plate")
}
```

#### `DesignBlueprint`
Produced by `DesignBlueprintEngine`. This is the deterministic bridge between generative imagery and vector graphic composition.

```typescript
export interface NormalizedRect {
  x: number;      // 0.0 to 1.0 of canvas width
  y: number;      // 0.0 to 1.0 of canvas height
  width: number;  // 0.0 to 1.0
  height: number; // 0.0 to 1.0
}

export interface BlueprintTextElement {
  elementId: string;
  role: "EYEBROW" | "HEADLINE" | "SUBHEADLINE" | "BENEFIT_BULLET" | "CTA_BUTTON" | "CAPTION" | "LEGAL";
  content: string;
  zone: NormalizedRect;
  fontFamily: string;
  fontWeight: 400 | 500 | 600 | 700 | 800;
  maxFontSizePx: number;
  minFontSizePx: number;
  lineHeightMultiplier: number;
  alignment: "LEFT" | "CENTER" | "RIGHT";
  colorHex: string;
  containerStyle?: {
    fillHex: string;
    borderRadiusPx: number;
    paddingPx: number;
    strokeHex?: string;
  };
}

export interface DesignBlueprint {
  blueprintId: string;
  jobId: string;
  variationKey: string;                 // e.g., "master" or "angle-1-problem-solution"
  aspectRatio: "1:1" | "4:5" | "9:16" | "16:9" | "2:3";
  canvasWidthPx: number;                // e.g., 2160
  canvasHeightPx: number;               // e.g., 2700

  gridArchetype:
    | "HERO_CENTER_PEDESTAL"
    | "SPLIT_ASYMMETRIC_LEFT"
    | "SPLIT_ASYMMETRIC_RIGHT"
    | "EDITORIAL_POSTER_OVERLAP"
    | "PERFORMANCE_CALLOUT_MATRIX";

  productPlacement: {
    targetBounds: NormalizedRect;
    rotationDegrees: number;
    scaleFactor: number;
    preserveOriginalPixels: boolean;    // Mechanical preservation via segmentation mask + deterministic Sharp compositing
    contactShadowSpec: {
      opacity: number;
      blurRadiusPx: number;
      offsetYPx: number;
    };
  };

  negativeSpaceSafeZones: NormalizedRect[]; // Instructs ImageTransformationEngine to keep background calm/uncluttered here
  textElements: BlueprintTextElement[];
  logoPlacement?: {
    zone: NormalizedRect;
    monochromeOverrideHex?: string;
  };
  vectorAccents: Array<{
    type: "DIVIDER_RULE" | "BADGE_PILL" | "EDITORIAL_FRAME" | "CALLOUT_POINTER";
    zone: NormalizedRect;
    strokeOrFillHex: string;
  }>;
}
```

---

### 3.3 Campaign, Storytelling & Motion Entities

#### `CampaignPlan` (`CORPORATE_CREATIVE_ADS` & `PERFORMANCE_MARKETING`)
```typescript
export interface CampaignAngleVariant {
  variantId: string;
  commercialAngle:
    | "PROBLEM_SOLUTION"
    | "DIRECT_BENEFIT_HOOK"
    | "AUTHORITY_SOCIAL_PROOF"
    | "OFFER_URGENCY"
    | "BRAND_MANIFESTO";
  eyebrow?: string;
  headline: string;                     // Strict char-count limit enforced per gridArchetype
  subheadline?: string;
  benefitCallouts: string[];
  ctaLabel: string;
  externalAdCopy?: {                    // Exportable social ad caption + headline metadata
    primaryText: string;
    linkHeadline: string;
    linkDescription: string;
  };
}

export interface CampaignPlan {
  campaignPlanId: string;
  jobId: string;
  inferredValueProposition: string;
  targetAudienceSegment: string;
  variants: CampaignAngleVariant[];     // 1 for Corporate Hero; 3+ for Performance Marketing
}
```

#### `StoryPackage` (`CINEMATIC_PRODUCT_FILM` & `MICRO_DRAMA_PRODUCT_STORY`)
```typescript
export interface CharacterContinuityAnchor {
  characterId: string;
  name: string;
  visualDescription: string;            // Age, wardrobe, hair, lighting cues
  referenceFrameStoragePath?: string;   // Generated once, fed as reference image into Nano Banana 2.1 across shots
}

export interface StoryShotSpec {
  shotNumber: number;
  durationSeconds: number;              // 2.5s - 6.0s per shot
  shotSize: "EXTREME_CLOSE_UP" | "MACRO_INSERT" | "CLOSE_UP" | "MEDIUM_SHOT" | "WIDE_ESTABLISHING";
  cameraMovement: "STATIC_LOCKED" | "SLOW_DOLLY_IN" | "ORBIT_ARC" | "RACK_FOCUS" | "HANDHELD_INTIMATE" | "PEDESTAL_RISE";
  narrativeBeat: "HOOK_TENSION" | "ESCALATION" | "PRODUCT_CATALYST" | "HERO_REVEAL" | "EMOTIONAL_RESOLUTION";
  scenePromptSpec: string;
  productPresence: "NONE" | "SUBTLE_PROP" | "HERO_FOCUS";
  characterIdsPresent: string[];
  dialogueOrVoiceover?: {
    speaker: string;
    line: string;
  };
  keyframeAssetPath?: string;           // Generated still keyframe anchoring video synthesis
  videoClipAssetPath?: string;          // Synthesized shot clip prior to FFmpeg master assembly
}

export interface StoryPackage {
  storyId: string;
  jobId: string;
  title: string;
  logline: string;
  emotionalArcSummary: string;
  characters: CharacterContinuityAnchor[];
  shots: StoryShotSpec[];               // 1-3 shots for Cinematic Product Film; 4-6 shots for Micro-Drama
}
```

#### `MotionTimelineSpec` (`MotionDesignEngine`)
```typescript
export interface MotionTimelineSpec {
  timelineId: string;
  jobId: string;
  totalDurationSeconds: number;
  fps: 24 | 30;
  resolution: { width: number; height: number };
  shotTransitions: Array<{
    fromShot: number;
    toShot: number;
    type: "HARD_CUT" | "CROSS_DISSOLVE" | "DIP_TO_BLACK" | "WHIP_PAN";
    durationSeconds: number;
  }>;
  graphicOverlays: Array<{
    svgOverlayAssetPath: string;
    startTimeSeconds: number;
    endTimeSeconds: number;
    entranceAnimation: "FADE_UP_EASE_OUT" | "MASK_REVEAL" | "CRISP_CUT";
  }>;
  audioSpec: {
    licensedMusicTrackId?: string;      // Selected from curated, commercially licensed studio music library (no AI music gen in v1)
    sfxCues?: Array<{
      sfxTrackId: string;               // Selected from curated licensed sound-effects library
      startTimeSeconds: number;
      gainDb: number;
    }>;
    voiceoverMode: "NONE" | "OPTIONAL_TTS"; // Powered by optional specialized SpeechSynthesisProvider
    targetIntegratedLufs: -14;          // Social/web broadcast standard loudness
  };
}
```

---

### 3.4 Production Job Lifecycle & Quality Report

#### `GenerationJob` State Machine
Every job follows a deterministic, persisted state machine with monotonic transitions:

```mermaid
stateDiagram-v2
    [*] --> QUEUED: Quota & Concurrency Verified + Task Enqueued
    QUEUED --> ANALYZING: Worker Lease Acquired
    ANALYZING --> PLANNING: VisualAnalysisProfile Ready
    PLANNING --> PRODUCING_MEDIA: ArtDirection + Blueprint/Story Ready
    PRODUCING_MEDIA --> COMPOSING_GRAPHICS: Scene Plates / Keyframes Ready
    COMPOSING_GRAPHICS --> PRODUCING_VIDEO: Direction Requires Video
    COMPOSING_GRAPHICS --> EVALUATING_QUALITY: Static / Campaign Direction
    PRODUCING_VIDEO --> EVALUATING_QUALITY: Master Video Muxed
    EVALUATING_QUALITY --> COMPLETED: Quality Gate PASSED (Usage Recorded & Slot Released)
    EVALUATING_QUALITY --> REPAIRING: Auto-Repairable Defect & repairCount < 2
    REPAIRING --> PRODUCING_MEDIA: Re-run Targeted Image Stage
    REPAIRING --> COMPOSING_GRAPHICS: Re-run Deterministic Layout/SVG Stage
    REPAIRING --> PRODUCING_VIDEO: Re-run Shot/FFmpeg Stage
    EVALUATING_QUALITY --> COMPLETED: repairCount == 2 & Best Candidate >= Calibrated Floor
    EVALUATING_QUALITY --> FAILED: Hard Safety / Calibrated Fidelity Floor Breach
    ANALYZING --> FAILED: Unrecoverable / Provider Access Error (Slot Released)
    PLANNING --> FAILED: Unrecoverable / Provider Access Error (Slot Released)
    PRODUCING_MEDIA --> FAILED: Unrecoverable / Provider Access Error (Slot Released)
    PRODUCING_VIDEO --> FAILED: Unrecoverable / Provider Access Error (Slot Released)
    QUEUED --> CANCELLED: User Cancelled Before Worker Lease
```

#### `QualityReport`
```typescript
export interface QualityDimensionResult {
  dimension:
    | "PRODUCT_FIDELITY"
    | "TYPOGRAPHY_AND_CONTRAST"
    | "COMPOSITION_AND_SAFE_ZONES"
    | "BRAND_COHERENCE"
    | "STORY_AND_CONTINUITY"
    | "TECHNICAL_OUTPUT_SPEC";
  score: number;                        // 0.00 to 1.00 observational metric (e.g., composite SSIM, edge halo, contrast, rubric)
  calibratedThreshold: number;          // Loaded from empirical benchmark calibration profile (not hardcoded magic constants)
  passed: boolean;
  metricsDetail?: Record<string, number>; // Raw measured metrics (e.g., maskedSsim, edgeHaloDelta, wcagContrastRatio, deltaE00)
  findings: string[];
}

export interface RepairDirective {
  targetStage: "PRODUCING_MEDIA" | "COMPOSING_GRAPHICS" | "PRODUCING_VIDEO";
  targetId?: string;                    // Specific variantId or shotNumber so valid work is NOT re-run
  reasonCode: string;
  parameterAdjustments: Record<string, unknown>;
}

export interface QualityReport {
  reportId: string;
  jobId: string;
  attemptNumber: 1 | 2 | 3;
  overallScore: number;
  verdict: "PASS" | "AUTO_REPAIR" | "FAIL";
  dimensions: QualityDimensionResult[];
  repairDirectives: RepairDirective[];
  createdAt: string;
}
```
