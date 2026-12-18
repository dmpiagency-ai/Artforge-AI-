import { describe, expect, it } from "vitest";
import { loadRuntimeConfig } from "../src/config/runtime-config.js";
import { CreativeDirectionCatalogService } from "../src/services/creative-direction-catalog.service.js";
import { StudioProductionService } from "../src/services/studio-production.service.js";

function createTestService(): StudioProductionService {
  return new StudioProductionService({
    config: loadRuntimeConfig({}),
    catalogService: new CreativeDirectionCatalogService()
  });
}

describe("StudioProductionService", () => {
  it("runs all 4 production stages for static advertising and returns Portuguese copy suggestions & quality checks", async () => {
    const service = createTestService();
    const result = await service.produce({
      objectiveId: "CREATE_ADVERTISEMENT",
      directionId: "CORPORATE_CREATIVE_ADS",
      materialKind: "PRODUCT_PHOTO",
      targetAudienceId: "PREMIUM_LUXURY",
      productOrBrandName: "Sérum Botânico Aura",
      offerOrHeadlineHint: "Lançamento · -20% primeira encomenda",
      userIntentPrompt: "Anúncio de luxo com iluminação suave de estúdio",
      targetAspectRatios: ["1:1", "4:5"],
      qualityTier: "STANDARD",
      revisionPreset: "BALANCED",
      hasReferenceAsset: false,
      assetHints: {
        fileName: "serum.jpg",
        mimeType: "image/jpeg",
        width: 1200,
        height: 1200,
        meanLuminance: 68,
        contrastSpread: 84,
        dominantHex: "#141820",
        secondaryHex: "#2C3545",
        accentHex: "#C8F94E"
      }
    });

    expect(result.engineSource).toBe("DETERMINISTIC_STUDIO_ENGINE");
    expect(result.stages).toHaveLength(4);
    expect(result.stages.every((s) => s.status === "COMPLETED")).toBe(true);
    expect(result.copySuggestions).toHaveLength(3);
    expect(result.qualityChecks).toHaveLength(4);
    expect(result.recommendedPalette.accentHex).toMatch(/^#[0-9A-F]{6}$/i);
    expect(result.recommendedEnhancement.brightness).toBeGreaterThan(100);
    expect(result.motionScenes).toHaveLength(0);

    const listed = service.listJobs();
    expect(listed).toHaveLength(1);
    expect(listed[0]?.jobId).toBe(result.jobId);
    expect(service.getJob(result.jobId)?.jobId).toBe(result.jobId);
  });

  it("generates timed motion scenes for ANIMATE_ART and CREATE_VIDEO objectives", async () => {
    const service = createTestService();

    const animateRes = await service.produce({
      objectiveId: "ANIMATE_ART",
      directionId: "MICRO_DRAMA_PRODUCT_STORY",
      materialKind: "EXISTING_AD_OR_DESIGN",
      targetAudienceId: "GENZ_MILLENNIAL",
      productOrBrandName: "Volt Pulse",
      offerOrHeadlineHint: "Energia pura sem açúcar",
      userIntentPrompt: "Animar cartaz promocional para Reels",
      targetAspectRatios: ["9:16"],
      qualityTier: "STANDARD",
      revisionPreset: "BALANCED",
      hasReferenceAsset: true
    });

    expect(animateRes.motionScenes.length).toBeGreaterThanOrEqual(3);
    expect(animateRes.motionScenes[0]?.durationSeconds).toBeGreaterThan(0);

    const videoRes = await service.produce({
      objectiveId: "CREATE_VIDEO",
      directionId: "CINEMATIC_PRODUCT_FILM",
      materialKind: "PRODUCT_PHOTO",
      targetAudienceId: "ECOMMERCE_SHOPPERS",
      productOrBrandName: "AeroStride Pro",
      offerOrHeadlineHint: "Edição Limitada",
      userIntentPrompt: "Vídeo de produto cinematográfico",
      targetAspectRatios: ["16:9"],
      qualityTier: "PREMIUM",
      revisionPreset: "HIGH_CONTRAST",
      hasReferenceAsset: false
    });

    expect(videoRes.motionScenes.length).toBeGreaterThanOrEqual(3);
    expect(videoRes.recommendedEnhancement.layoutStyle).toBe("STUDIO");
  });

  it("caps stored session history cleanly at 50 jobs", async () => {
    const service = createTestService();
    for (let i = 0; i < 55; i++) {
      await service.produce({
        objectiveId: "IMPROVE_IMAGE",
        directionId: "ARTISTIC_GRAPHIC_DESIGN",
        materialKind: "PRODUCT_PHOTO",
        targetAudienceId: "BROAD_LIFESTYLE",
        productOrBrandName: `Produto ${i}`,
        offerOrHeadlineHint: "",
        userIntentPrompt: "Melhorar iluminação",
        targetAspectRatios: ["1:1"],
        qualityTier: "STANDARD",
        revisionPreset: "BALANCED",
        hasReferenceAsset: false
      });
    }

    const list = service.listJobs();
    expect(list).toHaveLength(50);
    expect(list[0]?.title).toContain("Produto 54");
  });
});
