import { createHash } from "node:crypto";
import sharp from "sharp";
import type { z } from "zod";
import {
  type ArtDirectionBrief,
  ArtDirectionBriefSchema,
  type AspectRatio,
  type VisualAnalysisProfile,
  VisualAnalysisProfileSchema
} from "@artforge/shared";
import {
  type AnalyzeSourceAssetInput,
  type ArtDirectionProvider,
  type EvaluateDeliverableRequest,
  type GenerateImageRequest,
  type GenerateVideoClipRequest,
  type GeneratedImagePayload,
  type GeneratedVideoClipPayload,
  type IdentityZoneDetection,
  type ImageEditingProvider,
  type ImageGenerationProvider,
  type MaskedSceneEditRequest,
  type ProviderExecutionContext,
  type ProviderPortBundle,
  type ProviderResult,
  type ProviderUsageMetrics,
  ProviderSchemaValidationError,
  type QualityEvaluationOutput,
  type QualityEvaluationProvider,
  type ReasoningProvider,
  type SegmentSubjectOutput,
  type SegmentSubjectRequest,
  type SpeechSynthesisProvider,
  type StructuredReasoningRequest,
  type SynthesizeArtDirectionInput,
  type SynthesizeSpeechPayload,
  type SynthesizeSpeechRequest,
  type UpscaleImageRequest,
  type VideoGenerationProvider,
  type VisionProvider
} from "../interfaces/index.js";

function sha256Hex(parts: readonly (string | Buffer)[]): string {
  const hash = createHash("sha256");
  for (const part of parts) {
    hash.update(part);
  }
  return hash.digest("hex");
}

function offlineUsage(params: {
  modelId: string;
  inputTokens?: number;
  outputTokens?: number;
  imagesGeneratedCount?: number;
  outputResolutionTier?: "1K" | "2K" | "4K" | "8K";
  videoSecondsGenerated?: number;
  audioCharactersSynthesized?: number;
  requestIdSeed: string;
}): ProviderUsageMetrics {
  return {
    providerName: "offline-deterministic-fixture",
    modelId: params.modelId,
    apiSurface: "OFFLINE_FIXTURE",
    authMode: "OFFLINE_NONE",
    isSyntheticTestFixture: true,
    inputTokens: params.inputTokens,
    outputTokens: params.outputTokens,
    imagesGeneratedCount: params.imagesGeneratedCount,
    outputResolutionTier: params.outputResolutionTier,
    videoSecondsGenerated: params.videoSecondsGenerated,
    audioCharactersSynthesized: params.audioCharactersSynthesized,
    latencyMs: 1,
    measuredOrEstimatedCostUsd: 0,
    providerRequestId: `offline_${params.requestIdSeed.slice(0, 16)}`
  };
}

function dimensionsForAspectRatio(
  aspectRatio: AspectRatio | "16:9" | "9:16" | "1:1"
): { width: number; height: number } {
  switch (aspectRatio) {
    case "1:1":
      return { width: 512, height: 512 };
    case "4:5":
      return { width: 512, height: 640 };
    case "9:16":
      return { width: 360, height: 640 };
    case "16:9":
      return { width: 640, height: 360 };
    case "2:3":
      return { width: 512, height: 768 };
  }
}

async function createSolidPng(params: {
  width: number;
  height: number;
  r: number;
  g: number;
  b: number;
  alpha: number;
}): Promise<Buffer> {
  return sharp({
    create: {
      width: params.width,
      height: params.height,
      channels: 4,
      background: {
        r: params.r,
        g: params.g,
        b: params.b,
        alpha: params.alpha
      }
    }
  })
    .png()
    .toBuffer();
}

function createMinimalWavBuffer(durationSeconds: number): Buffer {
  const sampleRate = 8000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const numSamples = Math.max(800, Math.round(durationSeconds * sampleRate));
  const dataSize = numSamples * numChannels * (bitsPerSample / 8);
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0, "ascii");
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8, "ascii");
  buffer.write("fmt ", 12, "ascii");
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * (bitsPerSample / 8), 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write("data", 36, "ascii");
  buffer.writeUInt32LE(dataSize, 40);

  return buffer;
}

function createMinimalMp4Buffer(seedHex: string): Buffer {
  // Valid ISO BMFF ftyp header ('ftypisom') + deterministic metadata box ('free')
  const ftyp = Buffer.from([
    0x00, 0x00, 0x00, 0x18, // box size 24
    0x66, 0x74, 0x79, 0x70, // 'ftyp'
    0x69, 0x73, 0x6f, 0x6d, // 'isom'
    0x00, 0x00, 0x02, 0x00, // minor version
    0x69, 0x73, 0x6f, 0x6d, // compatible brand 'isom'
    0x6d, 0x70, 0x34, 0x31  // compatible brand 'mp41'
  ]);
  const payload = Buffer.from(`ARTFORGE_OFFLINE_FIXTURE:${seedHex}`, "utf8");
  const freeBox = Buffer.alloc(8 + payload.byteLength);
  freeBox.writeUInt32BE(freeBox.byteLength, 0);
  freeBox.write("free", 4, "ascii");
  payload.copy(freeBox, 8);
  return Buffer.concat([ftyp, freeBox]);
}

function instantiateDeterministicFromZodSchema(
  schema: z.ZodType,
  seedHex: string,
  depth = 0
): unknown {
  if (depth > 8) {
    return null;
  }

  const def = (
    schema as unknown as {
      _zod?: { def?: Record<string, unknown> };
      def?: Record<string, unknown>;
    }
  )._zod?.def ??
    (schema as unknown as { def?: Record<string, unknown> }).def;

  if (!def || typeof def.type !== "string") {
    return `fixture_${seedHex.slice(0, 8)}`;
  }

  switch (def.type) {
    case "string":
      return `fixture_${seedHex.slice(0, 8)}`;
    case "number": {
      const checks = (def.checks as Array<Record<string, unknown>> | undefined) ?? [];
      let minVal = 1;
      for (const chk of checks) {
        const innerDef = (chk as { _zod?: { def?: Record<string, unknown> } })._zod?.def;
        if (innerDef?.check === "greater_than" && typeof innerDef.value === "number") {
          minVal = Math.max(minVal, Math.ceil(innerDef.value));
        }
      }
      return minVal;
    }
    case "boolean":
      return true;
    case "literal": {
      const values = def.values as unknown[] | undefined;
      return values?.[0] ?? def.value;
    }
    case "enum": {
      const entries = def.entries as Record<string, string> | undefined;
      const vals = entries ? Object.values(entries) : [];
      return vals[0] ?? "DEFAULT";
    }
    case "optional":
    case "default":
    case "nullable":
      return instantiateDeterministicFromZodSchema(
        def.innerType as z.ZodType,
        seedHex,
        depth + 1
      );
    case "array":
      return [
        instantiateDeterministicFromZodSchema(
          def.element as z.ZodType,
          seedHex,
          depth + 1
        )
      ];
    case "object": {
      const shape = def.shape as Record<string, z.ZodType> | undefined;
      const out: Record<string, unknown> = {};
      if (shape) {
        for (const [k, fieldSchema] of Object.entries(shape)) {
          out[k] = instantiateDeterministicFromZodSchema(
            fieldSchema,
            seedHex,
            depth + 1
          );
        }
      }
      return out;
    }
    case "record":
      return { sampleKey: "sampleValue" };
    case "union": {
      const options = def.options as z.ZodType[] | undefined;
      if (options && options.length > 0 && options[0]) {
        return instantiateDeterministicFromZodSchema(
          options[0],
          seedHex,
          depth + 1
        );
      }
      return null;
    }
    default:
      return null;
  }
}

export class DeterministicVisionAdapter implements VisionProvider {
  public readonly providerId = "offline-deterministic-vision-v1";

  public async analyzeSourceAsset(
    input: AnalyzeSourceAssetInput,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<VisualAnalysisProfile>> {
    const sourceAssetHash = sha256Hex([input.imageBuffer]);
    const analysisSeed = sha256Hex([sourceAssetHash, ctx.directionId]);
    const brandHint = input.userBrandHint?.trim() || "STUDIO PRODUCT";

    const profile = VisualAnalysisProfileSchema.parse({
      analysisId: `ana_det_${analysisSeed.slice(0, 12)}`,
      sourceAssetHash,
      inputCategory: "RAW_PRODUCT_PHOTO",
      subject: {
        primarySubjectLabel: `${brandHint} hero product`,
        productIndustry: "Consumer Packaged Goods",
        boundingBox: { ymin: 150, xmin: 250, ymax: 850, xmax: 750 },
        criticalIdentityZones: [
          {
            label: "Primary brand label zone",
            box: { ymin: 380, xmin: 340, ymax: 620, xmax: 660 },
            transcribedText: brandHint
          }
        ],
        materialProperties: ["MATTE_PLASTIC"],
        transparencyLevel: "OPAQUE"
      },
      cameraAndLighting: {
        cameraElevationDegrees: 5,
        estimatedFocalLengthMm: 85,
        horizonRatioY: 0.7,
        keyLightDirection: "TOP_LEFT",
        colorTemperatureKelvinEstimate: 5200,
        contactSurfacePresent: true
      },
      diagnosedDefects: [
        {
          code: "CLUTTERED_BACKGROUND",
          severity: "MEDIUM",
          remediationHint:
            "Replace raw tabletop background with calm studio surface."
        }
      ],
      extractedPalette: {
        dominantHex: "#182430",
        secondaryHex: "#C9A66B",
        accentHex: "#F4EFE6"
      }
    });

    return {
      data: profile,
      usage: offlineUsage({
        modelId: this.providerId,
        inputTokens: 0,
        outputTokens: 0,
        requestIdSeed: analysisSeed
      })
    };
  }

  public async detectIdentityZones(
    input: { readonly imageBuffer: Buffer; readonly mimeType: string },
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<IdentityZoneDetection[]>> {
    const seed = sha256Hex([input.imageBuffer, ctx.jobId]);
    return {
      data: [
        {
          label: "Primary brand label zone",
          box: { ymin: 380, xmin: 340, ymax: 620, xmax: 660 }
        }
      ],
      usage: offlineUsage({
        modelId: this.providerId,
        inputTokens: 0,
        outputTokens: 0,
        requestIdSeed: seed
      })
    };
  }
}

export class DeterministicReasoningAdapter implements ReasoningProvider {
  public readonly providerId = "offline-deterministic-reasoning-v1";
  private readonly fixtures = new Map<string, unknown>();

  public registerFixture(cacheKey: string, value: unknown): void {
    this.fixtures.set(cacheKey, value);
  }

  public async generateStructured<TSchema extends z.ZodType>(
    req: StructuredReasoningRequest<TSchema>,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<z.infer<TSchema>>> {
    const seed = sha256Hex([
      req.systemInstruction,
      JSON.stringify(req.promptPayload),
      ctx.jobId,
      ctx.directionId
    ]);

    const candidate =
      req.cacheKey && this.fixtures.has(req.cacheKey)
        ? this.fixtures.get(req.cacheKey)
        : instantiateDeterministicFromZodSchema(req.outputSchema, seed);

    const parsed = req.outputSchema.safeParse(candidate);
    if (!parsed.success) {
      throw new ProviderSchemaValidationError({
        providerName: "offline-deterministic-fixture",
        modelId: this.providerId,
        message: "Deterministic reasoning fixture failed outputSchema validation.",
        issues: parsed.error.issues.map(
          (i) => `${i.path.join(".") || "(root)"}: ${i.message}`
        )
      });
    }

    return {
      data: parsed.data,
      usage: offlineUsage({
        modelId: this.providerId,
        inputTokens: 0,
        outputTokens: 0,
        requestIdSeed: seed
      })
    };
  }
}

export class DeterministicArtDirectionAdapter implements ArtDirectionProvider {
  public readonly providerId = "offline-deterministic-art-direction-v1";

  public async synthesizeBrief(
    input: SynthesizeArtDirectionInput,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<ArtDirectionBrief>> {
    const seed = sha256Hex([
      input.visualAnalysis.sourceAssetHash,
      ctx.directionId,
      input.targetAspectRatio
    ]);

    const primaryBg = input.brandKit?.paletteHex?.[0] ?? "#121316";
    const accentHex = input.brandKit?.paletteHex?.[1] ?? "#C9A66B";

    const brief = ArtDirectionBriefSchema.parse({
      briefId: `brief_det_${seed.slice(0, 12)}`,
      jobId: ctx.jobId,
      directionId: ctx.directionId,
      creativeConceptTitle: `Studio Concept (${ctx.directionId})`,
      visualThesis: `Deterministic offline studio brief for ${input.visualAnalysis.subject.primarySubjectLabel}.`,
      environmentDesign: {
        settingDescription: "Calm architectural basalt plinth with subtle shadow falloff",
        depthOfField: "MEDIUM_COMMERCIAL",
        atmosphericElements: ["soft studio rim haze"]
      },
      lightingRig: {
        keyLightSpec: "Soft top-left key light aligned with product highlight",
        fillRatio: "1:3 negative fill",
        rimLightSpec: "Warm edge rim light",
        shadowSharpness: "MEDIUM_DIRECTIONAL",
        colorGradeLutMood: "Balanced neutral commercial"
      },
      colorSystem: {
        backgroundPrimaryHex: primaryBg,
        backgroundSecondaryHex: "#23262E",
        headlineTextHex: "#F5F0E6",
        bodyTextHex: "#D7D2C8",
        ctaFillHex: accentHex,
        ctaTextHex: "#121316",
        accentGraphicHex: accentHex
      },
      typographySystem: {
        displayFontFamily: "Plus Jakarta Sans",
        bodyFontFamily: "Inter",
        typographicMood: "SWISS_CORPORATE",
        letterSpacingPreset: "NORMAL"
      },
      negativeConstraints: [
        "Never occlude critical product identity zones",
        "Zero raster text inside synthesized background plates"
      ]
    });

    return {
      data: brief,
      usage: offlineUsage({
        modelId: this.providerId,
        inputTokens: 0,
        outputTokens: 0,
        requestIdSeed: seed
      })
    };
  }
}

export class DeterministicImageGenerationAdapter
  implements ImageGenerationProvider
{
  public readonly providerId = "offline-deterministic-image-gen-v1";
  public readonly maxReferenceImages = 14;

  public async generateImage(
    req: GenerateImageRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>> {
    const seed = sha256Hex([
      req.prompt,
      req.aspectRatio,
      req.resolution,
      ctx.jobId
    ]);
    const dims = dimensionsForAspectRatio(req.aspectRatio);
    const r = parseInt(seed.slice(0, 2), 16);
    const g = parseInt(seed.slice(2, 4), 16);
    const b = parseInt(seed.slice(4, 6), 16);
    const alpha = req.backgroundMode === "transparent" ? 0 : 1;

    const imageBuffer = await createSolidPng({
      width: dims.width,
      height: dims.height,
      r,
      g,
      b,
      alpha
    });

    const svgSource =
      req.outputFormat === "image/svg+xml"
        ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dims.width} ${dims.height}"><rect width="${dims.width}" height="${dims.height}" fill="#${seed.slice(0, 6)}"/></svg>`
        : undefined;

    return {
      data: {
        imageBuffer,
        mimeType: "image/png",
        svgSource,
        width: dims.width,
        height: dims.height,
        synthIdWatermarked: false
      },
      usage: offlineUsage({
        modelId: this.providerId,
        imagesGeneratedCount: 1,
        outputResolutionTier: req.resolution,
        requestIdSeed: seed
      })
    };
  }
}

export class DeterministicImageEditingAdapter implements ImageEditingProvider {
  public readonly providerId = "offline-deterministic-image-edit-v1";

  public async segmentSubject(
    req: SegmentSubjectRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<SegmentSubjectOutput>> {
    const seed = sha256Hex([
      req.sourceImageBuffer,
      req.targetSubjectDescription,
      ctx.jobId
    ]);

    const meta = await sharp(req.sourceImageBuffer).metadata();
    const width = meta.width ?? 512;
    const height = meta.height ?? 512;

    const isolatedRgbaPng = await sharp(req.sourceImageBuffer)
      .ensureAlpha()
      .png()
      .toBuffer();

    const binaryMaskPng = await createSolidPng({
      width,
      height,
      r: 255,
      g: 255,
      b: 255,
      alpha: 1
    });

    return {
      data: { isolatedRgbaPng, binaryMaskPng },
      usage: offlineUsage({
        modelId: this.providerId,
        imagesGeneratedCount: 1,
        outputResolutionTier: "1K",
        requestIdSeed: seed
      })
    };
  }

  public async editWithProtectionMask(
    req: MaskedSceneEditRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>> {
    const seed = sha256Hex([
      req.canvasImageBuffer,
      req.binaryProtectionMaskPng,
      req.editPrompt,
      ctx.jobId
    ]);

    const meta = await sharp(req.canvasImageBuffer).metadata();
    const width = meta.width ?? 512;
    const height = meta.height ?? 512;
    const imageBuffer = await createSolidPng({
      width,
      height,
      r: 36,
      g: 48,
      b: 60,
      alpha: 1
    });

    return {
      data: {
        imageBuffer,
        mimeType: "image/png",
        width,
        height,
        synthIdWatermarked: false
      },
      usage: offlineUsage({
        modelId: this.providerId,
        imagesGeneratedCount: 1,
        outputResolutionTier: req.resolution,
        requestIdSeed: seed
      })
    };
  }

  public async upscaleImage(
    req: UpscaleImageRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>> {
    const seed = sha256Hex([
      req.imageBuffer,
      req.targetResolution,
      ctx.jobId
    ]);
    const meta = await sharp(req.imageBuffer).metadata();
    const width = meta.width ?? 512;
    const height = meta.height ?? 512;
    const imageBuffer = await sharp(req.imageBuffer).png().toBuffer();

    return {
      data: {
        imageBuffer,
        mimeType: "image/png",
        width,
        height,
        synthIdWatermarked: false
      },
      usage: offlineUsage({
        modelId: this.providerId,
        imagesGeneratedCount: 1,
        outputResolutionTier: req.targetResolution,
        requestIdSeed: seed
      })
    };
  }
}

export class DeterministicVideoGenerationAdapter
  implements VideoGenerationProvider
{
  public readonly providerId = "offline-deterministic-video-v1";
  public readonly maxClipDurationSeconds = 15;

  public async generateClip(
    req: GenerateVideoClipRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedVideoClipPayload>> {
    const clampedDuration = Math.min(
      Math.max(1, req.durationSeconds),
      this.maxClipDurationSeconds
    );
    const seed = sha256Hex([
      req.prompt,
      req.startKeyframePng,
      req.cameraMotionDirective,
      ctx.jobId
    ]);
    const dims = dimensionsForAspectRatio(req.aspectRatio);
    const videoBuffer = createMinimalMp4Buffer(seed);

    return {
      data: {
        videoBuffer,
        mimeType: "video/mp4",
        durationSeconds: clampedDuration,
        width: dims.width,
        height: dims.height,
        hasAudioTrack: req.generateNativeAudio
      },
      usage: offlineUsage({
        modelId: this.providerId,
        videoSecondsGenerated: clampedDuration,
        requestIdSeed: seed
      })
    };
  }
}

export class DeterministicQualityEvaluationAdapter
  implements QualityEvaluationProvider
{
  public readonly providerId = "offline-deterministic-qc-v1";

  public async evaluateDeliverable(
    req: EvaluateDeliverableRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<QualityEvaluationOutput>> {
    const seed = sha256Hex([
      req.originalSourceImage.buffer,
      req.candidateDeliverable.buffer,
      req.blueprint.blueprintId,
      ctx.jobId
    ]);

    const contrastOk =
      (req.deterministicPreChecks.minMeasuredContrastRatio ?? 7.0) >= 4.5;
    const dimsOk = req.deterministicPreChecks.dimensionsMatchSpec;
    const passed = contrastOk && dimsOk;

    return {
      data: {
        attemptNumber: 1,
        overallScore: passed ? 0.94 : 0.72,
        verdict: passed ? "PASS" : "AUTO_REPAIR",
        dimensions: [
          {
            dimension: "PRODUCT_FIDELITY",
            score: 0.96,
            calibratedThreshold: 0.85,
            passed: true,
            metricsDetail: {
              maskedSsim: req.deterministicPreChecks.maskedProductSsim ?? 0.98
            },
            findings: ["Deterministic offline product pixel preservation check passed."]
          },
          {
            dimension: "TYPOGRAPHY_AND_CONTRAST",
            score: contrastOk ? 0.95 : 0.65,
            calibratedThreshold: 0.85,
            passed: contrastOk,
            metricsDetail: {
              wcagContrastRatio:
                req.deterministicPreChecks.minMeasuredContrastRatio ?? 7.0
            },
            findings: [
              contrastOk
                ? "WCAG contrast threshold satisfied."
                : "Contrast fell below 4.5:1."
            ]
          }
        ],
        repairDirectives: passed
          ? []
          : [
              {
                targetStage: "COMPOSING_GRAPHICS",
                reasonCode: "CONTRAST_BELOW_THRESHOLD",
                parameterAdjustments: { enableOpticalScrim: true }
              }
            ]
      },
      usage: offlineUsage({
        modelId: this.providerId,
        inputTokens: 0,
        outputTokens: 0,
        requestIdSeed: seed
      })
    };
  }
}

export class DeterministicSpeechSynthesisAdapter
  implements SpeechSynthesisProvider
{
  public readonly providerId = "offline-deterministic-tts-v1";

  public async synthesizeSpeech(
    req: SynthesizeSpeechRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<SynthesizeSpeechPayload>> {
    const seed = sha256Hex([
      req.text,
      req.voicePresetId,
      req.languageCode,
      ctx.jobId
    ]);
    const words = req.text.trim().split(/\s+/).filter(Boolean).length;
    const durationSeconds = Math.max(0.5, Number((words / 2.2).toFixed(2)));
    const audioBuffer = createMinimalWavBuffer(durationSeconds);

    return {
      data: {
        audioBuffer,
        mimeType: "audio/wav",
        durationSeconds
      },
      usage: offlineUsage({
        modelId: this.providerId,
        audioCharactersSynthesized: req.text.length,
        requestIdSeed: seed
      })
    };
  }
}

export function createDeterministicTestAdapters(): ProviderPortBundle & {
  readonly reasoningAdapter: DeterministicReasoningAdapter;
} {
  const reasoningAdapter = new DeterministicReasoningAdapter();
  return {
    vision: new DeterministicVisionAdapter(),
    reasoning: reasoningAdapter,
    artDirection: new DeterministicArtDirectionAdapter(),
    imageGeneration: new DeterministicImageGenerationAdapter(),
    imageEditing: new DeterministicImageEditingAdapter(),
    videoGeneration: new DeterministicVideoGenerationAdapter(),
    qualityEvaluation: new DeterministicQualityEvaluationAdapter(),
    speechSynthesis: new DeterministicSpeechSynthesisAdapter(),
    reasoningAdapter
  };
}
