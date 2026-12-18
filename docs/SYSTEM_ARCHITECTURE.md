# ARTFORGE AI — Master System Architecture

**Document ID:** `DOC-02-SYSTEM-ARCHITECTURE`  
**Version:** `1.1.0`  
**Status:** `Architecture Baseline — Reviewed & Corrected`

---

## 1. Existing Environment & Repository Inspection Report

Before designing the system architecture, a comprehensive inspection of the host environment and workspace was performed:

### 1.1 Repository Findings
- **Pre-Existing Codebase:** None. No existing `artforge-ai` repository, source code, Firebase configuration, or package manifest existed in the workspace or local drives (`C:\`, `D:\`, `F:\`).
- **Workspace Initialization:** A clean project root has been established at `C:\Users\Admin\.gemini\antigravity\scratch\artforge-ai` containing `/docs` only (zero placeholder code files, per execution rules).
- **Reusable Components:** Greenfield architecture; no legacy technical debt or broken code to migrate.

### 1.2 Host Toolchain Verification
| Tool / Binary | Host Status | Version Detected | Compatibility Assessment |
| :--- | :--- | :--- | :--- |
| **Operating System** | Installed | Windows (x64) | Local dev host; production target is Linux x64 containers (Cloud Run). Cross-platform path handling (`node:path`) and Docker parity required. |
| **Node.js** | Installed | `v26.15.0` | Compatible with modern ESM TypeScript, native `fetch`, Web Streams, and `@google/genai`. Production containers should pin **Node.js 22 LTS** (or current Active LTS) for deterministic native addon (`sharp`) prebuilds. |
| **NPM** | Installed | `11.21.3` | Native `npm workspaces` fully supported—eliminates need for extra monorepo orchestrators (Turborepo/Nx) at initial launch. |
| **Git** | Installed | `2.55.0.windows.1` | Ready for repository initialization and CI/CD triggers. |
| **FFmpeg** | Installed | `8.1.1-full_build` | Verified on host (`libx264`, `libvpx-vp9`, `aac`, filtergraphs available). Production Cloud Run worker Dockerfile must pin `ffmpeg` 7.x/8.x static build for identical filter behavior. |
| **Firebase CLI** | Not Installed | `NOT FOUND` | Must be added as a pinned devDependency (`firebase-tools`) or installed during Phase 1 bootstrap for local Firebase Emulator Suite (Auth, Firestore, Storage). |

---

## 2. Architectural Style & Guiding Principles

ARTFORGE AI adopts a **Modular Monorepo with a Split Control-Plane / Execution-Plane Cloud Architecture**, structured internally around **Hexagonal Architecture (Ports & Adapters)** and **DAG-Based Pipeline Orchestration**.

### 2.1 Core Architectural Tenets
1. **Strict Separation of Concerns:** Business domain rules, AI orchestration, creative direction knowledge bases, provider SDK adapters, raster image processing, vector graphic rendering, video assembly, persistence, and security live in isolated modules with explicit TypeScript contracts.
2. **Hybrid Generative + Deterministic Media Processing:** Generative models (`Nano Banana 3`, `Nano Banana 2.1`, `Gemini Omni Flash 1.2`) synthesize scenes, lighting, creative concepts, and motion clips, while deterministic engines (`Sharp` + `SVG` + `FFmpeg`) preserve exact product pixels, render razor-sharp typography/logos, enforce safe zones, and master video/audio streams.
3. **Zero Client-Side AI Access:** The React frontend is strictly a presentation and state-observation client. It never holds AI API keys, never constructs prompts, and never mutates job statuses or usage/quota records.
4. **Offline-First Development Without Paid Credentials (Zero Fake Production Outputs):** Initial development and automated tests run completely offline using **Firebase Emulators** and **deterministic test provider adapters**—paid API credentials are **not** required to start the application or run tests. Live provider calls activate only when credentials/ADC and billing are explicitly configured. Conversely, live production environments forbid test adapters and never fake successful production generations when credentials or model permissions are missing.
5. **Small-Scale Launch Practicality, Global Extensibility:** Uses serverless scale-to-zero infrastructure (Firebase + Cloud Run + Cloud Tasks) with benchmark-driven container sizing starting from small configurations so idle cost is near zero at launch, while stateless worker horizontal scaling and provider routing support global throughput without architectural rewrites.

---

## 3. High-Level System Topology

```mermaid
flowchart TB
    subgraph Client["Client Tier (Firebase Hosting + CDN)"]
        WEB["React SPA (TypeScript + Vite)\nUpload -> Select Card -> Generate -> Review"]
    end

    subgraph SecurityEdge["Identity & Edge Security"]
        FBAUTH["Firebase Authentication\n(ID Tokens + Custom Claims)"]
        APPCHK["Firebase App Check\n(reCAPTCHA Enterprise)"]
    end

    subgraph ControlPlane["Control Plane — Cloud Run: artforge-api"]
        APIGW["REST API & SSE Gateway\n(Auth, Rate Limit, Zod Validation)"]
        CATSVC["Creative Direction Catalog Service\n(Public Card DTO Projection)"]
        PROJSVC["Project & Asset Intake Service\n(Signed Upload URLs, Quarantine Validation)"]
        JOBSVC["Job Admission, Rate Limit & Quota Service\n(Internal Test Quotas, Concurrency, Idempotency)"]
    end

    subgraph AsyncQueue["Asynchronous Dispatch"]
        CTASKS["Google Cloud Tasks\n(Queues: interactive-jobs, heavy-video-jobs)\nOIDC Authenticated Push + Retries"]
    end

    subgraph ExecutionPlane["Execution Plane — Cloud Run: artforge-worker (Benchmark-Sized)"]
        ORCH["Central Creative Intelligence Orchestrator\n(DAG Runner, State Machine, Checkpointing)"]
        
        subgraph SpecializedEngines["10 Specialized Creative & Media Engines"]
            E1["1. Visual Intelligence"]
            E2["2. Art Direction"]
            E3["3. Design Blueprint"]
            E4["4. Campaign Intelligence"]
            E5["5. Storytelling"]
            E6["6. Image Transformation (Sharp + AI)"]
            E7["7. Graphic Rendering (SVG + Sharp)"]
            E8["8. Motion Design"]
            E9["9. Video Production (AI + Licensed Audio + FFmpeg)"]
            E10["10. Creative Quality Control"]
        end

        ROUTER["Provider Abstraction & Cost Router\n(Offline Deterministic Mode | Live Mode)"]
    end

    subgraph Providers["AI Providers (Google Cloud ADC / Service Identity + Scoped Secrets)"]
        GEMINI["Google Gemini 4 (GenerateContent API)\nInitial: gemini-4-hydrogen\n(neon / carbon configurable when eligible)"]
        NANOB["Nano Banana Image (GenerateContent & Interactions APIs)\n(gemini-nano-banana-3 / 2.1)"]
        OMNIVID["Gemini Omni Video (Interactions API)\n(gemini-omni-1.2-flash)"]
        TTS["Optional TTS (GenerateContent API)\n(gemini-3.8-flash-tts)"]
        OFFLINE["Deterministic Test Adapters\n(Local Offline Dev & CI Only)"]
        FUTURE["Future Plug-in Providers\n(Claude, External Video APIs)"]
    end

    subgraph DataTier["Persistence & Asset Storage (Firebase Emulators Offline | GCP Live)"]
        FS["Cloud Firestore\n(Projects, Jobs, Blueprints, Stories, QC, Quotas, usageEvents)"]
        GCS["Firebase Storage (GCS)\n(Quarantine, Inputs, Cutouts, Licensed Audio Library, Exports, Card Media)"]
        SECRETS["GCP Workload ADC + Secret Manager\n(Optional Offline; Required for Live Mode)"]
    end

    WEB -->|HTTPS + Bearer JWT| APIGW
    WEB -.->|Read-Only Real-time Listener| FS
    WEB -->|Direct Signed PUT / CDN GET| GCS
    FBAUTH --> APIGW
    APPCHK --> APIGW

    APIGW --> CATSVC
    APIGW --> PROJSVC
    APIGW --> JOBSVC

    JOBSVC -->|Transactional Enqueue| FS
    JOBSVC -->|Dispatch Task| CTASKS
    CTASKS -->|OIDC Push POST /internal/worker/execute| ORCH

    ORCH --> SpecializedEngines
    SpecializedEngines --> ROUTER
    ROUTER --> SECRETS
    ROUTER --> GEMINI
    ROUTER --> NANOB
    ROUTER --> OMNIVID
    ROUTER -.-> TTS
    ROUTER -.-> OFFLINE
    ROUTER -.-> FUTURE

    ORCH --> FS
    SpecializedEngines --> GCS
```

---

## 4. Technology Stack Evaluation & Selection

Every technology requested for evaluation was assessed against ARTFORGE AI's functional requirements, binary compatibility, operational cost, and maintainability.

| Layer | Selected Technology | Decision & Architectural Justification | Rejected / Deferred Alternatives |
| :--- | :--- | :--- | :--- |
| **Language** | **TypeScript (5.7+, strict mode)** | End-to-end static typing across frontend, backend API, worker pipelines, and Zod runtime contracts. Prevents schema drift across 10 engines. | Python split-stack (rejected for v1: adds dual-language DTO duplication; Node.js handles `Sharp`, `FFmpeg`, and `@google/genai` natively). |
| **Runtime** | **Node.js 22 LTS (Production Docker) / >=22 locally** | Verified native `fetch`, Web Streams, async I/O concurrency for multi-provider orchestration, and prebuilt `libvips` binaries for `Sharp`. | Node 26 in prod containers (avoid non-LTS in production Docker images to ensure prebuilt native `sharp` binary stability). |
| **Frontend** | **React 19 + Vite** | Fast SPA sufficient for the 4-step studio UX (Upload, Card Grid, Progress View, Asset Review). No SSR complexity required behind authenticated studio routes. | Next.js SSR (unnecessary server overhead when backend already runs as dedicated Cloud Run API + Firebase Hosting CDN). |
| **Compute Hosting** | **Google Cloud Run** (`artforge-api` + `artforge-worker`) | **Selected over Firebase Cloud Functions alone.** Cloud Run provides full Dockerfile control over `FFmpeg 8.x`, `librsvg`, `fontconfig`, and curated `.ttf`/`.otf` brand font packs; allows benchmark-driven vCPU/RAM sizing starting from small configurations (`1 vCPU / 512 MiB` API, `1–2 vCPU / 1–2 GiB` initial worker baseline) and scaling upward only as measured; scales to 0 when idle. | **Firebase Cloud Functions (alone):** Restricted OS binary/font customization, less predictable memory tuning for raster/FFmpeg pipelines. |
| **Async Job Queue** | **Google Cloud Tasks** (Cloud) + **Local In-Process/HTTP Task Runner** (Offline Dev) | Native serverless HTTP push to `artforge-worker` with OIDC auth, configurable concurrency limits, rate-limit throttling, deduplication, and exponential backoff—zero Redis idle cost (`$0` fixed cost at launch) while working 100% offline in local dev. | BullMQ + Cloud Memorystore Redis (incurs `$35–$50+/mo` minimum fixed Redis cost even at zero traffic). |
| **Authentication** | **Firebase Authentication** (Live & Emulator) | Managed email/password, Google OAuth, JWT verification via `firebase-admin`, custom claims, and seamless local Auth Emulator parity. | Custom JWT auth (high security risk, zero differentiating value). |
| **Database** | **Cloud Firestore (Native Mode & Emulator)** | Document model aligns naturally with hierarchical studio aggregates (`projects -> jobs -> blueprints / stories / qualityReports`), supports atomic transactions for job leases and internal quota counters, records immutable `usageEvents`, and provides real-time client listeners. | PostgreSQL / Cloud SQL (adds always-on instance cost + connection pooling ops for launch; Firestore scales from `$0` seamlessly). |
| **Object Storage** | **Firebase Storage (GCS & Storage Emulator)** | Signed V4 upload/download URLs (and local emulator equivalents), lifecycle rules for auto-purging `/quarantine` and `/intermediate` plates, hosting for curated licensed music/SFX stems, and CDN caching for Creative Direction Card media. | S3 (adds cross-cloud egress fees against Cloud Run + Google AI endpoints in GCP). |
| **Reasoning & Vision AI** | **Google Gemini API (`@google/genai` `GenerateContent` API)** | **Production vs. IDE Separation:** Antigravity engineering uses Gemini 4 Carbon when available, whereas production runtime prepares **`gemini-4-hydrogen`** as the initial accessible reasoning/vision candidate, with `gemini-4-neon` and `gemini-4-carbon` configurable per verified account/regional eligibility. Authenticated via GCP ADC/Service Identity or scoped API credentials. | Assuming `gemini-4-carbon`/`neon` universal availability or assuming one `GEMINI_API_KEY` unlocks all models; deprecated `@google/generative-ai`. |
| **Image Synthesis & Editing** | **Nano Banana Models (`gemini-nano-banana-3`, `gemini-nano-banana-2.1`)** | Configurable models routed correctly across supported **`GenerateContent` and `Interactions` APIs**: native alpha transparency, object segmentation, layer decomposition, hard-mask editing, multi-reference consistency, 2K/4K/8K upscaling, and layered SVG output. | Standalone self-hosted ComfyUI GPU clusters at launch (high idle GPU burn; pluggable later behind `ImageGenerationProvider`). |
| **Video, TTS & Audio** | **Gemini Omni Flash (`gemini-omni-1.2-flash` via `Interactions` API)** + **Curated Licensed Music/SFX Library** + **Optional TTS (`gemini-3.8-flash-tts` via `GenerateContent` API)** | `gemini-omni-1.2-flash` generates 3–15s keyframe-anchored clips via the `Interactions` API. Video soundtracks mix a **curated, commercially licensed music & SFX stem library** via `FFmpeg`; `gemini-3.8-flash-tts` is kept strictly as an optional `SpeechSynthesisProvider`. | **AI Music Generation (`lyria-4`) in v1** (explicitly excluded from first video release to reduce cost, latency, and licensing variance); deprecated `veo-3.1-*`. |
| **Image Processing** | **Sharp (`libvips`)** | High-speed C-backed streaming image resizing, ICC color profile normalization (`sRGB`), alpha channel extraction, hard-mask generation, perceptual hashing/pixel stats, and multi-layer RGBA compositing with 10x lower memory footprint than Canvas/ImageMagick. | Jimp / node-canvas (too slow or high memory for 4K/8K studio composites). |
| **Graphic Rendering** | **Deterministic SVG Compiler + Sharp (`librsvg`) + Bundled Fonts** | Compiles `DesignBlueprint` grids, typography (`<text>`/`<tspan>` with deterministic line measurement), badges, and vector logos into clean `.svg` documents, then rasterizes and composites onto art plates via `Sharp` while also preserving editable `.svg` exports. | Raw AI pixel text rendering for body copy/CTAs (unacceptable spelling/kerning failure risk). |
| **Video Assembly** | **FFmpeg (8.x static binary via `child_process.spawn` wrapper)** | Deterministic multi-shot concatenation, xfade transitions, PNG/SVG overlay burning, audio ducking & EBU R128 loudness normalization (`loudnorm`), color grading LUTs, and web-optimized MP4 (`+faststart`) muxing. Using typed `spawn` argument arrays (never `fluent-ffmpeg`, which is deprecated/unmaintained, and never shell string interpolation) ensures security and maintainability. | `fluent-ffmpeg` npm wrapper (officially archived/deprecated; thin internal typed `FFmpegRunner` over `spawn` is safer and dependency-free). |
| **Validation** | **Zod** | Single source of truth for API payloads, environment secrets, Firestore document parsing, and structured LLM JSON output schemas. | Joi / Yup (inferior TypeScript type inference). |
| **Testing** | **Vitest** | Fast native TypeScript/ESM unit, contract, and pipeline fixture testing with built-in mocking for AI providers and Firebase emulators. | Jest (slow ESM/TS transform overhead). |

> **Compatibility Verification Note — SVG Fonts in Sharp/Cloud Run:**  
> `Sharp`'s `librsvg` renderer resolves `<text font-family="...">` via OS `fontconfig`. In our `artforge-worker` Dockerfile, we explicitly install `fontconfig` and bundle a curated commercial-free studio font library (e.g., *Inter*, *Plus Jakarta Sans*, *Playfair Display*, *Space Grotesk*, *JetBrains Mono*, *Fraunces*, *Bebas Neue*) into `/usr/share/fonts/artforge/` and run `fc-cache -fv` at build time. Furthermore, SVG `<text>` does not natively auto-wrap paragraphs across versions of `librsvg` (`SVG 1.1`); therefore, `GraphicRenderingEngine` performs deterministic glyph-width line breaking into explicit `<tspan x="..." dy="...">` elements before passing SVG XML to `Sharp`.

---

## 5. Planned Monorepo Directory Structure

No source code files are created in this phase. Upon implementation approval, the repository will follow this modular structure:

```text
artforge-ai/
├── docs/                                   # Master Architecture Specification (Current Phase)
│   ├── PRODUCT_SPEC.md
│   ├── SYSTEM_ARCHITECTURE.md
│   ├── DOMAIN_MODEL.md
│   ├── AI_PROVIDER_ARCHITECTURE.md
│   ├── CREATIVE_DIRECTION_ENGINE.md
│   ├── AI_PIPELINE.md
│   ├── DATABASE_SCHEMA.md
│   ├── SECURITY_MODEL.md
│   ├── COST_AND_SCALABILITY.md
│   └── IMPLEMENTATION_ROADMAP.md
├── package.json                            # NPM Workspaces root manifest
├── tsconfig.base.json                      # Strict shared TypeScript compiler config
├── firebase.json                           # Hosting, Firestore rules/indexes, Storage rules, Emulators
├── firestore.rules                         # Deny-by-default ownership & server-only write rules
├── firestore.indexes.json                  # Composite indexes for jobs, assets, usage queries
├── storage.rules                           # Upload path, MIME, and size enforcement rules
├── packages/
│   └── shared/                             # Pure TS + Zod contracts shared by web, api, worker
│       ├── package.json
│       └── src/
│           ├── contracts/                  # CreativeDirectionCardDTO, ProjectDTO, JobDTO, ApiErrors
│           ├── domain/                     # Enums, state machine transitions, rubric thresholds
│           └── schemas/                    # Blueprint, VisualAnalysis, Storyboard, QualityReport Zod schemas
├── apps/
│   ├── web/                                # React 19 + Vite SPA (Studio Client — built in later phase)
│   │   ├── package.json
│   │   └── src/
│   │       ├── api/                        # Typed API client & Firestore status subscribers
│   │       ├── features/                   # intake/, directions/, generation/, review/
│   │       └── auth/                       # Firebase Auth session context
│   └── backend/                            # Unified Node.js + TS backend (builds api & worker entrypoints)
│       ├── package.json
│       ├── Dockerfile.api                  # Lightweight Node 22 Alpine image for artforge-api
│       ├── Dockerfile.worker               # Node 22 Debian-slim + FFmpeg 8 + Sharp + Fontconfig + Studio Fonts
│       └── src/
│           ├── entrypoints/
│           │   ├── api-server.ts           # Control Plane HTTP server (Cloud Run: artforge-api)
│           │   └── worker-server.ts        # Execution Plane Cloud Tasks receiver (Cloud Run: artforge-worker)
│           ├── config/                     # Non-blocking offline/live mode config, ADC & optional Secret Manager loader
│           ├── security/                   # Firebase JWT middleware, App Check, OIDC task verifier, SSRF/file sanitizer
│           ├── domain/                     # Pure business entities, internal test quotas, usage tracking, job state guards
│           ├── persistence/                # Firestore repositories & Firebase Storage asset manager (Emulator + Live)
│           ├── providers/                  # Hexagonal AI Provider Interfaces & Concrete Adapters
│           │   ├── interfaces/             # Vision, Reasoning, ArtDirection, ImageGen, ImageEdit, VideoGen, QualityEval, optional TTS
│           │   ├── deterministic/          # Offline deterministic test adapters (zero API keys needed for local dev/tests)
│           │   ├── router/                 # API surface router (GenerateContent vs Interactions), eligibility check, usage metering
│           │   ├── google/                 # Gemini 4 (Hydrogen+), Nano Banana 3/2.1, Omni 1.2 Flash, 3.8 Flash TTS (ADC + Key)
│           │   └── anthropic/              # Future Claude adapter slot
│           ├── directions/                 # The 5 Creative Direction Plugins, Knowledge Bases & Rubrics
│           │   ├── registry.ts
│           │   ├── cinematic-product-film/
│           │   ├── corporate-creative-ads/
│           │   ├── performance-marketing/
│           │   ├── micro-drama-product-story/
│           │   └── artistic-graphic-design/
│           ├── orchestrator/               # Central Creative Intelligence Orchestrator & DAG Executor
│           ├── engines/                    # 10 Independent Specialized Creative & Media Engines
│           │   ├── visual-intelligence/
│           │   ├── art-direction/
│           │   ├── design-blueprint/
│           │   ├── campaign-intelligence/
│           │   ├── storytelling/
│           │   ├── image-transformation/
│           │   ├── graphic-rendering/
│           │   ├── motion-design/
│           │   ├── video-production/
│           │   └── quality-control/
│           └── media/                      # Deterministic Sharp compositors, SVG compiler, licensed audio library, FFmpeg runner
└── tests/                                  # Cross-package integration, golden blueprint, & emulator security tests
```

---

## 6. Module Boundaries & Dependency Rules

To prevent spaghetti coupling as ARTFORGE AI grows, strict inward dependency arrows are enforced via TypeScript project references and lint boundaries:

```mermaid
flowchart TD
    EP["Entrypoints (api-server / worker-server)"] --> ORCH["Creative Intelligence Orchestrator"]
    EP --> DOM["Business Domain & Policies"]
    ORCH --> DIR["Creative Direction Registry & Profiles"]
    ORCH --> ENG["10 Specialized Engines"]
    ENG --> PROV_IF["Provider Interfaces (Ports)"]
    ENG --> MEDIA["Deterministic Media Runtime (Sharp / SVG / FFmpeg)"]
    ENG --> DOM
    PROV_ADAPT["Concrete AI Adapters (Gemini 4 / Nano Banana / Claude)"] -.->|Implements| PROV_IF
    REPO["Persistence Adapters (Firestore / Storage)"] -.->|Implements| DOM
```

### Boundary Enforcement Rules
1. **Engines Never Import Concrete Provider SDKs:** No engine inside `src/engines/*` may `import { GoogleGenAI } from "@google/genai"`. Engines depend exclusively on `VisionProvider`, `ArtDirectionProvider`, `ImageGenerationProvider`, `ImageEditingProvider`, `VideoGenerationProvider`, `ReasoningProvider`, or `QualityEvaluationProvider`.
2. **Orchestrator Owns Execution Flow; Directions Own Creative Rules:** The `CreativeIntelligenceOrchestrator` knows *how* to execute DAG stages, checkpoint progress, track budgets, and trigger bounded repair loops, but delegates *what* creative constraints, knowledge base rules, and rubric weights apply to the active `CreativeDirectionProfile`.
3. **Media Processors Are Stateless & Local-Disk Scoped:** `Sharp` and `FFmpeg` utilities operate inside an isolated per-job ephemeral working directory (`/tmp/artforge-jobs/{jobId}`), which is guaranteed to be wiped inside a `finally` block after uploading verified outputs to Firebase Storage (preventing Cloud Run in-memory `/tmp` exhaustion).
4. **Persistence Isolation:** Engines receive typed inputs (buffers/local staged paths + domain structs) and return typed outputs; the Orchestrator coordinates reading/writing checkpoints to Firestore and assets to Storage so engines remain 100% unit-testable with `Vitest` without a live database.

---

## 7. Control Plane vs. Execution Plane Communication

### 7.1 Synchronous Control Plane (`artforge-api`)
Handles low-latency (`< 300ms`) operations:
- `GET /api/v1/creative-directions` — Serves cached `CreativeDirectionCardDTO[]`.
- `POST /api/v1/projects` — Creates project container.
- `POST /api/v1/assets/upload-session` — Validates quota and returns a V4 Signed `PUT` URL targeting `/quarantine/{userId}/{assetId}` in Firebase Storage.
- `POST /api/v1/assets/:assetId/finalize` — Inspects magic bytes with `Sharp`, strips EXIF GPS/PII, checks dimensions, computes SHA-256 content hash (for deduplication/caching), and promotes the file to `/users/{userId}/projects/{projectId}/inputs/{assetId}`.
- `POST /api/v1/jobs` — Validates request via Zod, enforces rate limits, concurrency caps, and internal test quotas in Firestore, verifies that live provider mode has valid credentials/eligibility (refusing to fake live production runs), creates `GenerationJob` in `QUEUED` state, and dispatches the task to Google Cloud Tasks (or the local task runner in offline emulator mode).

### 7.2 Asynchronous Execution Plane (`artforge-worker`)
Handles long-running (`15s–180s`) compute and AI orchestration:
- `POST /internal/worker/jobs/:jobId/execute` — Accepts requests **only** from Google Cloud Tasks in cloud deployments (verified via Google OIDC JWT + dedicated `cloud-tasks-invoker` service account) or the local emulator dispatcher in offline dev mode.
- Acquires an idempotent Firestore lease on `jobId` (protecting against duplicate task deliveries).
- Executes the direction-specific DAG across the specialized engines, updating semantic stage progress (`ANALYZING` -> `PLANNING` -> `PRODUCING_MEDIA` -> `COMPOSING_GRAPHICS` -> `PRODUCING_VIDEO` -> `EVALUATING_QUALITY` -> `COMPLETED`) in Firestore.
- Records immutable `usageEvents` (tokens, image resolutions, video seconds, TTS usage, worker compute duration, and measured cost) and atomically releases the user's active concurrency slot upon `COMPLETED` or `FAILED`.
