import { describe, expect, it } from "vitest";
import {
  ApiErrorResponseSchema,
  ArtDirectionBriefSchema,
  CampaignPlanSchema,
  CreateJobRequestSchema,
  CreateJobResponseSchema,
  CreateProjectRequestSchema,
  CreativeDirectionCardDTOSchema,
  CreativeDirectionCatalogResponseSchema,
  DesignBlueprintSchema,
  GeneratedAssetSchema,
  GenerationJobSchema,
  MAX_JOB_REPAIR_ATTEMPTS,
  MotionTimelineSpecSchema,
  ProjectDTOSchema,
  QualityReportSchema,
  SourceAssetSchema,
  StoryPackageSchema,
  UsageEventSchema,
  VisualAnalysisProfileSchema,
  assertValidJobTransition,
  canTransitionJobStatus,
  isTerminalJobStatus
} from "../src/index.js";

const SAMPLE_SHA256 =
  "a3f1e9c2b4d60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0";
const SAMPLE_ISO_TIME = "2026-12-17T18:00:00.000Z";

describe("@artforge/shared — CreativeDirectionCardDTO & Catalog contracts", () => {
  const validCard = {
    id: "CINEMATIC_PRODUCT_FILM",
    slug: "cinematic-product-film",
    version: "1.0.0",
    status: "ACTIVE",
    displayOrder: 1,
    title: "Cinematic Product Film",
    tagline: "Luxury commercial cinematography from a single product photo",
    shortDescription:
      "Transforms static product shots into 6-15s studio commercials with macro lighting, controlled camera motion, and curated score.",
    badgeLabels: ["6-15s Video", "Hero Stills", "Studio Lighting"],
    heroCoverImage: {
      url: "https://storage.googleapis.com/demo-artforge-ai/public/directions/cinematic/cover-v1.webp",
      width: 1920,
      height: 1080,
      blurhash: "L6PZfSi_.AyE_3t7t7R**0o#DgR4",
      alt: "Luxury serum bottle illuminated by golden caustic rim light"
    },
    heroHoverVideoUrl:
      "https://storage.googleapis.com/demo-artforge-ai/public/directions/cinematic/hover-v1.mp4",
    visualExamples: [
      {
        exampleId: "ex-serum-01",
        title: "Botanical Serum Commercial",
        productCategory: "Skincare & Cosmetics",
        aspectRatio: "16:9",
        beforeImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai/public/directions/cinematic/ex1-before.webp",
          width: 1080,
          height: 1080,
          blurhash: "LKO2?U%2Tw=w]~RBVZRi};RPxuwH",
          alt: "Raw tabletop smartphone photo of serum bottle"
        },
        afterImage: {
          url: "https://storage.googleapis.com/demo-artforge-ai/public/directions/cinematic/ex1-after.webp",
          width: 1920,
          height: 1080,
          blurhash: "L46*l000~q00_39F-;M{00Rj00M{",
          alt: "Cinematic wet basalt commercial frame"
        },
        previewVideo: {
          mp4Url:
            "https://storage.googleapis.com/demo-artforge-ai/public/directions/cinematic/ex1-loop.mp4",
          posterUrl:
            "https://storage.googleapis.com/demo-artforge-ai/public/directions/cinematic/ex1-after.webp",
          durationSeconds: 10
        },
        transformationSummary:
          "Phone snapshot -> 10s macro caustic commercial film"
      }
    ],
    deliverableModalities: ["CINEMATIC_VIDEO", "STATIC_GRAPHIC"],
    supportedAspectRatios: ["16:9", "9:16", "1:1"],
    defaultAspectRatio: "16:9",
    optionalInputsConfig: {
      supportsBrandPalette: true,
      supportsLogoUpload: true,
      supportsOfferCopy: false,
      offerCopyRecommended: false,
      supportsStoryPremiseHint: true
    },
    resourceProfile: {
      complexityTier: "CINEMATIC_VIDEO",
      includesVideo: true,
      supportsOptionalVoiceover: false
    },
    estimatedDurationSeconds: {
      p50: 75,
      p90: 130
    }
  } as const;

  it("validates a complete CreativeDirectionCardDTO and CatalogResponse", () => {
    const parsedCard = CreativeDirectionCardDTOSchema.parse(validCard);
    expect(parsedCard.id).toBe("CINEMATIC_PRODUCT_FILM");

    const catalog = CreativeDirectionCatalogResponseSchema.parse({
      catalogVersion: "1.1.0",
      generatedAt: SAMPLE_ISO_TIME,
      directions: [validCard]
    });
    expect(catalog.directions).toHaveLength(1);
  });

  it("rejects cards where defaultAspectRatio is not in supportedAspectRatios or p50 > p90", () => {
    const mismatchedAspect = CreativeDirectionCardDTOSchema.safeParse({
      ...validCard,
      supportedAspectRatios: ["16:9", "9:16"],
      defaultAspectRatio: "2:3"
    });
    expect(mismatchedAspect.success).toBe(false);

    const invertedSla = CreativeDirectionCardDTOSchema.safeParse({
      ...validCard,
      estimatedDurationSeconds: { p50: 150, p90: 90 }
    });
    expect(invertedSla.success).toBe(false);
  });
});

describe("@artforge/shared — Asset, Perception, Art Direction & Blueprint schemas", () => {
  it("validates SourceAsset and VisualAnalysisProfile and rejects malformed boxes or hex codes", () => {
    const sourceAsset = SourceAssetSchema.parse({
      assetId: "asset_01",
      projectId: "proj_01",
      ownerUserId: "user_01",
      storagePath:
        "gs://demo-artforge-ai.firebasestorage.app/users/user_01/projects/proj_01/inputs/asset_01.png",
      sha256Hash: SAMPLE_SHA256,
      mimeType: "image/png",
      width: 2048,
      height: 2048,
      hasAlphaChannel: false,
      detectedCategory: "RAW_PRODUCT_PHOTO",
      status: "VERIFIED",
      createdAt: SAMPLE_ISO_TIME
    });
    expect(sourceAsset.status).toBe("VERIFIED");

    const analysis = VisualAnalysisProfileSchema.parse({
      analysisId: "ana_01",
      sourceAssetHash: SAMPLE_SHA256,
      inputCategory: "RAW_PRODUCT_PHOTO",
      subject: {
        primarySubjectLabel: "Matte black serum dropper bottle",
        productIndustry: "Skincare & Cosmetics",
        boundingBox: { ymin: 140, xmin: 310, ymax: 880, xmax: 690 },
        criticalIdentityZones: [
          {
            label: "Front embossed gold foil logo",
            box: { ymin: 420, xmin: 360, ymax: 640, xmax: 640 },
            transcribedText: "LUMEN BOTANICALS"
          }
        ],
        materialProperties: ["GLOSSY_GLASS", "BRUSHED_METAL"],
        transparencyLevel: "TRANSLUCENT"
      },
      cameraAndLighting: {
        cameraElevationDegrees: 8,
        estimatedFocalLengthMm: 85,
        horizonRatioY: 0.72,
        keyLightDirection: "TOP_LEFT",
        colorTemperatureKelvinEstimate: 5200,
        contactSurfacePresent: true
      },
      diagnosedDefects: [
        {
          code: "CLUTTERED_BACKGROUND",
          severity: "HIGH",
          remediationHint:
            "Isolate bottle foreground and synthesize calm studio basalt plinth"
        }
      ],
      extractedPalette: {
        dominantHex: "#16181D",
        secondaryHex: "#C9A66B",
        accentHex: "#F4EFE6"
      }
    });
    expect(analysis.subject.criticalIdentityZones).toHaveLength(1);

    const invalidBox = VisualAnalysisProfileSchema.safeParse({
      ...analysis,
      subject: {
        ...analysis.subject,
        boundingBox: { ymin: 900, xmin: 300, ymax: 200, xmax: 700 }
      }
    });
    expect(invalidBox.success).toBe(false);

    const invalidHex = VisualAnalysisProfileSchema.safeParse({
      ...analysis,
      extractedPalette: {
        dominantHex: "black",
        secondaryHex: "#C9A66B",
        accentHex: "#F4EFE6"
      }
    });
    expect(invalidHex.success).toBe(false);
  });

  it("validates ArtDirectionBrief and DesignBlueprint spatial invariants", () => {
    const brief = ArtDirectionBriefSchema.parse({
      briefId: "brief_01",
      jobId: "job_01",
      directionId: "ARTISTIC_GRAPHIC_DESIGN",
      creativeConceptTitle: "Monolith Botanical Poster",
      visualThesis:
        "Monumental Swiss-editorial framing contrasting matte obsidian glass against warm alabaster typography.",
      environmentDesign: {
        settingDescription: "Architectural wet basalt plinth with soft mist",
        depthOfField: "MACRO_SHALLOW",
        atmosphericElements: ["volumetric rim haze", "subtle surface moisture"]
      },
      lightingRig: {
        keyLightSpec: "Soft top-left diffused scrim matching bottle highlight",
        fillRatio: "1:4 negative fill",
        rimLightSpec: "Warm 4200K edge kicker separating glass shoulder",
        shadowSharpness: "MEDIUM_DIRECTIONAL",
        colorGradeLutMood: "Editorial warm silver-halide"
      },
      colorSystem: {
        backgroundPrimaryHex: "#121316",
        backgroundSecondaryHex: "#23262E",
        headlineTextHex: "#F5F0E6",
        bodyTextHex: "#D7D2C8",
        ctaFillHex: "#C9A66B",
        ctaTextHex: "#121316",
        accentGraphicHex: "#C9A66B"
      },
      typographySystem: {
        displayFontFamily: "Fraunces",
        bodyFontFamily: "Plus Jakarta Sans",
        typographicMood: "LUXURY_EDITORIAL",
        letterSpacingPreset: "TIGHT"
      },
      negativeConstraints: [
        "Never occlude front embossed gold foil logo",
        "Zero raster text generated inside background scene plate"
      ]
    });
    expect(brief.directionId).toBe("ARTISTIC_GRAPHIC_DESIGN");

    const blueprint = DesignBlueprintSchema.parse({
      blueprintId: "bp_01",
      jobId: "job_01",
      variationKey: "master",
      aspectRatio: "2:3",
      canvasWidthPx: 2560,
      canvasHeightPx: 3840,
      gridArchetype: "EDITORIAL_POSTER_OVERLAP",
      productPlacement: {
        targetBounds: { x: 0.25, y: 0.22, width: 0.5, height: 0.62 },
        rotationDegrees: 0,
        scaleFactor: 1,
        preserveOriginalPixels: true,
        contactShadowSpec: {
          opacity: 0.65,
          blurRadiusPx: 36,
          offsetYPx: 18
        }
      },
      negativeSpaceSafeZones: [{ x: 0.08, y: 0.06, width: 0.84, height: 0.16 }],
      textElements: [
        {
          elementId: "txt_headline",
          role: "HEADLINE",
          content: "LUMEN NOCTURNE",
          zone: { x: 0.08, y: 0.08, width: 0.84, height: 0.12 },
          fontFamily: "Fraunces",
          fontWeight: 700,
          maxFontSizePx: 180,
          minFontSizePx: 96,
          lineHeightMultiplier: 1.05,
          alignment: "CENTER",
          colorHex: "#F5F0E6"
        }
      ],
      vectorAccents: [
        {
          type: "EDITORIAL_FRAME",
          zone: { x: 0.04, y: 0.04, width: 0.92, height: 0.92 },
          strokeOrFillHex: "#C9A66B"
        }
      ]
    });
    expect(blueprint.productPlacement.preserveOriginalPixels).toBe(true);

    const overflowRect = DesignBlueprintSchema.safeParse({
      ...blueprint,
      negativeSpaceSafeZones: [{ x: 0.7, y: 0.2, width: 0.5, height: 0.3 }]
    });
    expect(overflowRect.success).toBe(false);

    const invertedFontBounds = DesignBlueprintSchema.safeParse({
      ...blueprint,
      textElements: [
        {
          ...blueprint.textElements[0],
          minFontSizePx: 200,
          maxFontSizePx: 120
        }
      ]
    });
    expect(invertedFontBounds.success).toBe(false);
  });
});

describe("@artforge/shared — CampaignPlan, StoryPackage & MotionTimelineSpec", () => {
  it("validates CampaignPlan, StoryPackage, and MotionTimelineSpec contracts", () => {
    const campaign = CampaignPlanSchema.parse({
      campaignPlanId: "camp_01",
      jobId: "job_02",
      inferredValueProposition:
        "Overnight barrier repair powered by cold-pressed botanical lipids",
      targetAudienceSegment: "Skincare enthusiasts seeking clinical hydration",
      variants: [
        {
          variantId: "angle-1-direct-benefit",
          commercialAngle: "DIRECT_BENEFIT_HOOK",
          eyebrow: "CLINICAL BOTANICALS",
          headline: "Glass-Skin Hydration By Morning",
          benefitCallouts: ["Cold-pressed squalane", "Zero synthetic fragrance"],
          ctaLabel: "Shop The Serum",
          externalAdCopy: {
            primaryText:
              "Wake up to visibly calmer, luminous skin with Lumen Nocturne.",
            linkHeadline: "Lumen Nocturne Barrier Serum",
            linkDescription: "Dermatologist-tested botanical recovery."
          }
        }
      ]
    });
    expect(campaign.variants).toHaveLength(1);

    const story = StoryPackageSchema.parse({
      storyId: "story_01",
      jobId: "job_03",
      title: "Midnight Reset",
      logline:
        "After an exhausting late-night studio deadline, an architect finds a quiet moment of restoration.",
      emotionalArcSummary: "Fatigue -> tactile calm -> luminous renewal",
      characters: [
        {
          characterId: "char_maya",
          name: "Maya",
          visualDescription:
            "Early-30s architect in charcoal knit sweater, warm tungsten desk lamp lighting"
        }
      ],
      shots: [
        {
          shotNumber: 1,
          durationSeconds: 3.5,
          shotSize: "MEDIUM_SHOT",
          cameraMovement: "SLOW_DOLLY_IN",
          narrativeBeat: "HOOK_TENSION",
          scenePromptSpec:
            "Architect rubbing tired eyes beside architectural scale models at midnight",
          productPresence: "SUBTLE_PROP",
          characterIdsPresent: ["char_maya"]
        },
        {
          shotNumber: 2,
          durationSeconds: 4.0,
          shotSize: "MACRO_INSERT",
          cameraMovement: "RACK_FOCUS",
          narrativeBeat: "HERO_REVEAL",
          scenePromptSpec:
            "Golden serum droplet catching warm rim light beside matte black dropper bottle",
          productPresence: "HERO_FOCUS",
          characterIdsPresent: []
        }
      ]
    });
    expect(story.shots).toHaveLength(2);

    const timeline = MotionTimelineSpecSchema.parse({
      timelineId: "tl_01",
      jobId: "job_03",
      totalDurationSeconds: 7.5,
      fps: 24,
      resolution: { width: 1080, height: 1920 },
      shotTransitions: [
        {
          fromShot: 1,
          toShot: 2,
          type: "CROSS_DISSOLVE",
          durationSeconds: 0.5
        }
      ],
      graphicOverlays: [
        {
          svgOverlayAssetPath:
            "gs://demo-artforge-ai.firebasestorage.app/users/u1/projects/p1/intermediate/job_03/end-slate.svg",
          startTimeSeconds: 5.5,
          endTimeSeconds: 7.5,
          entranceAnimation: "FADE_UP_EASE_OUT"
        }
      ],
      audioSpec: {
        licensedMusicTrackId: "trk_luxury_ambient_01",
        sfxCues: [
          {
            sfxTrackId: "sfx_glass_dropper_chime",
            startTimeSeconds: 3.6,
            gainDb: -6
          }
        ],
        voiceoverMode: "NONE",
        targetIntegratedLufs: -14
      }
    });
    expect(timeline.audioSpec.targetIntegratedLufs).toBe(-14);
  });
});

describe("@artforge/shared — GenerationJob, State Machine, QualityReport, UsageEvent & API DTOs", () => {
  it("enforces monotonic GenerationJob state transitions and bounded repair loops", () => {
    expect(MAX_JOB_REPAIR_ATTEMPTS).toBe(2);
    expect(canTransitionJobStatus("QUEUED", "ANALYZING")).toBe(true);
    expect(canTransitionJobStatus("ANALYZING", "PLANNING")).toBe(true);
    expect(canTransitionJobStatus("PLANNING", "PRODUCING_MEDIA")).toBe(true);
    expect(canTransitionJobStatus("PRODUCING_MEDIA", "COMPOSING_GRAPHICS")).toBe(
      true
    );
    expect(
      canTransitionJobStatus("COMPOSING_GRAPHICS", "EVALUATING_QUALITY")
    ).toBe(true);
    expect(
      canTransitionJobStatus("EVALUATING_QUALITY", "REPAIRING", {
        repairCount: 0
      })
    ).toBe(true);
    expect(
      canTransitionJobStatus("EVALUATING_QUALITY", "REPAIRING", {
        repairCount: 1
      })
    ).toBe(true);
    expect(
      canTransitionJobStatus("EVALUATING_QUALITY", "REPAIRING", {
        repairCount: 2
      })
    ).toBe(false);

    expect(isTerminalJobStatus("COMPLETED")).toBe(true);
    expect(isTerminalJobStatus("ANALYZING")).toBe(false);
    expect(canTransitionJobStatus("COMPLETED", "ANALYZING")).toBe(false);
    expect(() =>
      assertValidJobTransition("COMPLETED", "REPAIRING")
    ).toThrowError(/Invalid GenerationJob state transition/);
  });

  it("enforces offline vs live provenance invariants on GenerationJob and UsageEvent", () => {
    const baseJob = {
      jobId: "job_offline_01",
      idempotencyKey: "idem_01",
      ownerUserId: "user_01",
      projectId: "proj_01",
      sourceAssetId: "asset_01",
      referenceIds: [],
      directionId: "PERFORMANCE_MARKETING",
      directionVersion: "1.0.0",
      requestInput: {
        targetAspectRatios: ["4:5"],
        qualityTier: "STANDARD",
        productOrBrandName: "Lumen Botanicals"
      },
      status: "QUEUED",
      progress: {
        percent: 0,
        studioStageLabel: "Queued for studio analysis",
        attemptNumber: 1
      },
      executionTelemetry: {
        runtimeMode: "offline_deterministic",
        isSyntheticTestFixture: true,
        providerCallCount: 0,
        measuredProviderCostUsd: 0
      },
      deliverableAssetIds: [],
      createdAt: SAMPLE_ISO_TIME,
      updatedAt: SAMPLE_ISO_TIME
    } as const;

    expect(GenerationJobSchema.parse(baseJob).jobId).toBe("job_offline_01");

    // Live mode MUST reject isSyntheticTestFixture: true
    const fakeLiveJob = GenerationJobSchema.safeParse({
      ...baseJob,
      executionTelemetry: {
        ...baseJob.executionTelemetry,
        runtimeMode: "live",
        isSyntheticTestFixture: true
      }
    });
    expect(fakeLiveJob.success).toBe(false);

    // Offline UsageEvent valid
    const offlineUsage = UsageEventSchema.parse({
      eventId: "evt_01",
      jobId: "job_offline_01",
      ownerUserId: "user_01",
      directionId: "PERFORMANCE_MARKETING",
      stageName: "VisualIntelligence",
      runtimeMode: "offline_deterministic",
      providerName: "offline-deterministic-fixture",
      modelId: "deterministic-vision-v1",
      apiSurface: "OFFLINE_FIXTURE",
      authMode: "OFFLINE_NONE",
      isSyntheticTestFixture: true,
      inputTokens: 0,
      outputTokens: 0,
      latencyMs: 4,
      measuredOrEstimatedCostUsd: 0,
      createdAt: SAMPLE_ISO_TIME
    });
    expect(offlineUsage.isSyntheticTestFixture).toBe(true);

    // Live UsageEvent valid with gemini-4-hydrogen & GCP_ADC_SERVICE_IDENTITY
    const liveUsage = UsageEventSchema.parse({
      eventId: "evt_02",
      jobId: "job_live_01",
      ownerUserId: "user_01",
      directionId: "PERFORMANCE_MARKETING",
      stageName: "VisualIntelligence",
      runtimeMode: "live",
      providerName: "google-gemini",
      modelId: "gemini-4-hydrogen",
      apiSurface: "GENERATE_CONTENT",
      authMode: "GCP_ADC_SERVICE_IDENTITY",
      isSyntheticTestFixture: false,
      inputTokens: 1850,
      outputTokens: 640,
      latencyMs: 1420,
      measuredOrEstimatedCostUsd: 0.0024,
      createdAt: SAMPLE_ISO_TIME
    });
    expect(liveUsage.modelId).toBe("gemini-4-hydrogen");

    // Live UsageEvent MUST reject OFFLINE_FIXTURE surface
    const contaminatedLiveUsage = UsageEventSchema.safeParse({
      ...liveUsage,
      apiSurface: "OFFLINE_FIXTURE"
    });
    expect(contaminatedLiveUsage.success).toBe(false);
  });

  it("validates QualityReport repair rules, GeneratedAsset, and API request/response DTOs", () => {
    const validRepairReport = QualityReportSchema.parse({
      reportId: "qc_01",
      jobId: "job_01",
      attemptNumber: 1,
      overallScore: 0.78,
      verdict: "AUTO_REPAIR",
      dimensions: [
        {
          dimension: "TYPOGRAPHY_AND_CONTRAST",
          score: 0.65,
          calibratedThreshold: 0.85,
          passed: false,
          metricsDetail: { wcagContrastRatio: 3.4 },
          findings: ["CTA contrast fell below 4.5:1 threshold"]
        }
      ],
      repairDirectives: [
        {
          targetStage: "COMPOSING_GRAPHICS",
          targetId: "angle-1-direct-benefit",
          reasonCode: "LOW_CTA_CONTRAST",
          parameterAdjustments: { enableOpticalScrim: true }
        }
      ],
      createdAt: SAMPLE_ISO_TIME
    });
    expect(validRepairReport.verdict).toBe("AUTO_REPAIR");

    // Attempt 3 cannot request another AUTO_REPAIR
    const illegalThirdRepair = QualityReportSchema.safeParse({
      ...validRepairReport,
      attemptNumber: 3
    });
    expect(illegalThirdRepair.success).toBe(false);

    const deliverable = GeneratedAssetSchema.parse({
      generatedAssetId: "gen_01",
      projectId: "proj_01",
      jobId: "job_01",
      ownerUserId: "user_01",
      directionId: "ARTISTIC_GRAPHIC_DESIGN",
      variantKey: "master",
      assetRole: "MASTER_IMAGE",
      storagePath:
        "gs://demo-artforge-ai.firebasestorage.app/users/user_01/projects/proj_01/exports/job_01/master.png",
      mimeType: "image/png",
      byteSize: 4194304,
      width: 2560,
      height: 3840,
      aspectRatio: "2:3",
      synthIdWatermarked: false,
      isSyntheticTestFixture: true,
      qualityScore: 0.94,
      createdAt: SAMPLE_ISO_TIME
    });
    expect(deliverable.isSyntheticTestFixture).toBe(true);

    const projectReq = CreateProjectRequestSchema.parse({
      title: "Autumn Botanical Launch",
      brandContext: {
        brandName: "Lumen Botanicals",
        primaryPaletteHex: ["#16181D", "#C9A66B"]
      }
    });
    expect(projectReq.title).toBe("Autumn Botanical Launch");

    const projectDto = ProjectDTOSchema.parse({
      projectId: "proj_01",
      ownerUserId: "user_01",
      title: "Autumn Botanical Launch",
      brandContext: {
        brandName: "Lumen Botanicals",
        primaryPaletteHex: ["#16181D", "#C9A66B"]
      },
      lastActivityAt: SAMPLE_ISO_TIME,
      archived: false,
      createdAt: SAMPLE_ISO_TIME
    });
    expect(projectDto.archived).toBe(false);

    const jobReq = CreateJobRequestSchema.parse({
      idempotencyKey: "idem_123",
      projectId: "proj_01",
      sourceAssetId: "asset_01",
      directionId: "CORPORATE_CREATIVE_ADS",
      requestInput: {
        targetAspectRatios: ["1:1"],
        qualityTier: "STANDARD"
      }
    });
    expect(jobReq.referenceIds).toEqual([]);

    const jobRes = CreateJobResponseSchema.parse({
      jobId: "job_01",
      status: "QUEUED",
      runtimeMode: "offline_deterministic",
      isSyntheticTestFixture: true,
      createdAt: SAMPLE_ISO_TIME
    });
    expect(jobRes.status).toBe("QUEUED");

    const errRes = ApiErrorResponseSchema.parse({
      error: {
        code: "LIVE_PROVIDER_UNAVAILABLE",
        message: "Live mode requires configured GCP ADC or scoped API keys."
      }
    });
    expect(errRes.error.code).toBe("LIVE_PROVIDER_UNAVAILABLE");
  });
});
