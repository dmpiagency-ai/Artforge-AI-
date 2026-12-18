# ARTFORGE AI — AI Provider Abstraction Architecture

**Document ID:** `DOC-04-AI-PROVIDER-ARCHITECTURE`  
**Version:** `1.1.0`  
**Status:** `Architecture Baseline — Reviewed & Corrected`

---

## 1. Credential Boundaries, Offline Development & Model Eligibility

### 1.1 Separation of Antigravity Coding Access vs. Application Runtime Access
> [!IMPORTANT]
> **Antigravity Coding Model != Production Runtime Model Access**
> - **Gemini 4 Carbon** remains the recommended engineering/architecting model inside Antigravity during development when available.
> - Developer access inside Antigravity does **not** grant runtime API credentials or model entitlements to the ARTFORGE AI backend (`artforge-api` / `artforge-worker`).
> - In production, we **do not assume** `gemini-4-carbon` or `gemini-4-neon` are universally accessible across every Google Cloud account, billing tier, or region. Instead, **`gemini-4-hydrogen`** is prepared as the initial production reasoning/vision/evaluation candidate, while `gemini-4-neon` and `gemini-4-carbon` are configurable upgrade options enabled only after automated account and regional eligibility verification.

### 1.2 Offline-First Development Without Paid API Credentials (Zero Fake Production Outputs)
ARTFORGE AI enforces two strict runtime modes controlled by `PROVIDER_RUNTIME_MODE`:

1. **`offline_deterministic` (Default for Local Development & Automated `Vitest` CI):**
   - The application starts cleanly and executes full end-to-end pipelines using **Firebase Emulators** (Auth, Firestore, Storage) and **Deterministic Test Provider Adapters**—**zero paid API credentials or GCP ADC logins are required to boot the servers or run local tests**.
   - Real provider interfaces and `ProviderRouter` logic execute identically, returning deterministic, schema-valid visual/JSON/video test fixtures explicitly stamped with `isSyntheticTestFixture: true` and `provenance: "OFFLINE_DETERMINISTIC_ADAPTER"`.
2. **`live` (Required for Staging & Production; Optional Opt-In Locally When Billing Is Configured):**
   - Deterministic test adapters are **hard-disabled** (`allowTestAdapters = false`).
   - **Never Fake Successful Production Generations:** If a live generation job is requested when credentials, Google Cloud ADC permissions, or regional model access are missing or ineligible, `ProviderRouter` fails the job immediately with a structured `LIVE_PROVIDER_UNAVAILABLE` / `MODEL_ACCESS_DENIED` error. It **never** falls back to synthetic test fixtures in live mode.

### 1.3 Multi-Profile Authentication: Google Cloud ADC / Service Identity & Scoped Keys
Do **not** assume a single `GEMINI_API_KEY` grants access to every model across reasoning, Nano Banana imaging, Omni video, and TTS. Each capability slot in `ProviderAuthConfig` independently supports:
- **`GCP_ADC_SERVICE_IDENTITY`:** Uses Google Cloud Application Default Credentials / Cloud Run Service Account IAM identity (`@google/genai` configured with `{ vertexai: true, project, location }`) where enterprise, regional, or preview image/video endpoints require GCP service identity and IAM roles.
- **`SCOPED_GEMINI_API_KEY`:** Uses a capability-scoped API key loaded from Google Cloud Secret Manager (or `.env.local` during opted-in live local testing) where Gemini Developer API endpoints are targeted.

---

## 2. Hexagonal Provider Architecture

All AI capabilities are consumed through **seven core replaceable provider interfaces** plus **one optional specialized audio interface (`SpeechSynthesisProvider`)**. Engines never import `@google/genai` directly.

```mermaid
flowchart LR
    subgraph Engines["Specialized Studio Engines"]
        VI["Visual Intelligence"]
        AD["Art Direction"]
        CP["Campaign & Storytelling"]
        IT["Image Transformation"]
        VP["Video Production"]
        QC["Quality Control"]
    end

    subgraph Ports["7 Core Provider Ports + 1 Optional Audio Port"]
        P1["VisionProvider"]
        P2["ReasoningProvider"]
        P3["ArtDirectionProvider"]
        P4["ImageGenerationProvider"]
        P5["ImageEditingProvider"]
        P6["VideoGenerationProvider"]
        P7["QualityEvaluationProvider"]
        P8["SpeechSynthesisProvider (Optional)"]
    end

    subgraph Router["ProviderRouter"]
        PR["Mode Guard (Offline vs Live)\n+ API Surface Router\n+ Regional Eligibility Probe\n+ UsageEvents Metering"]
    end

    subgraph Adapters["Concrete Provider Adapters"]
        OFF["DeterministicTestAdapters\n(Offline Dev & Vitest Only)"]
        G4["GoogleGeminiReasoningVisionAdapter\n(GenerateContent API:\nInitial: gemini-4-hydrogen\nConfigurable: neon / carbon)"]
        NB["GoogleNanoBananaAdapter\n(GenerateContent & Interactions APIs:\ngemini-nano-banana-3 / 2.1)"]
        OM["GoogleGeminiOmniVideoAdapter\n(Interactions API:\ngemini-omni-1.2-flash)"]
        TTS["GoogleGeminiTtsAdapter (Optional)\n(GenerateContent API:\ngemini-3.8-flash-tts)"]
        FUT["Future Adapters\n(Anthropic Claude / External Video)"]
    end

    VI --> P1
    CP --> P2
    AD --> P3
    IT --> P4 & P5
    VP --> P6
    VP -.-> P8
    QC --> P7

    P1 & P2 & P3 & P4 & P5 & P6 & P7 & P8 --> PR
    PR -.->|offline_deterministic| OFF
    PR -->|live| G4 & NB & OM
    PR -.->|live + optional| TTS
    PR -.-> FUT
```

---

## 3. Universal Provider Envelope, Configuration & Telemetry Contract

```typescript
export type ProviderRuntimeMode = "offline_deterministic" | "live";
export type GoogleApiSurface = "GENERATE_CONTENT" | "INTERACTIONS" | "OFFLINE_FIXTURE";
export type ProviderAuthMode = "GCP_ADC_SERVICE_IDENTITY" | "SCOPED_API_KEY" | "OFFLINE_NONE";

export interface ModelEndpointBinding {
  modelId: string;                      // Configurable via env/config, never hardcoded in engines
  apiSurface: "GENERATE_CONTENT" | "INTERACTIONS";
  authMode: "GCP_ADC_SERVICE_IDENTITY" | "SCOPED_API_KEY";
  gcpProject?: string;
  gcpLocation?: string;                 // Verified eligible region, e.g. "us-central1" or "global"
  secretName?: string;                  // Secret Manager key ref when authMode === "SCOPED_API_KEY"
}

export interface ProviderExecutionContext {
  jobId: string;
  userId: string;
  directionId: string;
  stageName: string;
  runtimeMode: ProviderRuntimeMode;
  qualityTier: "DRAFT" | "STANDARD" | "PREMIUM";
  timeoutMs: number;
  abortSignal?: AbortSignal;
  idempotencyKey: string;
}

export interface ProviderUsageMetrics {
  providerName:
    | "google-gemini"
    | "google-nano-banana"
    | "google-omni-video"
    | "google-gemini-tts"
    | "anthropic"
    | "external-video"
    | "offline-deterministic-fixture";
  modelId: string;
  apiSurface: GoogleApiSurface;
  authMode: ProviderAuthMode;
  isSyntheticTestFixture: boolean;      // True ONLY in offline_deterministic dev/test mode
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
  imagesGeneratedCount?: number;
  outputResolutionTier?: "1K" | "2K" | "4K" | "8K";
  videoSecondsGenerated?: number;
  audioCharactersSynthesized?: number;
  latencyMs: number;
  measuredOrEstimatedCostUsd: number;
  providerRequestId?: string;
}

export interface ProviderResult<T> {
  data: T;
  usage: ProviderUsageMetrics;
}
```

---

## 4. Provider Interface Specifications

### 4.1 `VisionProvider`
Extracts geometry, bounding boxes, critical identity zones, surface materials, lighting angles, OCR claims, and defects from uploaded assets.

```typescript
export interface AnalyzeSourceAssetInput {
  imageBuffer: Buffer;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  width: number;
  height: number;
  userBrandHint?: string;
}

export interface VisionProvider {
  readonly providerId: string;

  analyzeSourceAsset(
    input: AnalyzeSourceAssetInput,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<VisualAnalysisProfile>>;

  detectIdentityZones(
    input: { imageBuffer: Buffer; mimeType: string },
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<Array<{ label: string; box: NormalizedBoundingBox }>>>;
}
```

### 4.2 `ReasoningProvider`
Executes commercial angle strategy, persuasive copywriting, narrative screenwriting, shot planning, and structured layout reasoning with strict Zod JSON schema enforcement.

```typescript
import { z } from "zod";

export interface StructuredReasoningRequest<TSchema extends z.ZodTypeAny> {
  systemInstruction: string;
  promptPayload: Record<string, unknown>;
  referenceImages?: Array<{ buffer: Buffer; mimeType: string; label: string }>;
  outputSchema: TSchema;
  temperature?: number;
  thinkingLevel?: "LOW" | "MEDIUM" | "HIGH";
  cacheKey?: string;
}

export interface ReasoningProvider {
  readonly providerId: string;

  generateStructured<TSchema extends z.ZodTypeAny>(
    req: StructuredReasoningRequest<TSchema>,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<z.infer<TSchema>>>;
}
```

### 4.3 `ArtDirectionProvider`
Synthesizes multimodal `ArtDirectionBrief` documents by inspecting the source asset alongside direction-specific canons.

```typescript
export interface SynthesizeArtDirectionInput {
  sourceImage: { buffer: Buffer; mimeType: string };
  visualAnalysis: VisualAnalysisProfile;
  directionKnowledgeCanon: string;
  directionRules: Record<string, unknown>;
  brandKit?: {
    brandName?: string;
    paletteHex?: string[];
    toneHint?: string;
  };
  targetAspectRatio: "1:1" | "4:5" | "9:16" | "16:9" | "2:3";
}

export interface ArtDirectionProvider {
  readonly providerId: string;

  synthesizeBrief(
    input: SynthesizeArtDirectionInput,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<ArtDirectionBrief>>;
}
```

### 4.4 `ImageGenerationProvider`
Handles scene plate synthesis, character continuity anchor generation, and multi-reference storyboard frame generation.

```typescript
export interface GenerateImageRequest {
  prompt: string;
  aspectRatio: "1:1" | "4:5" | "9:16" | "16:9" | "2:3";
  resolution: "1K" | "2K" | "4K";
  backgroundMode: "opaque" | "transparent" | "auto";
  referenceImages?: Array<{
    buffer: Buffer;
    mimeType: "image/png" | "image/jpeg" | "image/webp";
    role: "SUBJECT_IDENTITY" | "STYLE_ANCHOR" | "CHARACTER_ANCHOR" | "LAYOUT_GUIDE";
  }>;
  outputFormat?: "image/png" | "image/webp" | "image/svg+xml";
}

export interface GeneratedImagePayload {
  imageBuffer: Buffer;
  mimeType: "image/png" | "image/webp";
  svgSource?: string;
  width: number;
  height: number;
  synthIdWatermarked: boolean;
}

export interface ImageGenerationProvider {
  readonly providerId: string;
  readonly maxReferenceImages: number;

  generateImage(
    req: GenerateImageRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedImagePayload>>;
}
```

### 4.5 `ImageEditingProvider`
Handles foreground segmentation/alpha extraction, layer decomposition, binary-mask scene synthesis around protected product regions, and `2K`/`4K`/`8K` upscaling. *(Original product pixels are subsequently preserved deterministically via `Sharp` mask compositing).*

```typescript
export interface SegmentSubjectRequest {
  sourceImageBuffer: Buffer;
  mimeType: string;
  targetSubjectDescription: string;
}

export interface SegmentSubjectOutput {
  isolatedRgbaPng: Buffer;
  binaryMaskPng: Buffer;
}

export interface MaskedSceneEditRequest {
  canvasImageBuffer: Buffer;
  binaryProtectionMaskPng: Buffer;
  editPrompt: string;
  resolution: "2K" | "4K";
  referenceImages?: Array<{ buffer: Buffer; mimeType: string }>;
}

export interface UpscaleImageRequest {
  imageBuffer: Buffer;
  targetResolution: "2K" | "4K" | "8K";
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
```

### 4.6 `VideoGenerationProvider`
Synthesizes 3–15s video clips anchored by art-directed start/end keyframes.

```typescript
export interface GenerateVideoClipRequest {
  prompt: string;
  startKeyframePng: Buffer;
  endKeyframePng?: Buffer;
  referenceImages?: Array<{ buffer: Buffer; mimeType: string }>;
  durationSeconds: number;
  aspectRatio: "16:9" | "9:16" | "1:1";
  cameraMotionDirective: string;
  generateNativeAudio: boolean;
}

export interface GeneratedVideoClipPayload {
  videoBuffer: Buffer;
  mimeType: "video/mp4";
  durationSeconds: number;
  width: number;
  height: number;
  hasAudioTrack: boolean;
}

export interface VideoGenerationProvider {
  readonly providerId: string;
  readonly maxClipDurationSeconds: number;

  generateClip(
    req: GenerateVideoClipRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<GeneratedVideoClipPayload>>;
}
```

### 4.7 `QualityEvaluationProvider`
Performs multimodal studio critique alongside deterministic `Sharp`/`FFmpeg` metrics (masked SSIM, edge-halo checks, contrast ratios).

```typescript
export interface EvaluateDeliverableRequest {
  originalSourceImage: { buffer: Buffer; mimeType: string };
  candidateDeliverable: {
    buffer: Buffer;
    mimeType: "image/png" | "image/jpeg" | "video/mp4";
    extractedKeyframes?: Buffer[];
  };
  blueprint: DesignBlueprint;
  artDirectionBrief: ArtDirectionBrief;
  directionRubricPrompt: string;
  deterministicPreChecks: {
    maskedProductSsim?: number;
    edgeHaloLuminanceDelta?: number;
    minMeasuredContrastRatio?: number;
    dimensionsMatchSpec: boolean;
  };
}

export interface QualityEvaluationProvider {
  readonly providerId: string;

  evaluateDeliverable(
    req: EvaluateDeliverableRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<Omit<QualityReport, "reportId" | "jobId" | "createdAt">>>;
}
```

### 4.8 Optional Specialized Port: `SpeechSynthesisProvider` (TTS)
Kept strictly optional. Initial video releases rely on a **curated, commercially licensed music and sound-effects library** (no AI music generation in v1). When `SpeechSynthesisProvider` is enabled and configured, `VideoProductionEngine` can synthesize voiceover/dialogue tracks; otherwise video pipelines degrade cleanly to licensed music + SFX + optional graphic captions.

```typescript
export interface SynthesizeSpeechRequest {
  text: string;
  voicePresetId: string;
  languageCode: string;                 // e.g., "en-US"
  speakingStyleDirective?: string;      // e.g., "Warm, measured cinematic narrator"
}

export interface SynthesizeSpeechPayload {
  audioBuffer: Buffer;                  // PCM / WAV buffer ready for FFmpeg loudnorm & muxing
  mimeType: "audio/wav" | "audio/pcm";
  durationSeconds: number;
}

export interface SpeechSynthesisProvider {
  readonly providerId: string;

  synthesizeSpeech(
    req: SynthesizeSpeechRequest,
    ctx: ProviderExecutionContext
  ): Promise<ProviderResult<SynthesizeSpeechPayload>>;
}
```

---

## 5. Configurable Google Model Routing & Correct API Surface Mapping

All model IDs are configurable via environment/deployment config (never hardcoded inside engines) and routed to their exact supported `@google/genai` API surfaces:

| Provider Port | Initial Configurable Candidate Model(s) | Eligible Upgrade / Alternate Candidates | Required `@google/genai` API Surface | Auth & Regional Eligibility Notes |
| :--- | :--- | :--- | :--- | :--- |
| **`VisionProvider`** | `gemini-4-hydrogen` | `gemini-4-neon`, `gemini-4-carbon` | **`GenerateContent` API** (`ai.models.generateContent`) | Verify regional/account access before enabling `neon`/`carbon`; supports ADC Service Identity or API Key. |
| **`ReasoningProvider`** | `gemini-4-hydrogen` | `gemini-4-neon`, `gemini-4-carbon`, future Claude | **`GenerateContent` API** (`ai.models.generateContent` + JSON Schema) | `gemini-4-hydrogen` serves as fast, broadly accessible initial baseline. |
| **`ArtDirectionProvider`** | `gemini-4-hydrogen` | `gemini-4-neon`, `gemini-4-carbon`, future Claude | **`GenerateContent` API** (`ai.models.generateContent` + Multimodal) | Supports context caching where account/tier permits. |
| **`QualityEvaluationProvider`** | `gemini-4-hydrogen` | `gemini-4-neon`, `gemini-4-carbon` | **`GenerateContent` API** (`ai.models.generateContent` + Multimodal) | Combines multimodal inspection with deterministic Sharp/FFmpeg metrics. |
| **`ImageGenerationProvider`** | `gemini-nano-banana-3`, `gemini-nano-banana-2.1` | `gemini-3.1-flash-lite-image` | **`GenerateContent` & `Interactions` APIs** (`ai.models.generateContent` / `ai.interactions.create`) | Uses `Interactions` API for explicit `response_format` (transparent RGBA, layered SVG, multi-turn stateful edits) and `GenerateContent` API for standard multimodal image generation flows where supported. |
| **`ImageEditingProvider`** | `gemini-nano-banana-3` | `gemini-nano-banana-2.1` | **`Interactions` & `GenerateContent` APIs** | Uses `Interactions` API for binary protection masks (`reference_type: "mask"`), layer decomposition, native alpha cutouts, and `task: "upscale"`. |
| **`VideoGenerationProvider`** | `gemini-omni-1.2-flash` | External cinema video providers (Runway, Kling, Luma) | **`Interactions` API** (`ai.interactions.create`) | Strictly routed via `Interactions` API; requires GCP ADC/Service Identity or explicitly eligible account credentials. |
| **`SpeechSynthesisProvider`** *(Optional)* | `gemini-3.8-flash-tts` | `gemini-3.8-flash-lite-tts` | **`GenerateContent` API** (`ai.models.generateContent` with `responseModalities: ["AUDIO"]`) | Optional provider; AI music generation (`lyria-4`) is **excluded** from initial video release in favor of curated licensed music/SFX stems. |

---

## 6. Eligibility Probing, Resilience & Future Extensibility

1. **On-Demand / Startup `ModelEligibilityProbe` (Non-Blocking in Dev):**
   - In `offline_deterministic` mode, no network calls are made; `ProviderRouter` binds `DeterministicTestAdapters` immediately.
   - When `PROVIDER_RUNTIME_MODE=live`, `ModelEligibilityProbe` verifies configured ADC / API key access and regional endpoint reachability per configured model ID. If an optional higher-tier model (e.g., `gemini-4-carbon`) is unavailable on the account/region, `ProviderRouter` logs a structured warning and routes cleanly to verified `gemini-4-hydrogen`; if a required core capability has zero eligible live models, live job admission is halted with an actionable operator diagnostic rather than faking results.
2. **Anthropic Claude & External Video Plug-Ins:**
   - Future `ClaudeReasoningAdapter`, `ClaudeArtDirectionAdapter`, and external `VideoGenerationProvider` adapters plug directly into `ProviderRouter` without touching any of the 10 studio engines.
3. **Resilience & Schema Repair:**
   - Automatic 1-turn Zod validation repair on malformed JSON outputs + exponential backoff with jitter (`1s`, `3s`, `8s`) on transient `429`/`503` responses.
