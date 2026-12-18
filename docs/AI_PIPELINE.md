# ARTFORGE AI — AI Orchestration & Execution Pipelines

**Document ID:** `DOC-06-AI-PIPELINE`  
**Version:** `1.1.0`  
**Status:** `Architecture Baseline — Reviewed & Corrected`

---

## 1. Central Creative Intelligence Orchestrator

The **Central Creative Intelligence Orchestrator** (`apps/backend/src/orchestrator/`) is a stateless, checkpoint-driven **Directed Acyclic Graph (DAG) Runner** hosted inside `artforge-worker`.

### 1.1 Responsibilities of the Orchestrator
1. **Idempotent Lease Management:** Claims a time-bounded worker lease (`leaseExpiresAt = now + 5m`, renewed via heartbeat) on `/jobs/{jobId}` inside a Firestore transaction so duplicate Cloud Tasks deliveries never execute twice.
2. **Stage Checkpointing & Resume:** Before executing any DAG node, the Orchestrator checks `/jobs/{jobId}/checkpoints/{stageId}`. If a transient worker preemption or upstream `503` causes Cloud Tasks to retry the job, already-completed stages (such as `VisualAnalysis` or 4 out of 5 generated storyboard keyframes) are loaded from Firestore/Storage **without re-billing AI providers**.
3. **Bounded Parallel Fan-Out:** Executes independent subtasks concurrently with `p-limit` concurrency guards (e.g., generating 3 `PERFORMANCE_MARKETING` angle plates or 4 `MICRO_DRAMA` shot clips in parallel, capped at concurrency `3` per job).
4. **Targeted Self-Repair Loop:** Consumes `QualityReport.repairDirectives` and re-executes **only** the defective downstream stage/item (`maxRepairAttempts = 2`), keeping deterministic Graphic Rendering repairs free of AI token cost.

```mermaid
sequenceDiagram
    participant API as artforge-api
    participant FS as Cloud Firestore
    participant CT as Cloud Tasks
    participant ORCH as Orchestrator (artforge-worker)
    participant ENG as Specialized Engines (1..9)
    participant QC as QualityControlEngine (10)

    API->>FS: Transaction: Check Test Quota/Concurrency + Create Job (QUEUED)
    API->>CT: Enqueue Task (Cloud Tasks Live | Local Dispatcher Offline)
    API-->>Client: 202 Accepted { jobId, status: "QUEUED", runtimeMode }

    CT->>ORCH: POST /internal/worker/jobs/{jobId}/execute
    ORCH->>FS: Acquire Idempotent Lease -> Status: ANALYZING
    loop For each DAG Stage in Direction Topology
        ORCH->>FS: Check Stage Checkpoint
        alt Checkpoint Exists
            ORCH->>ORCH: Hydrate Cached Stage Output
        else Execute Stage
            ORCH->>ENG: Run Engine(s) with Scoped Context
            ENG-->>ORCH: Typed Output + ProviderUsageMetrics
            ORCH->>FS: Save Checkpoint + Record usageEvents + Update Status
        end
    end

    ORCH->>QC: Audit Candidate Deliverables (Attempt 1)
    QC-->>ORCH: QualityReport
    alt Verdict == AUTO_REPAIR (up to 2 attempts)
        ORCH->>FS: Status: REPAIRING
        ORCH->>ENG: Re-run ONLY Targeted Stage/Variant/Shot
        ORCH->>QC: Re-Audit Repaired Deliverable
    end

    alt Final Verdict == PASS (or Best Candidate >= Calibrated Floor)
        ORCH->>FS: Transaction: Release Concurrency Slot + Finalize usageEvents + Status: COMPLETED
    else Hard Floor Breach / Live Provider Unavailable / Unrecoverable Error
        ORCH->>FS: Transaction: Release Concurrency Slot + Record Error + Status: FAILED
    end
    ORCH->>ORCH: Wipe /tmp/artforge-jobs/{jobId}
```

---

## 2. Shared Intake & Pre-Flight Stage (All Directions)

Before branching into direction-specific pipelines, every job executes **Stage 0 (Asset Hydration & Cached Perception)**:

| Sub-step | Input | Processing & Validation | Output | Failure Handling |
| :--- | :--- | :--- | :--- | :--- |
| **0.1 Asset Fetch & Verify** | `sourceAssetId` | Downloads verified `SourceAsset` from Firebase Storage (or Storage Emulator offline) into `/tmp/artforge-jobs/{jobId}/input.png`; confirms `status === "VERIFIED"`, dimensions `>= 512x512`, `<= 8192x8192`. | Local `Buffer` + metadata | Reject immediately (`INVALID_SOURCE_ASSET`), release concurrency slot, do not retry. |
| **0.2 Cached Visual Analysis** | `sha256Hash` + `Buffer` | Looks up `/visualAnalyses/{sha256Hash}` (scoped by `runtimeMode`). On cache miss, runs `VisualIntelligenceEngine` (`Sharp` stats + `VisionProvider`, initial live candidate `gemini-4-hydrogen` via `GenerateContent` API), validates against `VisualAnalysisProfileSchema`, and caches result. | `VisualAnalysisProfile` | Retry transient `429/503` (3x); if `runtimeMode === "live"` and credentials/eligibility are missing, fail immediately (`LIVE_PROVIDER_UNAVAILABLE`)—never fake production results. |
| **0.3 Cached Subject Cutout** | `SourceAsset` + `VisualAnalysisProfile` | If `isolatedSubjectAssetPath` is not yet cached on `SourceAsset` (and direction preserves product pixels), runs `ImageEditingProvider.segmentSubject` (`gemini-nano-banana-3` via `Interactions`/`GenerateContent` API) + `Sharp` alpha cleanup and saves cutout + binary mask to Storage. | `ProductCutoutPlate` + `BinaryMaskPng` | If alpha mask coverage `< 3%` or `> 96%` of frame, flag ambiguous segmentation and fallback to full-frame reference anchoring. |

---

## 3. Execution Pipeline Specifications by Creative Direction

---

### 3.1 Pipeline 1: `CINEMATIC_PRODUCT_FILM`

**Objective:** Transform a static product image into a 6–15 second luxury commercial film with hero stills and branded end-slate.

```mermaid
flowchart LR
    S0["Stage 0:\nVisual Analysis &\nProduct Cutout"] --> S1["Stage 1:\nCinematography\nArt Direction"]
    S1 --> S2["Stage 2:\nSensory Shot Plan\n(2-3 Shots) & Blueprint"]
    S2 --> S3["Stage 3:\nHero Keyframe Synthesis\n(Nano Banana 3 + Mask)"]
    S3 --> S4["Stage 4:\nEnd-Slate SVG &\nMotion Timeline"]
    S4 --> S5["Stage 5:\nClip Generation (Omni 1.2)\n& FFmpeg Mastering"]
    S5 --> S6["Stage 6:\nCinematic Quality\nControl & Repair"]
```

| Stage | Engine(s) | Inputs | Outputs | Validations & Dependencies | Failure / Repair Handling |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Cinematography Direction** | `ArtDirectionEngine` | `VisualAnalysisProfile`, Film Canon, `BrandKit` | `ArtDirectionBrief` (lens, rim/key lighting, atmosphere, color LUT mood) | Lighting key direction must align within `+-30 deg` of product highlights. | Schema retry (1x) via `ProviderRouter`. |
| **2. Sensory Shot Plan & Blueprint** | `StorytellingEngine` + `DesignBlueprintEngine` | `ArtDirectionBrief`, target aspect ratio (`16:9` or `9:16`) | 2–3 shot `StoryPackage` + hero & end-card `DesignBlueprint` | Total duration constrained to `6s–15s`; final shot must hold `HERO_FOCUS`. | Clamp shot durations deterministically if sum exceeds limit. |
| **3. Hero Keyframe Synthesis** | `ImageTransformationEngine` | `ProductCutoutPlate`, `BinaryMaskPng`, Shot Specs | 2–3 `2K`/`4K` Keyframe `PNG` plates | Deterministically composites original `ProductCutoutPlate` pixels via `Sharp` mask onto synthesized scene plates; verifies benchmark-calibrated SSIM & edge-matting metrics before spending video tokens! | **Early Gate:** Re-composite/inpaint defective keyframe *before* calling expensive video model. |
| **4. End-Slate & Motion Choreography** | `GraphicRenderingEngine` + `MotionDesignEngine` | End-card `DesignBlueprint`, `StoryPackage` | Transparent End-Slate `SVG`/`PNG` + `MotionTimelineSpec` (with curated licensed music/SFX selection) | WCAG contrast check on brand tagline/logo lockup; verifies selected licensed audio track matches target duration. | Auto-adjust end-card backdrop scrim deterministically. |
| **5. Video Synthesis & FFmpeg Mastering** | `VideoProductionEngine` | Keyframe `PNG`s, `MotionTimelineSpec`, End-Slate, Licensed Audio Stems | Master `MP4` (`1080p`/`24fps`, `-14 LUFS`) + Hero Stills | Synthesizes clips via `gemini-omni-1.2-flash` (`Interactions` API), mixes curated commercially licensed music/SFX stems (plus optional TTS via `gemini-3.8-flash-tts` `GenerateContent` API); `ffprobe` verifies stream integrity. | Retry failed single shot clip (max 2x); re-mux deterministically in FFmpeg. |
| **6. Quality Audit** | `CreativeQualityControlEngine` | `SourceAsset`, Master `MP4` + extracted frames, Rubric | `QualityReport` + finalized `GeneratedAsset[]` | Clears benchmark-calibrated thresholds for product integrity, motion continuity, and lighting realism. | Re-generate only outlier shot clip or re-run FFmpeg end-card overlay. |

---

### 3.2 Pipeline 2: `CORPORATE_CREATIVE_ADS`

**Objective:** Produce an authoritative, brand-safe static key visual (`PNG`), editable vector layout (`SVG`), and subtle animated corporate campaign spot (`MP4`).

```mermaid
flowchart LR
    S0["Stage 0:\nVisual Analysis &\nProduct Cutout"] --> S1["Stage 1:\nBrand Art Direction &\nExecutive Copy"]
    S1 --> S2["Stage 2:\nSwiss Grid\nDesign Blueprint"]
    S2 --> S3["Stage 3:\nClean Studio Plate\n(Nano Banana 3)"]
    S3 --> S4["Stage 4:\nVector SVG Typography\n& Sharp Master Composite"]
    S4 --> S5["Stage 5:\nSubtle Parallax & Kinetic\nCorporate Motion (MP4)"]
    S5 --> S6["Stage 6:\nBrand & WCAG\nQuality Control"]
```

| Stage | Engine(s) | Inputs | Outputs | Validations & Dependencies | Failure / Repair Handling |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Brand Art Direction & Copy** | `ArtDirectionEngine` + `CampaignIntelligenceEngine` | `VisualAnalysisProfile`, Corporate Canon, `BrandKit` (parallel after Stage 0) | `ArtDirectionBrief` + single authoritative `CampaignPlan` | Copy tone validator rejects sensationalist punctuation/all-caps spam; enforces `BrandKit` hex colors. | Deterministic punctuation sanitizer + 1x copy refinement. |
| **2. Swiss Grid Blueprint** | `DesignBlueprintEngine` | `ArtDirectionBrief`, `CampaignPlan`, Aspect Ratio | `DesignBlueprint` (`>= 35%` negative space safe zone, logo clear-space) | Strict geometric non-overlap validation between product, copy blocks, and logo clear-space. | Auto-reflow grid archetype to `SPLIT_ASYMMETRIC` if vertical space is tight. |
| **3. Clean Studio Scene Plate** | `ImageTransformationEngine` | `ProductCutoutPlate`, `BinaryMaskPng`, `DesignBlueprint` | `2K`/`4K` Studio `ScenePlate` (`PNG`) | Verifies low high-frequency noise inside `negativeSpaceSafeZones` via `Sharp` edge-density check. | Apply subtle directional studio gradient wash over copy safe zone if noisy. |
| **4. Vector SVG & Master Composite** | `GraphicRenderingEngine` | `ScenePlate`, `DesignBlueprint`, `BrandLogo` | Master Corporate Ad `PNG` + Editable `SVG` Overlay | `Delta-E <= 2.0` on brand hex colors; WCAG AA contrast `>= 4.5:1` (`7:1` target). | Zero-token deterministic SVG font-size/scrim adjustment. |
| **5. Corporate Motion Spot** | `MotionDesignEngine` + `VideoProductionEngine` | `ScenePlate`, `ProductCutoutPlate`, SVG Layers, Licensed Audio Stem | 6–10s Animated Campaign `MP4` (`30fps`) | Uses deterministic multi-plane camera push + eased SVG typography entrance (or subtle `gemini-omni-1.2-flash` `Interactions` API ambient light motion on background plate while keeping product pixels composited cleanly) + curated licensed corporate audio bed. | Fallback from AI background motion to pure deterministic 2.5D parallax motion in FFmpeg if Omni clip exhibits background drift. |
| **6. Quality Audit** | `CreativeQualityControlEngine` | `SourceAsset`, Master `PNG`, `SVG`, `MP4` | `QualityReport` | Clears benchmark-calibrated thresholds for brand coherence, masked product SSIM/edge cleanliness, and WCAG contrast `>= 4.5:1`. | Targeted Stage 4 (SVG) or Stage 5 (FFmpeg) re-render. |

---

### 3.3 Pipeline 3: `PERFORMANCE_MARKETING`

**Objective:** Maximize conversion ROI by generating a **3-variation commercial ad pack** (distinct sales angles) while performing product analysis and segmentation **only once**.

```mermaid
flowchart LR
    S0["Stage 0:\nSingle Visual Analysis\n& Single Cutout"] --> S1["Stage 1:\nConversion Art Direction &\n3-Angle Campaign Matrix"]
    S1 --> S2["Stage 2:\n3 Distinct Conversion\nDesign Blueprints"]
    S2 --> V1["Stage 3a (Parallel):\nVariant 1 Plate + SVG"]
    S2 --> V2["Stage 3b (Parallel):\nVariant 2 Plate + SVG"]
    S2 --> V3["Stage 3c (Parallel):\nVariant 3 Plate + SVG"]
    V1 & V2 & V3 --> S4["Stage 4:\nPer-Variant Conversion\nQuality Control"]
```

| Stage | Engine(s) | Inputs | Outputs | Validations & Dependencies | Failure / Repair Handling |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Conversion Strategy & 3 Angles** | `CampaignIntelligenceEngine` + `ArtDirectionEngine` | `VisualAnalysisProfile` (including `existingAdClaims` diagnosis), Offer Hint | `CampaignPlan` with 3 distinct angles (`Direct Benefit`, `Problem/Solution`, `Social Proof/Offer`) + `ArtDirectionBrief` | Validates semantic distinctness across the 3 headlines and enforces `<= 7 words` per hook headline. | Truncate/regenerate overflowing variant copy via `gemini-4-hydrogen`. |
| **2. Multi-Variant Blueprints** | `DesignBlueprintEngine` | `CampaignPlan` (3 variants), Target Aspect Ratio (`4:5` or `9:16`) | 3 distinct `DesignBlueprint` documents | Enforces paid-social UI exclusion zones (Reels/TikTok caption & icon safe margins) and product area `>= 28%`. | Deterministic bounding-box inset clamp. |
| **3. Parallel Variant Production** | `ImageTransformationEngine` + `GraphicRenderingEngine` (fan-out `concurrency = 3`) | Shared `ProductCutoutPlate` + Variant `DesignBlueprint` | 3 Master Ad `PNG`s + 3 `SVG` overlays + Structured Ad Copy JSON | Uses `gemini-nano-banana-2.1` (fast multi-variant efficiency) + `Sharp` locked-cutout compositing so product identity stays `100%` identical across all 3 ads! | Isolate failure: if Variant 2 fails synthesis, retry only Variant 2. |
| **4. Per-Variant Quality Audit** | `CreativeQualityControlEngine` | `SourceAsset`, 3 Candidate `PNG`s, Rubric | Per-variant `QualityReport` | CTA pill contrast `>= 4.5:1`, zero hallucinated background gibberish text, hook legibility `>= 0.88`. | Repair only the failing variant (`targetId = variantId`). |

---

### 3.4 Pipeline 4: `MICRO_DRAMA_PRODUCT_STORY`

**Objective:** Produce an emotionally engaging 15–30 second character-driven narrative short film (`MP4`) complete with script, dialogue, and 4–6 sequential storyboard frames (`PNG`).

```mermaid
flowchart LR
    S0["Stage 0:\nVisual Analysis &\nProduct Cutout"] --> S1["Stage 1:\nScreenplay, Characters\n& 4-6 Shot Storyboard Spec"]
    S1 --> S2["Stage 2:\nCharacter Continuity\nAnchor Synthesis"]
    S2 --> S3["Stage 3:\nSequential Storyboard\nFrames (Nano Banana 2.1)"]
    S3 --> S4["Stage 4:\nShot Video Synthesis,\nDialogue TTS & FFmpeg Edit"]
    S4 --> S5["Stage 5:\nNarrative & Continuity\nQuality Control"]
```

| Stage | Engine(s) | Inputs | Outputs | Validations & Dependencies | Failure / Repair Handling |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Micro-Drama Script & Shot Design** | `StorytellingEngine` (configurable `ReasoningProvider`: initial candidate `gemini-4-hydrogen`; `neon`/`carbon` when eligible) + `ArtDirectionEngine` | `VisualAnalysisProfile`, Premise Hint, Micro-Drama Canon | `StoryPackage` (Logline, 1–2 `CharacterContinuityAnchor` specs, 4–6 `StoryShotSpec`s, dialogue) + `ArtDirectionBrief` | Total duration `15s–30s`; dialogue `<= 2.2 words/sec`; at least 1 `PRODUCT_CATALYST` and 1 `HERO_REVEAL` shot. | Re-balance dialogue word count if pacing budget exceeded. |
| **2. Character Anchor Synthesis** | `ImageTransformationEngine` (`gemini-nano-banana-3`) | `CharacterContinuityAnchor` descriptions + `ArtDirectionBrief` | Reference portrait `PNG` per character stored in job scratch storage | Confirms clear facial/wardrobe visibility and lighting mood match. | Regenerate character anchor (1x) if occluded. |
| **3. Multi-Reference Storyboard Frames** | `ImageTransformationEngine` (`gemini-nano-banana-2.1` multi-reference fusion) + `DesignBlueprintEngine` | `CharacterContinuityAnchor` PNGs + `SourceAsset` / `ProductCutoutPlate` + `StoryShotSpec[]` | 4–6 sequential `2K` Storyboard `PNG`s | Injects `[CharacterAnchorPNG, SourceProductPNG, PreviousShotPNG]` (within `2.1`'s 14-reference limit) and composites original `ProductCutoutPlate` on `HERO_REVEAL` frames. | **Storyboard Continuity Gate:** Quick `QualityEvaluationProvider` (`gemini-4-hydrogen`+) check across all 4–6 stills *before* video generation; regenerate any mismatched frame. |
| **4. Video Clips, Licensed Score, Optional TTS & Master Edit** | `MotionDesignEngine` + `VideoProductionEngine` | Verified Storyboard `PNG`s, `StoryPackage` dialogue, Curated Licensed Music/SFX | 4–6 `MP4` clips (`gemini-omni-1.2-flash` via `Interactions` API) + curated licensed music/SFX bed + optional TTS dialogue (`gemini-3.8-flash-tts` via `GenerateContent` API when enabled) + Stitched Master `MP4` + `.vtt` captions | `FFmpeg` synchronizes optional TTS durations to shot cut points, ducks licensed music bed, normalizes audio to `-14 LUFS`, and appends clean brand end-card. | Retry individual failed shot clip; degrade cleanly to subtitle captions + licensed score if optional TTS is disabled. |
| **5. Narrative & Continuity Audit** | `CreativeQualityControlEngine` | `SourceAsset`, Storyboard `PNG`s, Master `MP4` | `QualityReport` + Exportable Storyboard + Script + Video Bundle | Clears benchmark-calibrated thresholds for cross-shot character continuity, product catalyst fidelity, and audio/video stream sync. | Re-synthesize single outlier shot clip and re-stitch in FFmpeg. |

---

### 3.5 Pipeline 5: `ARTISTIC_GRAPHIC_DESIGN`

**Objective:** Transform a raw product photo or generic AI image into a gallery-grade `4K` editorial poster (`PNG`) and layered vector/graphic composition (`SVG` + plates).

```mermaid
flowchart LR
    S0["Stage 0:\nVisual Analysis &\nPrecision Cutout"] --> S1["Stage 1:\nEditorial / Avant-Garde\nArt Direction"]
    S1 --> S2["Stage 2:\nZ-Depth Poster\nDesign Blueprint"]
    S2 --> S3["Stage 3:\nArtistic Background &\nStylized Plates (4K)"]
    S3 --> S4["Stage 4:\nZ-Sandwich SVG +\nForeground Cutout Composite"]
    S4 --> S5["Stage 5:\nEditorial Composition\nQuality Control"]
```

| Stage | Engine(s) | Inputs | Outputs | Validations & Dependencies | Failure / Repair Handling |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. Editorial Art Direction** | `ArtDirectionEngine` + optional `CampaignIntelligenceEngine` (poster title/colophon) | `VisualAnalysisProfile`, Editorial/Poster Canon | `ArtDirectionBrief` (duotone/editorial palette, display font pairing, texture treatment) | Validates palette contrast harmony between midground display type and background art plate. | Adjust display typography hex value for figure-ground separation. |
| **2. Z-Depth Poster Blueprint** | `DesignBlueprintEngine` | `ArtDirectionBrief`, Aspect Ratio (`2:3` or `4:5` default) | `DesignBlueprint` (`EDITORIAL_POSTER_OVERLAP` grid with background, midground display SVG, foreground subject, top colophon SVG) | Ensures `criticalIdentityZones` (brand logo on product) sit on the *foreground* layer above overlapping display type, never obscured. | Promote product layer above display type automatically if identity zone intersects. |
| **3. Artistic Plate Synthesis & 4K Upscale** | `ImageTransformationEngine` (`gemini-nano-banana-3`) | `SourceAsset`, `ProductCutoutPlate`, `ArtDirectionBrief` | `4K` Background Art Plate + Color-Graded `4K` Foreground Subject Plate (plus optional `Nano Banana 3` layered SVG motif) | `Sharp` matches foreground subject color temperature/grain to the artistic background plate so cutout never looks pasted-on. | Adjust `Sharp.modulate()` / tint curve on foreground cutout edge blend. |
| **4. Multi-Layer Z-Sandwich Render** | `GraphicRenderingEngine` | `4K` Background Plate, Midground Display `SVG`, `4K` Subject Cutout, Top Metadata `SVG` | `4K` Master Poster `PNG` + Full Layered `SVG` & Clean Plates Archive | Verifies crisp `4K` (`e.g., 2560x3840`) vector rasterization and zero jagged alpha halo around foreground subject overlap. | Apply `0.8px` inner alpha choke + color decontamination pass in `Sharp`. |
| **5. Artistic Quality Audit** | `CreativeQualityControlEngine` | `SourceAsset`, `4K` Master `PNG`, `SVG` | `QualityReport` | Compositional balance `>= 0.85`, edge matting cleanliness `>= 0.90`, typographic kerning/clipping `100%` clean. | Deterministic Stage 4 layer re-composite or Stage 3 background regeneration. |

---

## 4. Asynchronous Execution Guarantees & Failure Matrix

| Failure Scenario | Detection Mechanism | Automated Recovery Action | User & Quota / Telemetry Impact |
| :--- | :--- | :--- | :--- |
| **Worker Container Crash / Cloud Run Preemption** | Cloud Tasks HTTP timeout (`504` / connection reset) + expired `leaseExpiresAt` | Cloud Tasks automatically redelivers task; new worker acquires lease and resumes from last persisted Firestore `PipelineCheckpoint`. | Seamless resume; zero duplicate provider calls; user sees uninterrupted progress. |
| **Missing Live Credentials or Ineligible Model in `live` Mode** | `ProviderRouter` live eligibility / auth check (`401`, `403`, `404`, unconfigured ADC/key) | Fail immediately without faking production output (`LIVE_PROVIDER_UNAVAILABLE` / `MODEL_NOT_ELIGIBLE`); never fall back to offline test fixtures in `live` mode. | Clear diagnostic status; active concurrency slot released immediately; zero fake deliverables stored. |
| **Provider Rate Limit (`429`) or Transient Outage (`503`)** | `ProviderRouter` HTTP status inspector | In-process exponential backoff (`1s, 3s, 8s`) -> fallback across verified eligible live models (e.g., `neon` -> `hydrogen`) -> if still down, return `503` to Cloud Tasks for queued backoff retry (up to 4 task attempts over 10 min). | Delayed completion; if outages exceed max retry window, transitions to `FAILED` and releases user concurrency/test-quota slot. |
| **Malformed Structured JSON from LLM** | `ZodError` inside `ReasoningProvider` / `VisionProvider` | 1 automatic repair prompt sending exact Zod field errors; if second attempt fails, verified fallback model invocation. | Transparent internal recovery (`< 3s` added latency); metered in `usageEvents`. |
| **Safety Policy Block by Upstream AI Model** | Provider `finishReason === "SAFETY"` / content filter error | Halt immediately (do not waste retries); log sanitized reason code (`CONTENT_POLICY_BLOCKED`); transition job to `FAILED`. | Immediate clear message to user; active concurrency slot released. |
| **Quality Gate Below Calibrated Threshold After 2 Repair Loops** | `CreativeQualityControlEngine` (`attemptNumber === 3`) | If best candidate clears benchmark-calibrated hard floor, deliver best candidate flagged with `qualityWarning`; if below hard floor, mark `FAILED`. | Prevents shipping corrupted/warped deliverables; records full `usageEvents` telemetry for rubric calibration. |
