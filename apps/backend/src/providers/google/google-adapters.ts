import { z } from "zod";
import {
  type ArtDirectionBrief,
  ArtDirectionBriefSchema,
  type AspectRatio,
  type UsageProviderName,
  type VisualAnalysisProfile,
  VisualAnalysisProfileSchema
} from "@artforge/shared";
import type { RuntimeConfig } from "../../config/runtime-config.js";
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
  ProviderError,
  type ProviderExecutionContext,
  ProviderModelAccessError,
  type ProviderPortBundle,
  ProviderRateLimitError,
  type ProviderResult,
  ProviderSafetyBlockedError,
  ProviderSchemaValidationError,
  ProviderTransientError,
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
import type {
  GoogleGenAiClientFactory,
  GoogleGenerateContentResponseLike,
  GoogleInteractionResponseLike,
  GoogleSdkClient
} from "./credential-resolver.js";

function extractHttpStatus(err: unknown): number | undefined {
  if (!err || typeof err !== "object") {
    return undefined;
  }
  const candidate = err as { status?: unknown; statusCode?: unknown };
  if (typeof candidate.status === "number") {
    return candidate.status;
  }
  if (typeof candidate.statusCode === "number") {
    return candidate.statusCode;
  }
  return undefined;
}

export function classifyGoogleProviderError(
  err: unknown,
  providerName: UsageProviderName,
  modelId: string
): ProviderError {
  if (err instanceof ProviderError) {
    return err;
  }

  const message =
    err instanceof Error ? err.message : "Unknown Google provider failure";
  const status = extractHttpStatus(err);

  if (
    status === 429 ||
    /429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(message)
  ) {
    return new ProviderRateLimitError({
      providerName,
      modelId,
      message,
      cause: err
    });
  }

  if (
    status === 401 ||
    status === 403 ||
    status === 404 ||
    /PERMISSION_DENIED|UNAUTHENTICATED|NOT_FOUND|access denied|not eligible/i.test(
      message
    )
  ) {
    const httpStatus =
      status === 401 || status === 403 || status === 404 ? status : 403;
    return new ProviderModelAccessError({
      providerName,
      modelId,
      httpStatus,
      message,
      cause: err
    });
  }

  if (/SAFETY|PROHIBITED_CONTENT|BLOCKED/i.test(message)) {
    return new ProviderSafetyBlockedError({
      providerName,
      modelId,
      message,
      cause: err
    });
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /UNAVAILABLE|DEADLINE_EXCEEDED|timeout|503|502|504/i.test(message)
  ) {
    const httpStatus =
      status === 500 || status === 502 || status === 503 || status === 504
        ? status
        : 503;
    return new ProviderTransientError({
      providerName,
      modelId,
      httpStatus,
      message,
      cause: err
    });
  }

  return new ProviderError({
    code: "INTERNAL_ERROR",
    providerName,
    modelId,
    retryable: false,
    httpStatus: status,
    message,
    cause: err
  });
}

function extractGenerateContentText(
  response: GoogleGenerateContentResponseLike,
  providerName: UsageProviderName,
  modelId: string
): string {
  const firstCandidate = response.candidates?.[0];
  if (
    firstCandidate?.finishReason &&
    /SAFETY|RECITATION|PROHIBITED_CONTENT|BLOCKLIST/i.test(
      firstCandidate.finishReason
    )
  ) {
    throw new ProviderSafetyBlockedError({
      providerName,
      modelId,
      message: `Google model halted response due to ${firstCandidate.finishReason}.`
    });
  }

  if (typeof response.text === "string" && response.text.trim().length > 0) {
    return response.text;
  }

  const partText = firstCandidate?.content?.parts
    ?.map((p) => p.text)
    .filter((t): t is string => typeof t === "string" && t.length > 0)
    .join("");

  if (partText && partText.trim().length > 0) {
    return partText;
  }

  throw new ProviderSchemaValidationError({
    providerName,
    modelId,
    message: "Google GenerateContent returned an empty text payload.",
    issues: ["response.text is empty"]
  });
}

function extractInlineMediaBuffer(
  response: GoogleGenerateContentResponseLike,
  expectedPrefix: string,
  providerName: UsageProviderName,
  modelId: string
): { buffer: Buffer; mimeType: string } {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  for (const part of parts) {
    if (
      part.inlineData?.data &&
      part.inlineData.mimeType?.startsWith(expectedPrefix)
    ) {
      return {
        buffer: Buffer.from(part.inlineData.data, "base64"),
        mimeType: part.inlineData.mimeType
      };
    }
  }

  throw new ProviderError({
    code: "INTERNAL_ERROR",
    providerName,
    modelId,
    retryable: false,
    message: `Google GenerateContent did not return inlineData matching "${expectedPrefix}".`
  });
}

function assertInteractionNotBlocked(
  interaction: GoogleInteractionResponseLike,
  providerName: UsageProviderName,
  modelId: string
): void {
  if (interaction.errors && interaction.errors.length > 0) {
    const joined = interaction.errors
      .map((e) => `${e.code ?? "ERROR"}: ${e.message ?? "unknown"}`)
      .join("; ");
    if (/SAFETY|PROHIBITED/i.test(joined)) {
      throw new ProviderSafetyBlockedError({
        providerName,
        modelId,
        message: joined
      });
    }
    if (/PERMISSION|ACCESS|NOT_FOUND/i.test(joined)) {
      throw new ProviderModelAccessError({
        providerName,
        modelId,
        message: joined
      });
    }
    throw new ProviderTransientError({
      providerName,
      modelId,
      message: joined
    });
  }
}

function parseJsonStrict(raw: string): unknown {
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(unfenced);
}

function dimensionsForAspectRatio(
  aspectRatio: AspectRatio | "16:9" | "9:16" | "1:1",
  resolution: "1K" | "2K" | "4K" | "8K" = "2K"
): { width: number; height: number } {
  const scale =
    resolution === "8K" ? 4 : resolution === "4K" ? 2 : resolution === "2K" ? 1 : 0.5;
  switch (aspectRatio) {
    case "1:1":
      return { width: Math.round(2048 * scale), height: Math.round(2048 * scale) };
    case "4:5":
      return { width: Math.round(1600 * scale), height: Math.round(2000 * scale) };
    case "9:16":
      return { width: Math.round(1080 * scale), height: Math.round(1920 * scale) };
    case "16:9":
      return { width: Math.round(1920 * scale), height: Math.round(1080 * scale) };
    case "2:3":
      return { width: Math.round(1400 * scale), height: Math.round(2100 * scale) };
  }
}

const IdentityZonesArraySchema = z.array(
  z.object({
    label: z.string().min(1),
    box: z
      .object({
        ymin: z.number().min(0).max(1000),
        xmin: z.number().min(0).max(1000),
        ymax: z.number().min(0).max(1000),
        xmax: z.number().min(0).max(1000)
      })
      .refine((b) => b.ymin < b.ymax && b.xmin < b.xmax)
  })
);

const QualityEvaluationOutputSchema = z.object({
  attemptNumber: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  overallScore: z.number().min(0).max(1),
  verdict: z.enum(["PASS", "AUTO_REPAIR", "FAIL"]),
  dimensions: z
    .array(
      z.object({
        dimension: z.enum([
          "PRODUCT_FIDELITY",
          "TYPOGRAPHY_AND_CONTRAST",
          "COMPOSITION_AND_SAFE_ZONES",
          "BRAND_COHERENCE",
          "STORY_AND_CONTINUITY",
          "TECHNICAL_OUTPUT_SPEC"
        ]),
        score: z.number().min(0).max(1),
        calibratedThreshold: z.number().min(0).max(1),
        passed: z.boolean(),
        metricsDetail: z.record(z.string(), z.number()).optional(),
        findings: z.array(z.string().min(1).max(400))
      })
    )
    .min(1),
  repairDirectives: z.array(
    z.object({
      targetStage: z.enum([
        "PRODUCING_MEDIA",
        "COMPOSING_GRAPHICS",
        "PRODUCING_VIDEO"
      ]),
      targetId: z.string().min(1).optional(),
      reasonCode: z.string().min(1).max(120),
      parameterAdjustments: z.record(z.string(), z.unknown())
    })
  )
});

async function generateAndValidateWithOneTurnRepair<TSchema extends z.ZodType>(params: {
  readonly client: GoogleSdkClient;
  readonly modelId: string;
  readonly providerName: UsageProviderName;
  readonly systemInstruction: string;
  readonly contents: unknown[];
  readonly outputSchema: TSchema;
  readonly temperature?: number;
}): Promise<{
  readonly data: z.infer<TSchema>;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cachedInputTokens: number;
  readonly responseId?: string;
}> {
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCachedTokens = 0;

  const callModel = async (
    requestContents: unknown[]
  ): Promise<GoogleGenerateContentResponseLike> => {
    try {
      const response = await params.client.models.generateContent({
        model: params.modelId,
        contents: requestContents,
        config: {
          systemInstruction: params.systemInstruction,
          responseMimeType: "application/json",
          temperature: params.temperature ?? 0.2
        }
      });
      totalInputTokens += response.usageMetadata?.promptTokenCount ?? 0;
      totalOutputTokens += response.usageMetadata?.candidatesTokenCount ?? 0;
      totalCachedTokens += response.usageMetadata?.cachedContentTokenCount ?? 0;
      return response;
    } catch (err) {
      throw classifyGoogleProviderError(
        err,
        params.providerName,
        params.modelId
      );
    }
  };

  const firstResp = await callModel(params.contents);
  const firstText = extractGenerateContentText(
    firstResp,
    params.providerName,
    params.modelId
  );

  let firstIssues: string[] = [];
  try {
    const parsedJson = parseJsonStrict(firstText);
    const validated = params.outputSchema.safeParse(parsedJson);
    if (validated.success) {
      return {
        data: validated.data,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        cachedInputTokens: totalCachedTokens,
        responseId: firstResp.responseId
      };
    }
    firstIssues = validated.error.issues.map(
      (i) => `${i.path.join(".") || "(root)"}: ${i.message}`
    );
  } catch (err) {
    firstIssues = [
      err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON"
    ];
  }

  // Strictly bounded 1-turn Zod JSON repair
  const repairPrompt = [
    "Your previous JSON response failed schema validation.",
    `Validation errors: ${firstIssues.join("; ")}`,
    "Return ONLY valid JSON matching the required schema. Do not include markdown fences."
  ].join("\n");

  const repairResp = await callModel([
    ...params.contents,
    { role: "model", parts: [{ text: firstText }] },
    { role: "user", parts: [{ text: repairPrompt }] }
  ]);
  const repairText = extractGenerateContentText(
    repairResp,
    params.providerName,
    params.modelId
  );

  let repairIssues: string[] = [];
  try {
    const parsedRepair = parseJsonStrict(repairText);
    const validatedRepair = params.outputSchema.safeParse(parsedRepair);
    if (validatedRepair.success) {
      return {
        data: validatedRepair.data,
        inputTokens: totalInputTokens,
        outputTokens: totalOutputTokens,
        cachedInputTokens: totalCachedTokens,
        responseId: repairResp.responseId
      };
    }
    repairIssues = validatedRepair.error.issues.map(
      (i) => `${i.path.join(".") || "(root)"}: ${i.message}`
    );
  } catch (err) {
    repairIssues = [
      err instanceof Error ? `Invalid JSON: ${err.message}` : "Invalid JSON"
    ];
  }

  throw new ProviderSchemaValidationError({
    providerName: params.providerName,
    modelId: params.modelId,
    message: `Google model "${params.modelId}" failed schema validation after 1 repair turn.`,
    issues: repairIssues
  });
}

/**
 * Implements Vision, Reasoning, ArtDirection, and QualityEvaluation via Google `GenerateContent` API.
 * Initial configurable candidate model: `gemini-4-hydrogen` (upgradable to `neon` / `carbon`).
 */
export class GoogleGeminiReasoningVisionAdapter
  implements
    VisionProvider,
    ReasoningProvider,
    ArtDirectionProvider,
    QualityEvaluationProvider
{
  public readonly providerId = "google-gemini-generate-content";
  private readonly clientFactory: GoogleGenAiClientFactory;

  constructor(clientFactory: GoogleGenAiClientFactory) {
    this.clientFactory = clientFactory;
  }

  public async analyzeSourceAsset(
    input: AnalyzeSourceAssetInput,
    _ctx: ProviderExecutionContext
  ): Promise<ProviderResult<VisualAnalysisProfile>> {
    const startMs = Date.now();
    const { client, binding } = await this.clientFactory.getClientForCapability(
      "reasoningVision"
    );

    const promptPayload = {
      width: input.width,
      height: input.height,
      userBrandHint: input.userBrandHint ?? null
    };

    const result = await generateAndValidateWithOneTurnRepair({
      client,
      modelId: binding.modelId,
      providerName: "google-gemini",
      systemInstruction:
        "Analyze the uploaded product/advertisement image and return a strict JSON VisualAnalysisProfile.",
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: input.mimeType,
                data: input.imageBuffer.toString("base64")
              }
            },
            { text: JSON.stringify(promptPayload) }
          ]
        }
      ],
      outputSchema: VisualAnalysisProfileSchema
    });

    return {
      data: result.data,
      usage: {
        providerName: "google-gemini",
        modelId: binding.modelId,
        apiSurface: "GENERATE_CONTENT",
        authMode: binding.authMode,
        isSyntheticTestFixture: false,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        cachedInputTokens: result.cachedInputTokens,
        latencyMs: Date.now() - startMs,
        measuredOrEstimatedCostUsd: 0,
        providerRequestId: result.responseId
      }
    };
  }

  public async detectIdentityZones(
    input: { readonly imageBuffer: Buffer; readonly mimeType: string },
    _ctx: ProviderExecutionContext
  ): Promise<ProviderResult<IdentityZoneDetection[]>> {
    const startMs = Date.now();
    const { client, binding } = await this.clientFactory.getClientForCapability(
      "reasoningVision"
    );

    const result = await generateAndValidateWithOneTurnRepair({
      client,
      modelId: binding.modelId,
      providerName: "google-gemini",
      systemInstruction:
        "Detect critical brand/logo/label identity bounding boxes (0..1000) and return a JSON array.",
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: input.mimeType,
                data: input.imageBuffer.toString("base64")
              }
            }
          ]
        }
      ],
      outputSchema: IdentityZonesArraySchema
    });

    return {
      data: result.data,
      usage: {
        providerName: "google-gemini",
        modelId: binding.modelId,
        apiSurface: "GENERATE_CONTENT",
        authMode: binding.authMode,
        isSyntheticTestFixture: false,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        cachedInputTokens: result.cachedInputTokens,
        latencyMs: Date.now() - startMs,
        measuredOrEstimatedCostUsd: 0,
        providerRequestId: result.responseId
      }
    };
  }

  public async generateStructured<TSchema extends z.ZodType>(
    req: StructuredReasoningRequest<TSchema>,
    _ctx: ProviderExecutionContext
  ): Promise<ProviderResult<z.infer<TSchema>>> {
    const startMs = Date.now();
    const { client, binding } = await this.clientFactory.getClientForCapability(
      "reasoningVision"
    );

    const parts: Array<Record<string, unknown>> = [
      { text: JSON.stringify(req.promptPayload) }
    ];
    for (const refImg of req.referenceImages ?? []) {
      parts.push({
        inlineData: {
          mimeType: refImg.mimeType,
          data: refImg.buffer.toString("base64")
        }
      });
    }

    const result = await generateAndValidateWithOneTurnRepair({
      client,
      modelId: binding.modelId,
      providerName: "google-gemini",
      systemInstruction: req.systemInstruction,
      contents: [{ role: "user", parts }],
      outputSchema: req.outputSchema,
      temperature: req.temperature
    });

    return {
      data: result.data,
      usage: {
        providerName: "google-gemini",
        modelId: binding.modelId,
        apiSurface: "GENERATE_CONTENT",
        authMode: binding.authMode,
        isSyntheticTestFixture: false,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        cachedInputTokens: result.cachedInputTokens,
        latencyMs: Date.now() - startMs,
        measuredOrEstimatedCostUsd: 0,
        providerRequestId: result.responseId
      }
    };
  }

  public async synthesizeBrief(
    input: SynthesizeArtDirectionInput,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<ArtDirectionBrief>> {
    const startMs = Date.now();
    const { client, binding } = await this.clientFactory.getClientForCapability(
      "reasoningVision"
    );

    const payload = {
      jobId: ctx.jobId,
      directionId: ctx.directionId,
      targetAspectRatio: input.targetAspectRatio,
      visualAnalysis: input.visualAnalysis,
      directionRules: input.directionRules,
      brandKit: input.brandKit ?? null
    };

    const result = await generateAndValidateWithOneTurnRepair({
      client,
      modelId: binding.modelId,
      providerName: "google-gemini",
      systemInstruction: `${input.directionKnowledgeCanon}\nReturn strictly a JSON ArtDirectionBrief.`,
      contents: [
        {
          role: "user",
          parts: [
            {
              inlineData: {
                mimeType: input.sourceImage.mimeType,
                data: input.sourceImage.buffer.toString("base64")
              }
            },
            { text: JSON.stringify(payload) }
          ]
        }
      ],
      outputSchema: ArtDirectionBriefSchema
    });

    return {
      data: result.data,
      usage: {
        providerName: "google-gemini",
        modelId: binding.modelId,
        apiSurface: "GENERATE_CONTENT",
        authMode: binding.authMode,
        isSyntheticTestFixture: false,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        cachedInputTokens: result.cachedInputTokens,
        latencyMs: Date.now() - startMs,
        measuredOrEstimatedCostUsd: 0,
        providerRequestId: result.responseId
      }
    };
  }

  public async evaluateDeliverable(
    req: EvaluateDeliverableRequest,
    _ctx: ProviderExecutionContext
  ): Promise<ProviderResult<QualityEvaluationOutput>> {
    const startMs = Date.now();
    const { client, binding } = await this.clientFactory.getClientForCapability(
      "reasoningVision"
    );

    const parts: Array<Record<string, unknown>> = [
      {
        inlineData: {
          mimeType: req.originalSourceImage.mimeType,
          data: req.originalSourceImage.buffer.toString("base64")
        }
      }
    ];

    if (req.candidateDeliverable.mimeType === "video/mp4") {
      for (const frame of req.candidateDeliverable.extractedKeyframes ?? []) {
        parts.push({
          inlineData: {
            mimeType: "image/png",
            data: frame.toString("base64")
          }
        });
      }
    } else {
      parts.push({
        inlineData: {
          mimeType: req.candidateDeliverable.mimeType,
          data: req.candidateDeliverable.buffer.toString("base64")
        }
      });
    }

    parts.push({
      text: JSON.stringify({
        blueprint: req.blueprint,
        artDirectionBrief: req.artDirectionBrief,
        deterministicPreChecks: req.deterministicPreChecks
      })
    });

    const result = await generateAndValidateWithOneTurnRepair({
      client,
      modelId: binding.modelId,
      providerName: "google-gemini",
      systemInstruction: `${req.directionRubricPrompt}\nReturn strictly a JSON QualityReport evaluation.`,
      contents: [{ role: "user", parts }],
      outputSchema: QualityEvaluationOutputSchema
    });

    return {
      data: result.data,
      usage: {
        providerName: "google-gemini",
        modelId: binding.modelId,
        apiSurface: "GENERATE_CONTENT",
        authMode: binding.authMode,
        isSyntheticTestFixture: false,
        inputTokens: result.inputTokens,
        outputTokens: result.outputTokens,
        cachedInputTokens: result.cachedInputTokens,
        latencyMs: Date.now() - startMs,
        measuredOrEstimatedCostUsd: 0,
        providerRequestId: result.responseId
      }
    };
  }
}

/**
 * Implements ImageGenerationProvider and ImageEditingProvider via Nano Banana models
 * (`gemini-nano-banana-3` via Interactions API and `gemini-nano-banana-2.1` via GenerateContent API).
 */
export class GoogleNanoBananaAdapter
  implements ImageGenerationProvider, ImageEditingProvider
{
  public readonly providerId = "google-nano-banana-adapter";
  public readonly maxReferenceImages = 14;
  private readonly clientFactory: GoogleGenAiClientFactory;

  constructor(clientFactory: GoogleGenAiClientFactory) {
    this.clientFactory = clientFactory;
  }

  public async generateImage(
    req: GenerateImageRequest,
    _ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>> {
    const startMs = Date.now();
    const refCount = req.referenceImages?.length ?? 0;
    if (refCount > this.maxReferenceImages) {
      throw new ProviderError({
        code: "VALIDATION_ERROR",
        providerName: "google-nano-banana",
        modelId: "gemini-nano-banana",
        retryable: false,
        httpStatus: 400,
        message: `Reference image count (${refCount}) exceeds maxReferenceImages (${this.maxReferenceImages}).`
      });
    }

    const useMultiRef =
      refCount > 1 && req.backgroundMode !== "transparent" && req.outputFormat !== "image/svg+xml";
    const capability = useMultiRef ? "imageMultiRef" : "imagePrimary";
    const { client, binding } =
      await this.clientFactory.getClientForCapability(capability);
    const dims = dimensionsForAspectRatio(req.aspectRatio, req.resolution);

    if (binding.apiSurface === "INTERACTIONS") {
      try {
        const inputItems: Array<Record<string, unknown>> = [
          { type: "text", text: req.prompt }
        ];
        for (const ref of req.referenceImages ?? []) {
          inputItems.push({
            type: "image",
            data: ref.buffer.toString("base64"),
            mime_type: ref.mimeType
          });
        }

        const interaction = await client.interactions.create({
          model: binding.modelId,
          input: inputItems,
          response_modalities: ["IMAGE"],
          generation_config: {
            image_config: {
              aspect_ratio: req.aspectRatio,
              image_size: req.resolution
            }
          }
        });
        assertInteractionNotBlocked(
          interaction,
          "google-nano-banana",
          binding.modelId
        );

        const imgData = interaction.output_image?.data;
        if (!imgData) {
          throw new ProviderError({
            code: "INTERNAL_ERROR",
            providerName: "google-nano-banana",
            modelId: binding.modelId,
            retryable: false,
            message: "Nano Banana Interactions API returned no output_image data."
          });
        }

        const outMime =
          interaction.output_image?.mime_type === "image/webp"
            ? "image/webp"
            : "image/png";

        return {
          data: {
            imageBuffer: Buffer.from(imgData, "base64"),
            mimeType: outMime,
            svgSource:
              req.outputFormat === "image/svg+xml"
                ? interaction.output_text
                : undefined,
            width: dims.width,
            height: dims.height,
            synthIdWatermarked: true
          },
          usage: {
            providerName: "google-nano-banana",
            modelId: binding.modelId,
            apiSurface: "INTERACTIONS",
            authMode: binding.authMode,
            isSyntheticTestFixture: false,
            inputTokens: interaction.usage?.total_input_tokens,
            outputTokens: interaction.usage?.total_output_tokens,
            cachedInputTokens: interaction.usage?.total_cached_tokens,
            imagesGeneratedCount: 1,
            outputResolutionTier: req.resolution,
            latencyMs: Date.now() - startMs,
            measuredOrEstimatedCostUsd: 0,
            providerRequestId: interaction.id
          }
        };
      } catch (err) {
        throw classifyGoogleProviderError(
          err,
          "google-nano-banana",
          binding.modelId
        );
      }
    }

    // GenerateContent path (gemini-nano-banana-2.1)
    try {
      const parts: Array<Record<string, unknown>> = [{ text: req.prompt }];
      for (const ref of req.referenceImages ?? []) {
        parts.push({
          inlineData: {
            mimeType: ref.mimeType,
            data: ref.buffer.toString("base64")
          }
        });
      }

      const resp = await client.models.generateContent({
        model: binding.modelId,
        contents: [{ role: "user", parts }],
        config: {
          responseModalities: ["IMAGE"],
          imageConfig: {
            aspectRatio: req.aspectRatio,
            imageSize: req.resolution
          }
        }
      });

      const extracted = extractInlineMediaBuffer(
        resp,
        "image/",
        "google-nano-banana",
        binding.modelId
      );

      return {
        data: {
          imageBuffer: extracted.buffer,
          mimeType:
            extracted.mimeType === "image/webp" ? "image/webp" : "image/png",
          width: dims.width,
          height: dims.height,
          synthIdWatermarked: true
        },
        usage: {
          providerName: "google-nano-banana",
          modelId: binding.modelId,
          apiSurface: "GENERATE_CONTENT",
          authMode: binding.authMode,
          isSyntheticTestFixture: false,
          inputTokens: resp.usageMetadata?.promptTokenCount,
          outputTokens: resp.usageMetadata?.candidatesTokenCount,
          cachedInputTokens: resp.usageMetadata?.cachedContentTokenCount,
          imagesGeneratedCount: 1,
          outputResolutionTier: req.resolution,
          latencyMs: Date.now() - startMs,
          measuredOrEstimatedCostUsd: 0,
          providerRequestId: resp.responseId
        }
      };
    } catch (err) {
      throw classifyGoogleProviderError(
        err,
        "google-nano-banana",
        binding.modelId
      );
    }
  }

  public async segmentSubject(
    req: SegmentSubjectRequest,
    _ctx: ProviderExecutionContext
  ): Promise<ProviderResult<SegmentSubjectOutput>> {
    const startMs = Date.now();
    const { client, binding } =
      await this.clientFactory.getClientForCapability("imagePrimary");

    try {
      const interaction = await client.interactions.create({
        model: binding.modelId,
        input: [
          {
            type: "text",
            text: `Segment primary subject (${req.targetSubjectDescription}) with transparent RGBA alpha cutout.`
          },
          {
            type: "image",
            data: req.sourceImageBuffer.toString("base64"),
            mime_type: req.mimeType
          }
        ],
        response_modalities: ["IMAGE"]
      });
      assertInteractionNotBlocked(
        interaction,
        "google-nano-banana",
        binding.modelId
      );

      const imgData = interaction.output_image?.data;
      if (!imgData) {
        throw new ProviderError({
          code: "INTERNAL_ERROR",
          providerName: "google-nano-banana",
          modelId: binding.modelId,
          retryable: false,
          message: "Nano Banana segmentation returned no output_image data."
        });
      }
      const pngBuffer = Buffer.from(imgData, "base64");

      return {
        data: {
          isolatedRgbaPng: pngBuffer,
          binaryMaskPng: pngBuffer
        },
        usage: {
          providerName: "google-nano-banana",
          modelId: binding.modelId,
          apiSurface: binding.apiSurface,
          authMode: binding.authMode,
          isSyntheticTestFixture: false,
          inputTokens: interaction.usage?.total_input_tokens,
          outputTokens: interaction.usage?.total_output_tokens,
          imagesGeneratedCount: 1,
          outputResolutionTier: "2K",
          latencyMs: Date.now() - startMs,
          measuredOrEstimatedCostUsd: 0,
          providerRequestId: interaction.id
        }
      };
    } catch (err) {
      throw classifyGoogleProviderError(
        err,
        "google-nano-banana",
        binding.modelId
      );
    }
  }

  public async editWithProtectionMask(
    req: MaskedSceneEditRequest,
    _ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>> {
    const startMs = Date.now();
    const { client, binding } =
      await this.clientFactory.getClientForCapability("imagePrimary");
    const dims = dimensionsForAspectRatio("1:1", req.resolution);

    try {
      const inputItems: Array<Record<string, unknown>> = [
        { type: "text", text: req.editPrompt },
        {
          type: "image",
          data: req.canvasImageBuffer.toString("base64"),
          mime_type: "image/png"
        },
        {
          type: "image",
          data: req.binaryProtectionMaskPng.toString("base64"),
          mime_type: "image/png",
          reference_type: "mask"
        }
      ];

      for (const ref of req.referenceImages ?? []) {
        inputItems.push({
          type: "image",
          data: ref.buffer.toString("base64"),
          mime_type: ref.mimeType
        });
      }

      const interaction = await client.interactions.create({
        model: binding.modelId,
        input: inputItems,
        response_modalities: ["IMAGE"]
      });
      assertInteractionNotBlocked(
        interaction,
        "google-nano-banana",
        binding.modelId
      );

      const imgData = interaction.output_image?.data;
      if (!imgData) {
        throw new ProviderError({
          code: "INTERNAL_ERROR",
          providerName: "google-nano-banana",
          modelId: binding.modelId,
          retryable: false,
          message: "Nano Banana masked edit returned no output_image data."
        });
      }

      return {
        data: {
          imageBuffer: Buffer.from(imgData, "base64"),
          mimeType: "image/png",
          width: dims.width,
          height: dims.height,
          synthIdWatermarked: true
        },
        usage: {
          providerName: "google-nano-banana",
          modelId: binding.modelId,
          apiSurface: binding.apiSurface,
          authMode: binding.authMode,
          isSyntheticTestFixture: false,
          inputTokens: interaction.usage?.total_input_tokens,
          outputTokens: interaction.usage?.total_output_tokens,
          imagesGeneratedCount: 1,
          outputResolutionTier: req.resolution,
          latencyMs: Date.now() - startMs,
          measuredOrEstimatedCostUsd: 0,
          providerRequestId: interaction.id
        }
      };
    } catch (err) {
      throw classifyGoogleProviderError(
        err,
        "google-nano-banana",
        binding.modelId
      );
    }
  }

  public async upscaleImage(
    req: UpscaleImageRequest,
    _ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>> {
    const startMs = Date.now();
    const { client, binding } =
      await this.clientFactory.getClientForCapability("imagePrimary");
    const dims = dimensionsForAspectRatio("1:1", req.targetResolution);

    try {
      const interaction = await client.interactions.create({
        model: binding.modelId,
        input: [
          {
            type: "text",
            text: `Upscale image cleanly to ${req.targetResolution} preserving fine edges.`
          },
          {
            type: "image",
            data: req.imageBuffer.toString("base64"),
            mime_type: "image/png"
          }
        ],
        response_modalities: ["IMAGE"],
        generation_config: {
          image_config: {
            image_size: req.targetResolution
          }
        }
      });
      assertInteractionNotBlocked(
        interaction,
        "google-nano-banana",
        binding.modelId
      );

      const imgData = interaction.output_image?.data;
      if (!imgData) {
        throw new ProviderError({
          code: "INTERNAL_ERROR",
          providerName: "google-nano-banana",
          modelId: binding.modelId,
          retryable: false,
          message: "Nano Banana upscale returned no output_image data."
        });
      }

      return {
        data: {
          imageBuffer: Buffer.from(imgData, "base64"),
          mimeType: "image/png",
          width: dims.width,
          height: dims.height,
          synthIdWatermarked: true
        },
        usage: {
          providerName: "google-nano-banana",
          modelId: binding.modelId,
          apiSurface: binding.apiSurface,
          authMode: binding.authMode,
          isSyntheticTestFixture: false,
          inputTokens: interaction.usage?.total_input_tokens,
          outputTokens: interaction.usage?.total_output_tokens,
          imagesGeneratedCount: 1,
          outputResolutionTier: req.targetResolution,
          latencyMs: Date.now() - startMs,
          measuredOrEstimatedCostUsd: 0,
          providerRequestId: interaction.id
        }
      };
    } catch (err) {
      throw classifyGoogleProviderError(
        err,
        "google-nano-banana",
        binding.modelId
      );
    }
  }
}

/**
 * Implements VideoGenerationProvider strictly via Google `Interactions` API (`gemini-omni-1.2-flash`).
 */
export class GoogleGeminiOmniVideoAdapter implements VideoGenerationProvider {
  public readonly providerId = "google-omni-video-interactions";
  public readonly maxClipDurationSeconds = 15;
  private readonly maxVideoReferenceImages = 6;
  private readonly clientFactory: GoogleGenAiClientFactory;

  constructor(clientFactory: GoogleGenAiClientFactory) {
    this.clientFactory = clientFactory;
  }

  public async generateClip(
    req: GenerateVideoClipRequest,
    _ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedVideoClipPayload>> {
    const startMs = Date.now();

    if (req.durationSeconds > this.maxClipDurationSeconds || req.durationSeconds <= 0) {
      throw new ProviderError({
        code: "VALIDATION_ERROR",
        providerName: "google-omni-video",
        modelId: "gemini-omni-1.2-flash",
        retryable: false,
        httpStatus: 400,
        message: `Video clip duration (${req.durationSeconds}s) must be within (0, ${this.maxClipDurationSeconds}s].`
      });
    }

    const refCount = req.referenceImages?.length ?? 0;
    if (refCount > this.maxVideoReferenceImages) {
      throw new ProviderError({
        code: "VALIDATION_ERROR",
        providerName: "google-omni-video",
        modelId: "gemini-omni-1.2-flash",
        retryable: false,
        httpStatus: 400,
        message: `Video reference image count (${refCount}) exceeds max (${this.maxVideoReferenceImages}).`
      });
    }

    const { client, binding } =
      await this.clientFactory.getClientForCapability("video");
    const dims = dimensionsForAspectRatio(req.aspectRatio, "2K");

    try {
      const inputItems: Array<Record<string, unknown>> = [
        {
          type: "text",
          text: `${req.prompt}\nCamera motion: ${req.cameraMotionDirective}\nDuration: ${req.durationSeconds}s`
        },
        {
          type: "image",
          data: req.startKeyframePng.toString("base64"),
          mime_type: "image/png"
        }
      ];

      if (req.endKeyframePng) {
        inputItems.push({
          type: "image",
          data: req.endKeyframePng.toString("base64"),
          mime_type: "image/png"
        });
      }

      for (const ref of req.referenceImages ?? []) {
        inputItems.push({
          type: "image",
          data: ref.buffer.toString("base64"),
          mime_type: ref.mimeType
        });
      }

      const interaction = await client.interactions.create({
        model: binding.modelId,
        input: inputItems,
        response_modalities: ["VIDEO"]
      });
      assertInteractionNotBlocked(
        interaction,
        "google-omni-video",
        binding.modelId
      );

      const videoData = interaction.output_video?.data;
      if (!videoData) {
        throw new ProviderError({
          code: "INTERNAL_ERROR",
          providerName: "google-omni-video",
          modelId: binding.modelId,
          retryable: false,
          message: "Gemini Omni Video Interactions API returned no output_video data."
        });
      }

      return {
        data: {
          videoBuffer: Buffer.from(videoData, "base64"),
          mimeType: "video/mp4",
          durationSeconds: req.durationSeconds,
          width: dims.width,
          height: dims.height,
          hasAudioTrack: req.generateNativeAudio
        },
        usage: {
          providerName: "google-omni-video",
          modelId: binding.modelId,
          apiSurface: "INTERACTIONS",
          authMode: binding.authMode,
          isSyntheticTestFixture: false,
          inputTokens: interaction.usage?.total_input_tokens,
          outputTokens: interaction.usage?.total_output_tokens,
          videoSecondsGenerated: req.durationSeconds,
          latencyMs: Date.now() - startMs,
          measuredOrEstimatedCostUsd: 0,
          providerRequestId: interaction.id
        }
      };
    } catch (err) {
      throw classifyGoogleProviderError(err, "google-omni-video", binding.modelId);
    }
  }
}

/**
 * Optional SpeechSynthesisProvider using Google `GenerateContent` API (`v1beta`, `gemini-3.8-flash-tts`).
 */
export class GoogleGeminiTtsAdapter implements SpeechSynthesisProvider {
  public readonly providerId = "google-gemini-tts-generate-content";
  private readonly clientFactory: GoogleGenAiClientFactory;

  constructor(clientFactory: GoogleGenAiClientFactory) {
    this.clientFactory = clientFactory;
  }

  public async synthesizeSpeech(
    req: SynthesizeSpeechRequest,
    _ctx: ProviderExecutionContext
  ): Promise<ProviderResult<SynthesizeSpeechPayload>> {
    const startMs = Date.now();
    const { client, binding } =
      await this.clientFactory.getClientForCapability("optionalTts", "v1beta");

    try {
      const promptText = req.speakingStyleDirective
        ? `[Style: ${req.speakingStyleDirective} | Language: ${req.languageCode}]\n${req.text}`
        : `[Language: ${req.languageCode}]\n${req.text}`;

      const resp = await client.models.generateContent({
        model: binding.modelId,
        contents: [{ role: "user", parts: [{ text: promptText }] }],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: req.voicePresetId
              }
            }
          }
        }
      });

      const extracted = extractInlineMediaBuffer(
        resp,
        "audio/",
        "google-gemini-tts",
        binding.modelId
      );

      const words = req.text.trim().split(/\s+/).filter(Boolean).length;
      const estimatedDurationSeconds = Math.max(
        0.5,
        Number((words / 2.2).toFixed(2))
      );

      return {
        data: {
          audioBuffer: extracted.buffer,
          mimeType: extracted.mimeType === "audio/pcm" ? "audio/pcm" : "audio/wav",
          durationSeconds: estimatedDurationSeconds
        },
        usage: {
          providerName: "google-gemini-tts",
          modelId: binding.modelId,
          apiSurface: "GENERATE_CONTENT",
          authMode: binding.authMode,
          isSyntheticTestFixture: false,
          inputTokens: resp.usageMetadata?.promptTokenCount,
          outputTokens: resp.usageMetadata?.candidatesTokenCount,
          audioCharactersSynthesized: req.text.length,
          latencyMs: Date.now() - startMs,
          measuredOrEstimatedCostUsd: 0,
          providerRequestId: resp.responseId
        }
      };
    } catch (err) {
      throw classifyGoogleProviderError(err, "google-gemini-tts", binding.modelId);
    }
  }
}

export function createGoogleLiveAdapters(params: {
  readonly config: RuntimeConfig;
  readonly clientFactory: GoogleGenAiClientFactory;
}): ProviderPortBundle {
  const reasoningVision = new GoogleGeminiReasoningVisionAdapter(
    params.clientFactory
  );
  const nanoBanana = new GoogleNanoBananaAdapter(params.clientFactory);
  const omniVideo = new GoogleGeminiOmniVideoAdapter(params.clientFactory);
  const tts = params.config.models.optionalTts.enabled
    ? new GoogleGeminiTtsAdapter(params.clientFactory)
    : undefined;

  return {
    vision: reasoningVision,
    reasoning: reasoningVision,
    artDirection: reasoningVision,
    imageGeneration: nanoBanana,
    imageEditing: nanoBanana,
    videoGeneration: omniVideo,
    qualityEvaluation: reasoningVision,
    speechSynthesis: tts
  };
}
