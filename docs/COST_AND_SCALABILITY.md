# ARTFORGE AI — Cost Optimization, Resource Sizing & Scalability Architecture

**Document ID:** `DOC-09-COST-AND-SCALABILITY`  
**Version:** `1.1.0`  
**Status:** `Architecture Baseline — Reviewed & Corrected`

---

## 1. Cost-First Engineering Philosophy

Multimodal creative platforms face three primary unit-economics risks:
1. Redundant perception and foreground segmentation on the same uploaded product photo across variations or retries.
2. Invoking expensive video synthesis models on flawed keyframes, or spending AI tokens to fix simple typographic/contrast issues.
3. Over-provisioning cloud worker containers (`vCPU` / `GiB`) or inventing arbitrary public credit prices before measuring real workload resource consumption.

ARTFORGE AI addresses all three through **deduplicated DAG caching**, **benchmark-driven Cloud Run sizing starting from small configurations**, and **empirical `usageEvents` cost accounting prior to public monetization**.

---

## 2. Seven Architectural Cost-Control & Deduplication Mechanisms

1. **Mode-Scoped SHA-256 Perception & Cutout Caching:**
   - `/visualAnalyses/{sha256Hash}_{runtimeMode}` caches `VisualAnalysisProfile` per unique image hash so testing multiple Creative Directions or generating 3 `PERFORMANCE_MARKETING` variations runs `VisionProvider` only once (`$0` marginal vision cost on subsequent runs).
   - `cutouts/{sha256Hash}/` stores the verified RGBA `ProductCutoutPlate` and binary protection mask once per uploaded product photo.
2. **Early Keyframe Quality Gate Before Video Synthesis:**
   - `CINEMATIC_PRODUCT_FILM` and `MICRO_DRAMA_PRODUCT_STORY` verify composite product integrity and storyboard character continuity on still frames *before* invoking `gemini-omni-1.2-flash` (`Interactions` API), preventing wasted per-second video synthesis charges.
3. **Zero-Token Deterministic Typography & Compositing Repairs:**
   - Contrast, font-sizing, brand hex `Delta-E`, logo clear-space, and alpha-edge compositing adjustments re-run only `GraphicRenderingEngine` (`SVG` + `Sharp`) locally at `$0.00` AI API cost.
4. **Curated Licensed Music & SFX Library (`$0` Marginal AI Music Cost):**
   - Video directions use a curated, commercially licensed music and sound-effects stem library mixed via `FFmpeg` rather than per-job AI music generation, eliminating audio-generation latency and per-run music API fees.
5. **DAG Stage Checkpointing:**
   - Completed stage outputs are persisted under `/generationJobs/{jobId}/checkpoints/{stageId}` so Cloud Tasks retries after transient `503` errors or container preemptions never re-bill completed AI calls.
6. **Initial `gemini-4-hydrogen` Reasoning Baseline & Context Caching:**
   - Using `gemini-4-hydrogen` (`GenerateContent` API) as the initial production reasoning/vision/QC candidate keeps token costs and latency low, while Gemini API Context Caching reduces repeated direction-canon input token charges where supported.
7. **Automated Storage Lifecycle Hygiene:**
   - GCS Object Lifecycle rules automatically purge `/quarantine/` objects after **24 hours** and heavy `/intermediate/{jobId}/` plates/raw clips after **7 days**.

---

## 3. Actual Cloud Compute, Storage & AI API Cost Breakdown

Public credit wallets, fixed trial grants (no premature 25-credit public allowance), and retail subscription tiers are **intentionally deferred** until real per-direction costs are measured across benchmark runs. Every cost component is metered transparently as follows:

### 3.1 Cloud Infrastructure Cost Components (GCP Pay-As-You-Go)

| Infrastructure Resource | Billing Dimension & GCP Free Tier Baseline | Reference Unit Rate (Region Tier 1, e.g., `us-central1`) | Cost Behavior at Launch (`min-instances: 0`) |
| :--- | :--- | :--- | :--- |
| **Cloud Run Compute** (`artforge-api` & `artforge-worker`, CPU allocated during request) | First `180,000 vCPU-sec` + `360,000 GiB-sec` + `2M requests` free/month | `~$0.000024 / vCPU-sec` and `~$0.0000025 / GiB-sec`; `$0.40 / 1M requests` | **`$0.00` when idle.** A 45s worker job on a `1 vCPU / 1 GiB` baseline container consumes `~45 vCPU-s` + `45 GiB-s` (`~$0.0012` raw compute before free tier). |
| **Google Cloud Tasks** | First `1,000,000` task operations free/month | `$0.40 / 1,000,000` operations beyond free tier | Effectively **`$0.00/mo`** throughout initial launch & beta. |
| **Cloud Firestore** | `50,000` reads/day, `20,000` writes/day, `1 GiB` free | `$0.06 / 100k` reads, `$0.18 / 100k` writes, `$0.18 / GiB-mo` | ~8–15 document writes per job (`<$0.00003 / job`). |
| **Firebase Storage (GCS Standard)** | `5 GiB-mo` storage, `1 GiB/day` egress free (on eligible plans) | `~$0.020 / GiB-mo` storage; `$0.12 / GiB` internet egress (cached via CDN for public direction cards) | Intermediate plates auto-deleted at Day 7; final deliverables average `3–25 MB / job` (`<$0.0005 / job-month`). |
| **Secret Manager** | `6` active secret versions + `10,000` access ops free/month | `$0.06 / secret version / mo` + `$0.03 / 10k` accesses (cached in worker memory per instance boot) | **`<$0.50 / month`** fixed overhead. |

### 3.2 Metered AI API Cost Dimensions (Recorded in `/usageEvents`)

Because Google AI / Vertex AI pricing varies by model family, account tier, context caching hit rate, and resolution/duration, `ProviderRouter` computes `measuredOrEstimatedCostUsd` from configurable rate cards updated against live billing exports:

| Capability | Configured Model & API Surface | Metered Billing Units Captured in `usageEvents` | Typical Call Profile per First-Pass Job |
| :--- | :--- | :--- | :--- |
| **Perception, Art Direction, Copy/Script & QC** | `gemini-4-hydrogen` (`GenerateContent` API; configurable `neon`/`carbon` when eligible) | `uncachedInputTokens`, `cachedInputTokens`, `outputTokens` (per 1M token rate) | `2–4` structured calls (`~4K–18K` input tokens incl. image parts, `~1K–3K` JSON output tokens). |
| **Image Segmentation, Scene Synthesis & Upscaling** | `gemini-nano-banana-3` & `gemini-nano-banana-2.1` (`GenerateContent` & `Interactions` APIs) | `imagesGeneratedCount` stratified by `outputResolutionTier` (`1K`, `2K`, `4K`, `8K`) + multimodal input tokens | `1–2` calls for single graphic (`0` cutout call on cache hit); `3` `2.1` calls for Performance 3-pack; `4–6` `2.1` storyboard frames for Micro-Drama. |
| **Video Clip Synthesis** | `gemini-omni-1.2-flash` (`Interactions` API) | `videoSecondsGenerated` (e.g., `6s–15s` for Product Film; `15s–30s` total across shots for Micro-Drama) | Highest cost driver per job—protected by early keyframe gates and dedicated `cinematic-video-queue` throttling. |
| **Optional Voiceover (TTS)** | `gemini-3.8-flash-tts` (`GenerateContent` API — optional `SpeechSynthesisProvider`) | `audioCharactersSynthesized` / audio output tokens (`$0` when disabled or non-dialogue direction) | `0` calls on static/non-VO jobs; `1–4` short lines (`< 350 chars`) on narrated Micro-Drama jobs. |

---

## 4. Benchmark-Driven Cloud Run Sizing & Queue Isolation

### 4.1 Dual-Lane Google Cloud Tasks Isolation
To prevent multi-clip video jobs from delaying fast graphic design jobs, `artforge-api` routes tasks into two isolated queues:

```mermaid
flowchart LR
    API["artforge-api\n(Baseline: 1 vCPU / 512 MiB)"] -->|Static & Campaign Directions| Q1["Queue 1: interactive-design-queue\nMax Dispatch: 5/s | Max Concurrent: 15\nTask Timeout: 180s"]
    API -->|Film & Micro-Drama Directions| Q2["Queue 2: cinematic-video-queue\nMax Dispatch: 1/s | Max Concurrent: 5\nTask Timeout: 600s"]

    Q1 --> W1["Cloud Run: artforge-worker\n(Benchmark-Sized from Small Baseline)"]
    Q2 --> W1
```

### 4.2 Benchmark-Driven Container Sizing (Starting Small)
Rather than hardcoding heavy `4 vCPU / 8 GiB` worker containers upfront, ARTFORGE AI starts with **lean baseline configurations** and promotes memory/CPU tiers strictly on measured RSS memory and P90 latency benchmarks:

| Service | Initial Launch Baseline | Memory Hygiene & Concurrency Controls Enabling Small Containers | Benchmark Promotion Criteria (Scale Up Only If Triggered) |
| :--- | :---: | :--- | :--- |
| **`artforge-api`** | **`1 vCPU / 512 MiB`** (`concurrency: 25`, `min: 0`, `max: 10`) | Stateless JSON/JWT/Signed-URL control plane; zero `Sharp` 4K compositing or `FFmpeg` execution on API tier (upload finalize enforces streaming pixel-limit header inspection). | Promote to `1 vCPU / 1 GiB` only if P95 heap + RSS exceeds `360 MiB` under concurrent upload-finalize load. |
| **`artforge-worker`** | **`1 vCPU / 1 GiB`** (Static/2K) -> **`2 vCPU / 2 GiB`** (Initial Mixed Baseline, `concurrency: 1`, `min: 0`, `max: 10`) | 1. `concurrency = 1` isolates each job's RAM + `/tmp` working set.<br>2. `sharp.cache({ memory: 32, files: 0 })` & `sharp.concurrency(1)` caps `libvips` arena growth.<br>3. `FFmpeg` runs `-threads 2` with sequential stream cleanup and mandatory `finally` wipe of `/tmp/artforge-jobs/{jobId}`. | Profile peak container RSS (including tmpfs `/tmp` usage) across 20 benchmark runs per direction:<br>- Promote to `2 vCPU / 4 GiB` **only** if `4K` Z-sandwich compositing or 6-shot `FFmpeg` `xfade` exceeds `70%` of `2 GiB`.<br>- Split a dedicated `artforge-worker-video` service **only** if video jobs require higher CPU/RAM than static graphic jobs. |

---

## 5. Quotas, Rate Limits, Telemetry & Monetization Readiness

1. **Pre-Monetization Operational Protections (Phase 1+):**
   - **Internal Test Quotas (`/users/{uid}.quotaPolicy`):** Enforces configurable `dailyJobLimit`, `totalTestJobCap`, `concurrencyLimit`, and `liveProvidersAuthorized` without premature wallet/ledger overhead.
   - **Multi-Window API Rate Limits** on `artforge-api` + **Per-Job Cost Circuit Breaker** inside `ProviderRouter` (halting runaway repair loops if a job exceeds its configured call/cost ceiling).
   - **GCP Cloud Billing Budget Alerts** at `50%`, `80%`, and `100%` of monthly test/staging budget.
2. **Empirical Pricing Calibration Gate (Before Public Billing Launch):**
   - Run standardized benchmark suites across all 5 Creative Directions in `live` mode.
   - Aggregate `/usageEvents` (`P50`, `P90`, and `P99` total cost = AI API calls + repair rate overhead + Cloud Run `vCPU/GiB-seconds` + GCS storage) per direction.
   - Define trial allowances, credit weights, and paid plan tiers directly from measured unit economics.

---

## 6. Global Scalability Trajectory (Zero Domain Rewrite)

- **Stage 1 (Offline Dev & Initial Beta):** Offline Emulator + Deterministic Test Adapters locally; single-region scale-to-zero Cloud Run (`1 vCPU / 512 MiB` API, `1–2 vCPU / 1–2 GiB` worker baseline) + Cloud Tasks for live beta.
- **Stage 2 (Measured Commercial Launch):** Separate `worker-design` and `worker-video` Cloud Run services sized directly from Phase 7 benchmark profiles; add post-measurement billing/subscription adapter at the job-admission port.
- **Stage 3 (Global Scale):** Multi-region Cloud Run workers + regional Cloud Tasks + multi-provider active-active routing (`Google Gemini / Vertex ADC` + `Anthropic Claude` + external cinema video providers).
