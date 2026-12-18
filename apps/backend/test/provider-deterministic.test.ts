import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ArtDirectionBriefSchema,
  DesignBlueprintSchema,
  QualityReportSchema,
  VisualAnalysisProfileSchema
} from "@artforge/shared";
import {
  createDeterministicTestAdapters,
  type ProviderExecutionContext
} from "../src/index.js";

const OFFLINE_CTX: ProviderExecutionContext = {
  jobId: "job_det_01",
  userId: "user_det_01",
  directionId: "CINEMATIC_PRODUCT_FILM",
  stageName: "Phase2DeterministicTest",
  runtimeMode: "offline_deterministic",
  qualityTier: "STANDARD",
  timeoutMs: 10_000,
  idempotencyKey: "idem_det_01"
};

async function createSamplePng(): Promise<Buffer> {
  return sharp({
    create: {
      width: 512,
      height: 512,
      channels: 4,
      background: { r: 22, g: 34, b: 46, alpha: 1 }
    }
  })
    .png()
    .toBuffer();
}

describe("Phase 2 — Deterministic Offline Test Adapters", () => {
  it("executes all 7 core provider ports + optional TTS offline with reproducible schema-valid outputs", async () => {
    const adapters = createDeterministicTestAdapters();
    const samplePng = await createSamplePng();

    // 1. VisionProvider
    const visionResA = await adapters.vision.analyzeSourceAsset(
      {
        imageBuffer: samplePng,
        mimeType: "image/png",
        width: 512,
        height: 512,
        userBrandHint: "LUMEN"
      },
      OFFLINE_CTX
    );
    const visionResB = await adapters.vision.analyzeSourceAsset(
      {
        imageBuffer: samplePng,
        mimeType: "image/png",
        width: 512,
        height: 512,
        userBrandHint: "LUMEN"
      },
      OFFLINE_CTX
    );
    expect(VisualAnalysisProfileSchema.parse(visionResA.data)).toEqual(
      visionResB.data
    );
    expect(visionResA.usage.isSyntheticTestFixture).toBe(true);
    expect(visionResA.usage.apiSurface).toBe("OFFLINE_FIXTURE");
    expect(visionResA.usage.authMode).toBe("OFFLINE_NONE");

    const zonesRes = await adapters.vision.detectIdentityZones(
      { imageBuffer: samplePng, mimeType: "image/png" },
      OFFLINE_CTX
    );
    expect(zonesRes.data.length).toBeGreaterThanOrEqual(1);

    // 2. ReasoningProvider (generic Zod schema + registered fixture)
    const HookSchema = z.object({
      headline: z.string().min(1),
      ctaLabel: z.string().min(1),
      maxChars: z.number().positive()
    });
    const reasoningRes = await adapters.reasoning.generateStructured(
      {
        systemInstruction: "Generate concise hook",
        promptPayload: { product: "Lumen" },
        outputSchema: HookSchema
      },
      OFFLINE_CTX
    );
    expect(HookSchema.parse(reasoningRes.data).headline.length).toBeGreaterThan(
      0
    );

    // 3. ArtDirectionProvider
    const briefRes = await adapters.artDirection.synthesizeBrief(
      {
        sourceImage: { buffer: samplePng, mimeType: "image/png" },
        visualAnalysis: visionResA.data,
        directionKnowledgeCanon: "Cinematic Tabletop Canon",
        directionRules: { maxShots: 3 },
        brandKit: { brandName: "Lumen", paletteHex: ["#101214", "#D4AF37"] },
        targetAspectRatio: "16:9"
      },
      OFFLINE_CTX
    );
    const parsedBrief = ArtDirectionBriefSchema.parse(briefRes.data);
    expect(parsedBrief.colorSystem.backgroundPrimaryHex).toBe("#101214");

    // 4. ImageGenerationProvider
    const genImgRes = await adapters.imageGeneration.generateImage(
      {
        prompt: "Minimalist wet basalt studio plinth",
        aspectRatio: "4:5",
        resolution: "2K",
        backgroundMode: "opaque",
        outputFormat: "image/svg+xml"
      },
      OFFLINE_CTX
    );
    expect(genImgRes.data.synthIdWatermarked).toBe(false);
    expect(genImgRes.data.svgSource).toContain("<svg");
    const genMeta = await sharp(genImgRes.data.imageBuffer).metadata();
    expect(genMeta.format).toBe("png");
    expect(genMeta.width).toBe(512);
    expect(genMeta.height).toBe(640);

    // 5. ImageEditingProvider
    const segRes = await adapters.imageEditing.segmentSubject(
      {
        sourceImageBuffer: samplePng,
        mimeType: "image/png",
        targetSubjectDescription: "Serum bottle"
      },
      OFFLINE_CTX
    );
    const editRes = await adapters.imageEditing.editWithProtectionMask(
      {
        canvasImageBuffer: samplePng,
        binaryProtectionMaskPng: segRes.data.binaryMaskPng,
        editPrompt: "Add soft rim glow",
        resolution: "4K"
      },
      OFFLINE_CTX
    );
    const upRes = await adapters.imageEditing.upscaleImage(
      { imageBuffer: editRes.data.imageBuffer, targetResolution: "8K" },
      OFFLINE_CTX
    );
    expect(upRes.usage.outputResolutionTier).toBe("8K");

    // 6. VideoGenerationProvider
    const vidRes = await adapters.videoGeneration.generateClip(
      {
        prompt: "Slow dolly push-in on serum bottle",
        startKeyframePng: samplePng,
        durationSeconds: 6,
        aspectRatio: "16:9",
        cameraMotionDirective: "SLOW_DOLLY_IN",
        generateNativeAudio: false
      },
      OFFLINE_CTX
    );
    expect(vidRes.data.mimeType).toBe("video/mp4");
    expect(vidRes.data.videoBuffer.subarray(4, 12).toString("ascii")).toBe(
      "ftypisom"
    );

    // 7. QualityEvaluationProvider
    const sampleBlueprint = DesignBlueprintSchema.parse({
      blueprintId: "bp_01",
      jobId: OFFLINE_CTX.jobId,
      variationKey: "master",
      aspectRatio: "16:9",
      canvasWidthPx: 1920,
      canvasHeightPx: 1080,
      gridArchetype: "HERO_CENTER_PEDESTAL",
      productPlacement: {
        targetBounds: { x: 0.3, y: 0.2, width: 0.4, height: 0.6 },
        rotationDegrees: 0,
        scaleFactor: 1,
        preserveOriginalPixels: true,
        contactShadowSpec: { opacity: 0.5, blurRadiusPx: 24, offsetYPx: 12 }
      },
      negativeSpaceSafeZones: [{ x: 0.05, y: 0.05, width: 0.3, height: 0.2 }],
      textElements: [],
      vectorAccents: []
    });

    const qcRes = await adapters.qualityEvaluation.evaluateDeliverable(
      {
        originalSourceImage: { buffer: samplePng, mimeType: "image/png" },
        candidateDeliverable: {
          buffer: editRes.data.imageBuffer,
          mimeType: "image/png"
        },
        blueprint: sampleBlueprint,
        artDirectionBrief: parsedBrief,
        directionRubricPrompt: "Audit product fidelity and contrast",
        deterministicPreChecks: {
          maskedProductSsim: 0.99,
          minMeasuredContrastRatio: 7.2,
          dimensionsMatchSpec: true
        }
      },
      OFFLINE_CTX
    );

    const fullReport = QualityReportSchema.parse({
      reportId: "rep_01",
      jobId: OFFLINE_CTX.jobId,
      createdAt: "2026-12-17T21:00:00.000Z",
      ...qcRes.data
    });
    expect(fullReport.verdict).toBe("PASS");

    // 8. Optional SpeechSynthesisProvider
    const ttsRes = await adapters.speechSynthesis!.synthesizeSpeech(
      {
        text: "Discover calm luminous skin.",
        voicePresetId: "StudioNarrator",
        languageCode: "en-US"
      },
      OFFLINE_CTX
    );
    expect(ttsRes.data.mimeType).toBe("audio/wav");
    expect(ttsRes.data.audioBuffer.subarray(0, 4).toString("ascii")).toBe(
      "RIFF"
    );
    expect(ttsRes.data.audioBuffer.subarray(8, 12).toString("ascii")).toBe(
      "WAVE"
    );
  });
});
