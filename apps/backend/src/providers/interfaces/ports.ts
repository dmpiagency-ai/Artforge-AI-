import type { z } from "zod";
import type {
  ArtDirectionBrief,
  AspectRatio,
  DesignBlueprint,
  NormalizedBoundingBox,
  QualityReport,
  VisualAnalysisProfile
} from "@artforge/shared";
import type { ProviderExecutionContext, ProviderResult } from "./types.js";

// =============================================================================
// 1. VisionProvider
// =============================================================================
export interface AnalyzeSourceAssetInput {
  readonly imageBuffer: Buffer;
  readonly mimeType: "image/png" | "image/jpeg" | "image/webp";
  readonly width: number;
  readonly height: number;
  readonly userBrandHint?: string;
}

export interface IdentityZoneDetection {
  readonly label: string;
  readonly box: NormalizedBoundingBox;
}

export interface VisionProvider {
  readonly providerId: string;

  analyzeSourceAsset(
    input: AnalyzeSourceAssetInput,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<VisualAnalysisProfile>>;

  detectIdentityZones(
    input: { readonly imageBuffer: Buffer; readonly mimeType: string },
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<IdentityZoneDetection[]>>;
}

// =============================================================================
// 2. ReasoningProvider
// =============================================================================
export interface StructuredReasoningRequest<TSchema extends z.ZodType> {
  readonly systemInstruction: string;
  readonly promptPayload: Record<string, unknown>;
  readonly referenceImages?: readonly {
    readonly buffer: Buffer;
    readonly mimeType: string;
    readonly label: string;
  }[];
  readonly outputSchema: TSchema;
  readonly temperature?: number;
  readonly thinkingLevel?: "LOW" | "MEDIUM" | "HIGH";
  readonly cacheKey?: string;
}

export interface ReasoningProvider {
  readonly providerId: string;

  generateStructured<TSchema extends z.ZodType>(
    req: StructuredReasoningRequest<TSchema>,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<z.infer<TSchema>>>;
}

// =============================================================================
// 3. ArtDirectionProvider
// =============================================================================
export interface SynthesizeArtDirectionInput {
  readonly sourceImage: { readonly buffer: Buffer; readonly mimeType: string };
  readonly visualAnalysis: VisualAnalysisProfile;
  readonly directionKnowledgeCanon: string;
  readonly directionRules: Record<string, unknown>;
  readonly brandKit?: {
    readonly brandName?: string;
    readonly paletteHex?: readonly string[];
    readonly toneHint?: string;
  };
  readonly targetAspectRatio: AspectRatio;
}

export interface ArtDirectionProvider {
  readonly providerId: string;

  synthesizeBrief(
    input: SynthesizeArtDirectionInput,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<ArtDirectionBrief>>;
}

// =============================================================================
// 4. ImageGenerationProvider
// =============================================================================
export interface GenerateImageRequest {
  readonly prompt: string;
  readonly aspectRatio: AspectRatio;
  readonly resolution: "1K" | "2K" | "4K";
  readonly backgroundMode: "opaque" | "transparent" | "auto";
  readonly referenceImages?: readonly {
    readonly buffer: Buffer;
    readonly mimeType: "image/png" | "image/jpeg" | "image/webp";
    readonly role:
      | "SUBJECT_IDENTITY"
      | "STYLE_ANCHOR"
      | "CHARACTER_ANCHOR"
      | "LAYOUT_GUIDE";
  }[];
  readonly outputFormat?: "image/png" | "image/webp" | "image/svg+xml";
}

export interface GeneratedImagePayload {
  readonly imageBuffer: Buffer;
  readonly mimeType: "image/png" | "image/webp";
  readonly svgSource?: string;
  readonly width: number;
  readonly height: number;
  readonly synthIdWatermarked: boolean;
}

export interface ImageGenerationProvider {
  readonly providerId: string;
  readonly maxReferenceImages: number;

  generateImage(
    req: GenerateImageRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>>;
}

// =============================================================================
// 5. ImageEditingProvider
// =============================================================================
export interface SegmentSubjectRequest {
  readonly sourceImageBuffer: Buffer;
  readonly mimeType: string;
  readonly targetSubjectDescription: string;
}

export interface SegmentSubjectOutput {
  readonly isolatedRgbaPng: Buffer;
  readonly binaryMaskPng: Buffer;
}

export interface MaskedSceneEditRequest {
  readonly canvasImageBuffer: Buffer;
  readonly binaryProtectionMaskPng: Buffer;
  readonly editPrompt: string;
  readonly resolution: "2K" | "4K";
  readonly referenceImages?: readonly {
    readonly buffer: Buffer;
    readonly mimeType: string;
  }[];
}

export interface UpscaleImageRequest {
  readonly imageBuffer: Buffer;
  readonly targetResolution: "2K" | "4K" | "8K";
}

export interface ImageEditingProvider {
  readonly providerId: string;

  segmentSubject(
    req: SegmentSubjectRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<SegmentSubjectOutput>>;

  editWithProtectionMask(
    req: MaskedSceneEditRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>>;

  upscaleImage(
    req: UpscaleImageRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>>;
}

// =============================================================================
// 6. VideoGenerationProvider
// =============================================================================
export interface GenerateVideoClipRequest {
  readonly prompt: string;
  readonly startKeyframePng: Buffer;
  readonly endKeyframePng?: Buffer;
  readonly referenceImages?: readonly {
    readonly buffer: Buffer;
    readonly mimeType: string;
  }[];
  readonly durationSeconds: number;
  readonly aspectRatio: "16:9" | "9:16" | "1:1";
  readonly cameraMotionDirective: string;
  readonly generateNativeAudio: boolean;
}

export interface GeneratedVideoClipPayload {
  readonly videoBuffer: Buffer;
  readonly mimeType: "video/mp4";
  readonly durationSeconds: number;
  readonly width: number;
  readonly height: number;
  readonly hasAudioTrack: boolean;
}

export interface VideoGenerationProvider {
  readonly providerId: string;
  readonly maxClipDurationSeconds: number;

  generateClip(
    req: GenerateVideoClipRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedVideoClipPayload>>;
}

// =============================================================================
// 7. QualityEvaluationProvider
// =============================================================================
export interface EvaluateDeliverableRequest {
  readonly originalSourceImage: {
    readonly buffer: Buffer;
    readonly mimeType: string;
  };
  readonly candidateDeliverable: {
    readonly buffer: Buffer;
    readonly mimeType: "image/png" | "image/jpeg" | "video/mp4";
    readonly extractedKeyframes?: readonly Buffer[];
  };
  readonly blueprint: DesignBlueprint;
  readonly artDirectionBrief: ArtDirectionBrief;
  readonly directionRubricPrompt: string;
  readonly deterministicPreChecks: {
    readonly maskedProductSsim?: number;
    readonly edgeHaloLuminanceDelta?: number;
    readonly minMeasuredContrastRatio?: number;
    readonly dimensionsMatchSpec: boolean;
  };
}

export type QualityEvaluationOutput = Omit<
  QualityReport,
  "reportId" | "jobId" | "createdAt"
>;

export interface QualityEvaluationProvider {
  readonly providerId: string;

  evaluateDeliverable(
    req: EvaluateDeliverableRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<QualityEvaluationOutput>>;
}

// =============================================================================
// 8. Optional Specialized Port: SpeechSynthesisProvider (TTS)
// =============================================================================
export interface SynthesizeSpeechRequest {
  readonly text: string;
  readonly voicePresetId: string;
  readonly languageCode: string;
  readonly speakingStyleDirective?: string;
}

export interface SynthesizeSpeechPayload {
  readonly audioBuffer: Buffer;
  readonly mimeType: "audio/wav" | "audio/pcm";
  readonly durationSeconds: number;
}

export interface SpeechSynthesisProvider {
  readonly providerId: string;

  synthesizeSpeech(
    req: SynthesizeSpeechRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<SynthesizeSpeechPayload>>;
}

// =============================================================================
// Combined Hexagonal Provider Port Bundle
// =============================================================================
export interface ProviderPortBundle {
  readonly vision: VisionProvider;
  readonly reasoning: ReasoningProvider;
  readonly artDirection: ArtDirectionProvider;
  readonly imageGeneration: ImageGenerationProvider;
  readonly imageEditing: ImageEditingProvider;
  readonly videoGeneration: VideoGenerationProvider;
  readonly qualityEvaluation: QualityEvaluationProvider;
  readonly speechSynthesis?: SpeechSynthesisProvider;
}
