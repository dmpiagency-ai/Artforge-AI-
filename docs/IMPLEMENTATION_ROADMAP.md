# ARTFORGE AI — Implementation Roadmap & Engineering Governance

**Document ID:** `DOC-10-IMPLEMENTATION-ROADMAP`  
**Version:** `1.1.0`  
**Status:** `Architecture Baseline — Reviewed & Corrected (Awaiting Task 02 Approval)`

---

## 1. Implementation Strategy

Implementation follows an **Offline-First, Benchmark-Driven, Risk-First Delivery Order**:
1. **100% Offline Development & Testing First:** Build and verify the entire platform locally using **Firebase Emulators** (Auth, Firestore, Storage), local `Sharp`/`SVG`/`FFmpeg`, and **Deterministic Offline Test Adapters**—requiring **zero paid API credentials** to boot the application or run `Vitest` suites.
2. **Mechanical Product Preservation & Empirical Threshold Calibration:** Preserve original product pixels via segmentation masks and deterministic `Sharp` compositing, then calibrate SSIM and visual quality thresholds empirically through benchmark tests rather than assuming unverified static constants.
3. **Measure Real Costs Before Monetizing:** Track exact token, image, video, TTS, and Cloud Run compute consumption via `usageEvents` + internal test quotas first; define trial allowances and billing tiers only after empirical unit costs are measured.
4. **Studio Web UI Built Over Verified Contracts:** Implement the 4-step React SPA after backend pipelines and `CreativeDirectionCardDTO` contracts are battle-tested.

---

## 2. Revised Dependency-Ordered Implementation Sequence

```mermaid
flowchart TD
    P0["Phase 0: Offline-First Monorepo,\nShared Zod Contracts & Emulator Setup"] --> P1["Phase 1: Persistence, Security Rules, Quarantine,\nInternal Quotas, usageEvents & Card Catalog API"]
    P1 --> P2["Phase 2: Provider Ports, Offline Test Adapters\n& Configurable Google Live Routing (ADC + APIs)"]
    P2 --> P3["Phase 3: Core Studio Engines, Mask-Locked Sharp\nCompositing, SVG Typography & QC Benchmark Harness"]
    P3 --> P4["Phase 4: Orchestrator & Static/Campaign Pipelines\n(Artistic Design, Performance Ads, Corporate Static)"]
    P4 --> P5["Phase 5: Storytelling, Motion, Curated Licensed\nAudio Library, Optional TTS & FFmpeg Video Pipelines"]
    P5 --> P6["Phase 6: Studio React SPA\n(4-Step UX & Visual Direction Cards)"]
    P6 --> P7["Phase 7: Benchmark-Driven Cloud Run Sizing,\nEmpirical Cost Audit & Monetization Calibration"]
```

---

### Phase 0 — Offline-First Monorepo Foundation, Shared Zod Contracts & Emulators
- **Scope:**
  - Initialize `package.json` (`npm workspaces`: `packages/shared`, `apps/backend`, `apps/web`), `tsconfig.base.json` (`strict: true`), module boundary lint rules, and `Vitest`.
  - Implement all shared **Zod** contracts in `packages/shared` (`CreativeDirectionCardDTO`, `VisualAnalysisProfile`, `ArtDirectionBrief`, `DesignBlueprint`, `CampaignPlan`, `StoryPackage`, `MotionTimelineSpec`, `GenerationJob`, `QualityReport`, `UsageEvent`).
  - Implement non-blocking `RuntimeConfig` supporting `PROVIDER_RUNTIME_MODE=offline_deterministic` (default—boots and runs tests with zero API keys) and `PROVIDER_RUNTIME_MODE=live` (strict live mode that refuses to fake production generations).
  - Configure `firebase.json` for local Firebase Auth, Firestore, and Storage Emulators.
- **Exit Criteria:** Application boots cleanly offline without any external credentials; `npm test` validates 100% of Zod domain contracts.

### Phase 1 — Persistence, Security Rules, Quarantine Intake, Internal Quotas & Card Catalog
*(Note: Transactional `CreditWalletService` and fixed public trial credit grants are explicitly excluded from Phase 1.)*
- **Scope:**
  - Deploy and test `firestore.rules`, `firestore.indexes.json`, and `storage.rules` against Firebase Emulators.
  - Implement `InternalQuotaAndRateLimitService` (`/users/{uid}.quotaPolicy`: daily test caps, concurrency slots, rate limits, `liveProvidersAuthorized` flag) and `UsageTelemetryService` (`/usageEvents/{eventId}`).
  - Implement `AssetIntakeService`: signed quarantine upload session, magic-byte & `64 MP` pixel-bomb guard, `Sharp` `sRGB` lossless re-encode + EXIF strip, brand-logo SVG AST sanitizer, and SHA-256 hashing.
  - Implement `CreativeDirectionCatalogService` & `GET /api/v1/creative-directions` serving validated `CreativeDirectionCardDTO[]`.
- **Exit Criteria:** Emulator security tests verify zero client write access, cross-tenant read isolation, quota/rate-limit enforcement, and upload payload sanitization.

### Phase 2 — Hexagonal Provider Layer, Offline Deterministic Adapters & Google API/ADC Routing
- **Scope:**
  - Define the 7 core provider interfaces (`Vision`, `Reasoning`, `ArtDirection`, `ImageGeneration`, `ImageEditing`, `VideoGeneration`, `QualityEvaluation`) plus the optional specialized `SpeechSynthesisProvider` (`TTS`).
  - Implement **`DeterministicTestAdapters`** (tagged `isSyntheticTestFixture: true`) enabling full offline local pipeline execution and deterministic CI tests.
  - Implement configurable **Google Live Adapters** (`@google/genai`) with **Google Cloud ADC / Service Identity** and scoped Secret Manager API-key support (never assuming a single `GEMINI_API_KEY` covers all models, and strictly isolated from Antigravity coding-model access):
    - Reasoning/Vision/ArtDirection/QC via **`GenerateContent` API**: **`gemini-4-hydrogen`** prepared as initial candidate; `gemini-4-neon` and `gemini-4-carbon` configurable after `ModelEligibilityProbe` confirms account/regional eligibility.
    - Nano Banana (`gemini-nano-banana-3`, `gemini-nano-banana-2.1`) routed accurately across supported **`GenerateContent` and `Interactions` APIs**.
    - Video (`gemini-omni-1.2-flash`) routed strictly via the **`Interactions` API**.
    - Optional TTS (`gemini-3.8-flash-tts`) routed strictly via the **`GenerateContent` API**.
  - Implement `ProviderRouter` enforcing zero fake fallback in `live` mode, 1-turn Zod JSON repair, backoff/retry, and `/usageEvents` emission.
- **Exit Criteria:** 100% of provider & router unit/integration tests pass offline; optional gated live eligibility probe verifies configured endpoints when live credentials/ADC are supplied.

### Phase 3 — Core Studio Engines, Deterministic Product-Pixel Compositing & Fidelity Benchmark Suite
- **Scope:**
  - Commit open-source studio `.ttf`/`.otf` font files and `opentype.js` glyph-width line wrapper.
  - Implement `VisualIntelligenceEngine` (mode-scoped SHA-256 cache), `ArtDirectionEngine`, `DesignBlueprintEngine`, `ImageTransformationEngine` (**preserving original product pixels mechanically through segmentation masks and deterministic `Sharp` compositing**), `GraphicRenderingEngine` (`SVG` `<tspan>` layout + live luminance WCAG contrast guard + Z-sandwich `Sharp.composite()`), and `CreativeQualityControlEngine`.
  - Build the **Product Fidelity & Visual Quality Benchmark Harness**: measures masked SSIM, alpha-edge halo delta, color cast, and contrast across benchmark product categories (opaque packaging, glass, metal, soft goods) to calibrate `QualityCalibrationProfile` thresholds empirically.
- **Exit Criteria:** Offline tests pass deterministically; benchmark harness produces calibrated threshold profiles and proves original product pixels/logos remain intact without relying on SSIM as a preservation crutch.

### Phase 4 — Central Orchestrator & Static / Campaign Creative Direction Pipelines
- **Scope:**
  - Build `CreativeIntelligenceOrchestrator` (idempotent Firestore worker leases, DAG checkpoint resume, bounded `maxRepairAttempts = 2` targeted repair loop, bounded `Sharp` cache settings, mandatory `/tmp/artforge-jobs/{jobId}` `finally` cleanup).
  - Implement `CreativeDirectionPlugin` canons, rules, and pipelines for:
    - `ARTISTIC_GRAPHIC_DESIGN` (`4K` Z-sandwich editorial poster + `SVG`).
    - `PERFORMANCE_MARKETING` (shared single cutout + 3 parallel commercial angle ads via `CampaignIntelligenceEngine`).
    - `CORPORATE_CREATIVE_ADS` (static master + editable `SVG` path).
  - Wire `POST /api/v1/jobs` -> task dispatcher (local offline runner & Google Cloud Tasks push) -> `POST /internal/worker/jobs/:jobId/execute`.
- **Exit Criteria:** Complete job lifecycles, crash-checkpoint resumes, and zero-fake live-mode failure guards pass automated `Vitest` + Emulator suites.

### Phase 5 — Storytelling, Motion, Curated Licensed Audio Library, Optional TTS & FFmpeg Video
- **Scope:**
  - Integrate the **curated, commercially licensed music and sound-effects stem library** (`/audioLibraryTracks` metadata + pre-analyzed audio stems; **zero AI music generation in v1**).
  - Implement shell-free `FFmpegRunner` (`child_process.spawn`, `-protocol_whitelist file,pipe`, `xfade`, graphic overlays, music ducking under optional TTS, EBU R128 `-14 LUFS` `loudnorm`, `+faststart` H.264 MP4) and `ffprobe` validator.
  - Implement `StorytellingEngine`, `MotionDesignEngine`, and `VideoProductionEngine` (integrating `gemini-omni-1.2-flash` via `Interactions` API and optional `SpeechSynthesisProvider` via `GenerateContent` API, with clean caption/music fallback when TTS is disabled).
  - Complete pipelines for `CINEMATIC_PRODUCT_FILM`, `CORPORATE_CREATIVE_ADS` (motion spot), and `MICRO_DRAMA_PRODUCT_STORY`.
- **Exit Criteria:** End-to-end MP4 deliverables pass `ffprobe` audio/video stream compliance and storyboard continuity gates both offline (deterministic video/audio fixtures) and in gated live runs.

### Phase 6 — Studio Web Client (`apps/web`)
- **Scope:**
  - Build the 4-step React 19 + Vite SPA (Asset Upload, Visual Creative Direction Cards Grid backed by `GET /api/v1/creative-directions`, Real-Time Firestore Job Progress View, and Deliverable Review/Export Studio).
- **Exit Criteria:** Seamless end-to-end studio workflow verified locally against Firebase Emulators and staging APIs.

### Phase 7 — Benchmark-Driven Cloud Run Sizing, Live Cost Audit & Monetization Calibration
- **Scope:**
  - Author `Dockerfile.api` and `Dockerfile.worker` (Node 22 Debian-slim + static `FFmpeg 8.x` + `fontconfig` + bundled studio fonts).
  - Deploy to Cloud Run starting with **small baseline configurations** (`1 vCPU / 512 MiB` for `artforge-api`; `1–2 vCPU / 1–2 GiB`, `concurrency: 1` for `artforge-worker`) + dual Cloud Tasks queues + GCS 24h/7d lifecycle rules.
  - Execute live benchmark suites across all 5 Creative Directions to profile peak container RSS memory, latency, quality threshold calibration, and empirical `/usageEvents` unit costs.
  - Adjust worker vCPU/RAM tiers **only where benchmark data justifies promotion**, curate real visual card showcase assets, and define trial allowances and commercial pricing from measured cost distributions.

---

## 3. Minimal, Justified Dependency Manifest

| Package | Workspace | Justification |
| :--- | :--- | :--- |
| `zod` | `packages/shared`, `backend`, `web` | Single runtime & compile-time schema authority for APIs, Firestore docs, config, and structured LLM JSON outputs. |
| `@google/genai` | `apps/backend` | Official Google GenAI SDK supporting both `GenerateContent` and `Interactions` APIs with GCP ADC/Vertex and API-key auth. |
| `google-auth-library` | `apps/backend` | Explicit Google Cloud ADC / Workload Service Identity & Cloud Tasks OIDC token verification. |
| `firebase-admin` | `apps/backend` | Server-side Auth, App Check, Firestore transactions, and Storage access (seamless Emulator & Live switching). |
| `@google-cloud/tasks` | `apps/backend` | Enqueuing OIDC-authenticated async generation jobs in live cloud deployments. |
| `@google-cloud/secret-manager` | `apps/backend` | Optional live-mode loading of capability-scoped provider API secrets. |
| `sharp` | `apps/backend` | `libvips`/`librsvg` image sanitation, alpha matting, deterministic original-pixel mask compositing, luminance/SSIM stats, and SVG rasterization. |
| `opentype.js` | `apps/backend` | Deterministic font glyph-width measurement for exact `<tspan>` SVG line wrapping across Windows and Linux. |
| `file-type` | `apps/backend` | Magic-byte binary inspection during upload quarantine verification. |
| `svgo` / `isomorphic-dompurify` | `apps/backend` | AST-level sanitization of user-uploaded `.svg` brand logos against XXE/SSRF. |
| `p-limit` | `apps/backend` | Bounded concurrency control for parallel variant/shot generation. |
| `fastify` (or `hono`) | `apps/backend` | Low-overhead TypeScript HTTP server for `artforge-api` and `artforge-worker`. |
| `firebase`, `react`, `react-dom` | `apps/web` | Studio SPA, Auth session, and read-only Firestore live job status listeners. |
| `vitest`, `typescript`, `firebase-tools` | Root `devDependencies` | Offline unit/integration testing and local Firebase Emulator Suite execution. |

---

## 4. Updated Technical Risks & Mitigations

| Risk ID | Risk Description | Mitigation Embedded in Architecture |
| :--- | :--- | :--- |
| **R-01** | **Product Identity / Label Distortion** | Preserve original product pixels mechanically via segmentation masks and deterministic `Sharp` compositing; use benchmark-calibrated SSIM and visual checks strictly as verification metrics. |
| **R-02** | **Regional or Account Ineligibility for Specific Google Models** | Keep Gemini 4 Carbon for Antigravity engineering while configuring `gemini-4-hydrogen` as initial runtime candidate; verify regional/account access via `ModelEligibilityProbe` and support GCP ADC/Service Identity + per-capability credentials. |
| **R-03** | **API Surface Mismatch Across Multimodal Models** | Explicit per-model routing in `GoogleAdapters`: Nano Banana via supported `GenerateContent` & `Interactions` APIs, Omni Video via `Interactions` API, and optional TTS via `GenerateContent` API. |
| **R-04** | **Local Dev Blocked by Missing Paid Credentials — Or Fake Outputs Leaking to Prod** | `offline_deterministic` default mode boots and tests 100% offline on Firebase Emulators; `live` mode disables test adapters completely and fails explicitly rather than faking production generations. |
| **R-05** | **Container Memory Pressure on Smaller Cloud Run Workers** | Start at `1–2 vCPU / 1–2 GiB` (`concurrency: 1`) with bounded `sharp.cache`, sequential stream processing, and mandatory `finally` `/tmp` cleanup; scale upward only on benchmark evidence. |
| **R-06** | **Mispriced Public Credits Before Knowing True Unit Economics** | Omit `CreditWalletService` and fixed trial grants in Phase 1; measure actual token, image, video, TTS, storage, and compute costs via `/usageEvents` before setting public allowances or pricing. |

---

> **ARCHITECTURE REVIEW & CORRECTION COMPLETE:**  
> All ten architecture specifications are synchronized at `v1.1.0`. No implementation code has been started. Standing by for explicit approval to begin **Task 02 (Phase 0 Implementation)**.
