import { describe, expect, it } from "vitest";
import {
  CREATION_OBJECTIVES,
  CreativeDirectionIdSchema,
  DIRECTION_VISUAL_THEMES,
  STUDIO_INSPIRATION_PRESETS,
  STUDIO_OBJECTIVES,
  STUDIO_STEPS,
  STUDIO_TARGET_AUDIENCES,
  STUDIO_TOKENS,
  StudioApiClientError,
  StudioProjectDraftSchema,
  USER_MATERIAL_KINDS,
  createInitialBriefDraft,
  createStudioApiClient,
  resolveAutomaticCreativePlan,
  validateLocalAssetPreview,
  validateStudioBriefDraft,
  validateStudioCreationForm,
  type CreativeDirectionCardDTO
} from "../src/index.js";

const SAMPLE_CARD: CreativeDirectionCardDTO = {
  id: "PERFORMANCE_MARKETING",
  slug: "performance-marketing",
  version: "1.0.0",
  status: "ACTIVE",
  displayOrder: 3,
  category: "Conversion & Growth",
  title: "Performance Marketing",
  tagline: "Multi-angle paid social variations",
  shortDescription: "Generates three distinct commercial hook angles.",
  badgeLabels: ["3 Ad Variations", "Copy Matrix"],
  heroCoverImage: {
    url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/performance-marketing/cover-v1.webp",
    width: 1440,
    height: 1800,
    blurhash: "L8G*#u~q009F-;M{ofRj00IUM{t7",
    alt: "Performance ad showcase"
  },
  heroHoverVideoUrl: null,
  visualExamples: [
    {
      exampleId: "ex-1",
      title: "3-Angle Pack",
      productCategory: "Skincare",
      aspectRatio: "4:5",
      beforeImage: {
        url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/performance-marketing/before.webp",
        width: 1080,
        height: 1350,
        blurhash: "L5Q0g[~q00IU00-;M{of00ayofj[",
        alt: "Before"
      },
      afterImage: {
        url: "https://storage.googleapis.com/demo-artforge-ai.firebasestorage.app/public/directions/performance-marketing/after.webp",
        width: 1440,
        height: 1800,
        blurhash: "L79a7Q~q00M{00RjM{t700ofWBj[",
        alt: "After"
      },
      previewVideo: null,
      transformationSummary: "Weak ad -> 3 angle pack"
    }
  ],
  deliverableModalities: ["VARIATION_SET", "STATIC_GRAPHIC"],
  supportedAspectRatios: ["4:5", "9:16", "1:1"],
  defaultAspectRatio: "4:5",
  optionalInputsConfig: {
    supportsBrandPalette: true,
    supportsLogoUpload: true,
    supportsOfferCopy: true,
    offerCopyRecommended: true,
    supportsStoryPremiseHint: false
  },
  resourceProfile: {
    complexityTier: "MULTI_VARIANT_CAMPAIGN",
    includesVideo: false,
    supportsOptionalVoiceover: false
  },
  estimatedDurationSeconds: { p50: 24, p90: 35 }
};

describe("@artforge/shared — Design Tokens, Studio Workflow & API Client", () => {
  it("provides design tokens and visual themes for all 5 Creative Directions", () => {
    expect(STUDIO_STEPS).toHaveLength(4);
    expect(STUDIO_TOKENS.breakpoints.desktopMin).toBe(1024);
    for (const id of CreativeDirectionIdSchema.options) {
      expect(DIRECTION_VISUAL_THEMES[id].accentHex).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
  });

  it("validates local asset previews and briefing drafts against shared Zod contracts", () => {
    expect(validateLocalAssetPreview(null).readyForIntake).toBe(false);

    const tooSmall = validateLocalAssetPreview({
      uri: "file:///tmp/small.png",
      fileName: "small.png",
      byteSize: 4096,
      width: 256,
      height: 256,
      source: "gallery"
    });
    expect(tooSmall.readyForIntake).toBe(false);
    expect(tooSmall.errors[0]).toContain("512x512");

    const okAsset = validateLocalAssetPreview({
      uri: "file:///tmp/bottle.jpg",
      fileName: "bottle.jpg",
      byteSize: 240_000,
      width: 1024,
      height: 1024,
      source: "camera"
    });
    expect(okAsset.readyForIntake).toBe(true);

    const draft = createInitialBriefDraft(SAMPLE_CARD);
    expect(draft.targetAspectRatios).toEqual(["4:5"]);

    const validBrief = validateStudioBriefDraft(
      {
        ...draft,
        productOrBrandName: "Lumen Botanicals",
        offerOrHeadlineHint: "Hydration Overnight",
        paletteOverridesHex: ["#D4AF6A"]
      },
      SAMPLE_CARD
    );
    expect(validBrief.valid).toBe(true);
    expect(validBrief.parsedInput?.targetAspectRatios).toEqual(["4:5"]);

    const invalidRatio = validateStudioBriefDraft(
      {
        ...draft,
        targetAspectRatios: ["2:3"]
      },
      SAMPLE_CARD
    );
    expect(invalidRatio.valid).toBe(false);
  });

  it("validates StudioApiClient responses and surfaces structured errors on failure", async () => {
    const client = createStudioApiClient({
      baseUrl: "http://127.0.0.1:8081/",
      fetchImpl: async (url) => {
        if (String(url).endsWith("/health")) {
          return new Response(
            JSON.stringify({
              status: "ok",
              phase: 1,
              runtimeMode: "offline_deterministic",
              isSyntheticTestFixture: true
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            error: { code: "NOT_FOUND", message: "Direction missing" }
          }),
          { status: 404, headers: { "Content-Type": "application/json" } }
        );
      }
    });

    const health = await client.getHealth();
    expect(health.runtimeMode).toBe("offline_deterministic");

    await expect(
      client.getCreativeDirectionBySlug("missing")
    ).rejects.toThrowError(StudioApiClientError);
  });

  it("validates Studio creation form, local-only project drafts, and Portuguese direction themes", () => {
    expect(STUDIO_TOKENS.colors.accentLime).toBe("#C8F94E");
    expect(CREATION_OBJECTIVES).toHaveLength(6);
    expect(STUDIO_OBJECTIVES).toHaveLength(6);
    expect(USER_MATERIAL_KINDS).toHaveLength(4);
    expect(STUDIO_TARGET_AUDIENCES.length).toBeGreaterThanOrEqual(5);
    expect(STUDIO_INSPIRATION_PRESETS).toHaveLength(3);

    const incomplete = validateStudioCreationForm({
      asset: null,
      direction: SAMPLE_CARD,
      draft: { ...createInitialBriefDraft(SAMPLE_CARD), objectiveId: "" }
    });
    expect(incomplete.ready).toBe(false);
    expect(incomplete.errors.length).toBeGreaterThanOrEqual(3);

    const naturalLanguageReady = validateStudioCreationForm({
      asset: {
        uri: "file:///tmp/ai-input.png",
        fileName: "ai-input.png",
        width: 1200,
        height: 1200,
        byteSize: 150_000,
        source: "file-picker"
      },
      direction: SAMPLE_CARD,
      draft: {
        ...createInitialBriefDraft(SAMPLE_CARD),
        materialKind: "EXISTING_AI_IMAGE",
        objectiveId: "IMPROVE_IMAGE",
        userIntentPrompt: "Tornar esta imagem de IA mais profissional para anúncio"
      }
    });
    expect(naturalLanguageReady.ready).toBe(true);

    const campaignPlan = resolveAutomaticCreativePlan({
      objectiveId: "CREATE_CAMPAIGN",
      materialKind: "EXISTING_AD_OR_DESIGN",
      hasReferenceAsset: true
    });
    expect(campaignPlan.recommendedDirectionId).toBe("PERFORMANCE_MARKETING");
    expect(campaignPlan.variations).toHaveLength(3);
    expect(campaignPlan.motionStoryboardBeats).toHaveLength(0);

    const motionPlan = resolveAutomaticCreativePlan({
      objectiveId: "ANIMATE_ART",
      materialKind: "LOGO_OR_BRAND_MARK"
    });
    expect(motionPlan.objective.availability).toBe("PLANNING_ONLY_PENDING_ENGINE");
    expect(motionPlan.motionStoryboardBeats).toHaveLength(4);

    const draftRecord = StudioProjectDraftSchema.parse({
      draftId: "draft_test_01",
      title: "Coleção Verão Atlântico",
      directionId: "PERFORMANCE_MARKETING",
      directionTitlePt: DIRECTION_VISUAL_THEMES.PERFORMANCE_MARKETING.ptTitle,
      objectiveId: "PRODUCT_LAUNCH",
      objectiveLabel: "Lançamento de produto",
      targetAudienceId: "PREMIUM_LUXURY",
      targetAudienceLabel: "Consumidores Premium & Luxo",
      targetAspectRatios: ["4:5"],
      qualityTier: "STANDARD",
      offerOrHeadlineHint: "Edição Limitada",
      storyPremiseHint: "",
      asset: null,
      persistenceScope: "LOCAL_ONLY",
      generationStatus: "AWAITING_PHASE_INTEGRATION",
      createdAtIso: "2026-12-18T10:00:00.000Z",
      updatedAtIso: "2026-12-18T10:00:00.000Z"
    });
    expect(draftRecord.persistenceScope).toBe("LOCAL_ONLY");
    expect(draftRecord.generationStatus).toBe("AWAITING_PHASE_INTEGRATION");
  });

  it("binds browser Window.fetch without triggering WebIDL Illegal invocation", async () => {
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = async function strictWindowFetch(
        this: unknown,
        input: string | URL | Request
      ) {
        if (this !== undefined && this !== globalThis) {
          throw new TypeError(
            "Failed to execute 'fetch' on 'Window': Illegal invocation"
          );
        }
        if (String(input).endsWith("/health")) {
          return new Response(
            JSON.stringify({
              status: "ok",
              phase: 1,
              runtimeMode: "offline_deterministic",
              isSyntheticTestFixture: true
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        throw new Error("Unexpected URL");
      } as typeof fetch;

      const browserClient = createStudioApiClient({
        baseUrl: "http://localhost:5173"
      });
      const res = await browserClient.getHealth();
      expect(res.status).toBe("ok");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
