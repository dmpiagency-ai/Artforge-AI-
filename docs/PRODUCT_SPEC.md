# ARTFORGE AI — Product Specification

**Document ID:** `DOC-01-PRODUCT-SPEC`  
**Version:** `1.1.0`  
**Status:** `Architecture Baseline — Reviewed & Corrected`

---

## 1. Product Vision & Studio Philosophy

**ARTFORGE AI** is an intelligent creative production platform that transforms ordinary inputs—raw smartphone product photographs, generic AI-generated images ("AI slop"), and underperforming static advertisements—into studio-grade graphic designs, multi-angle advertising campaigns, and cinematic product videos.

### 1.1 The Core Problem
Existing generative AI tools fail commercial creators in two opposite ways:
1. **Raw Prompt Tools** force non-directors to master cinematography, lighting physics, typographic hierarchy, and prompt engineering—yet still distort product logos, warp packaging geometry, and hallucinate unreadable text.
2. **Rigid Template Tools** paste flat cutouts onto generic stock layouts without understanding 3D product perspective, surface reflectivity, dramatic lighting, or narrative persuasion.

### 1.2 The ARTFORGE AI Paradigm: "Studio Complexity Behind Radical Simplicity"
ARTFORGE AI operates internally as an autonomous multi-disciplinary creative agency (Visual Analyst, Art Director, Layout Architect, Copywriter, Storyboard Director, Retoucher, Motion Designer, and Quality Director) hidden behind a four-step user workflow:

1. **Upload** an image or product asset (optionally adding brand name, tagline, or reference cues).
2. **Select** one of five specialized **Creative Directions** presented as visual showcase cards.
3. **Generate** — the platform autonomously analyzes the subject, plans art direction, executes a specialized multi-stage production pipeline, and runs automated quality control.
4. **Review & Export** studio-ready deliverables in production aspect ratios and formats (`PNG`, `JPG`, `SVG`, `MP4`, campaign bundles).

---

## 2. Target User Personas & Use Cases

| Persona | Typical Input | Primary Creative Directions | Expected Deliverable |
| :--- | :--- | :--- | :--- |
| **E-Commerce Brand Founder** | Smartphone photo of skincare bottle, watch, sneaker, or beverage | Cinematic Product Film, Performance Marketing | 9:16 & 16:9 product commercial video; high-converting Meta/TikTok ad set |
| **Performance Marketer / Growth Agency** | Existing weak ad creative or plain white-background SKU photo | Performance Marketing, Corporate Creative Ads | 3–6 commercial angle variations (hook, benefit badge, CTA, social proof layout) |
| **Corporate Marketing Team** | Product render or SaaS/hardware hero image + brand palette | Corporate Creative Ads | Brand-safe key visual, clean typographic grid poster, animated LinkedIn/display campaign |
| **Social Content Creator / D2C Storyteller** | Everyday consumer product photo | Micro-Drama Product Story | 15–30s multi-shot narrative short film with script, storyboard, characters, and organic product integration |
| **Independent Designer / Creative Director** | Raw AI-generated concept art or studio product shot | Artistic Graphic Design | Editorial poster, experimental typography composition, layered high-resolution artwork |

---

## 3. Core User Journey & Functional Scope

```mermaid
flowchart LR
    A["1. Asset Intake\nUpload Product / Weak Ad\n+ Optional Brand Context"] --> B["2. Direction Selection\nVisual Showcase Cards\n+ Format / Aspect Ratio"]
    B --> C["3. Autonomous Studio Execution\nAnalysis -> Art Direction -> Blueprint\n-> Synthesis -> Rendering -> QC"]
    C --> D["4. Review & Export\nInspect Deliverables, Storyboards,\nCopy Variants & Download"]
```

### 3.1 Step 1: Asset Intake
- **Required Input:** At least one primary visual asset (`PNG`, `JPEG`, `WebP`, up to `25 MB`, minimum `512x512 px`).
- **Input Classification (Automatic):** The system automatically classifies the uploaded asset into:
  - `RAW_PRODUCT_PHOTO` (needs background isolation, perspective matching, studio relighting).
  - `GENERIC_AI_IMAGE` (needs artifact diagnosis, composition restructuring, typographic/editorial elevation).
  - `WEAK_ADVERTISEMENT` (needs OCR extraction of existing claims, visual decluttering, hierarchy rebuild, stronger commercial framing).
- **Optional Lightweight Context (Zero Prompt Engineering Required):**
  - Product / Brand Name (text, max 80 chars).
  - Core Offer or Key Benefit (text, max 160 chars, optional — inferred or omitted if purely visual direction).
  - Brand Palette Override (up to 3 hex colors) & Optional Logo Upload (`SVG` or transparent `PNG`).
  - Target Aspect Ratio(s): `1:1` (Square), `4:5` (Social Feed), `9:16` (Vertical Reels/TikTok/Shorts), `16:9` (Widescreen Film), `2:3` (Editorial Poster).

### 3.2 Step 2: Creative Direction Selection (Visual Cards Requirement)
- Users browse **Visual Creative Direction Cards**, never raw prompt boxes or technical model selectors.
- Each card displays **real curated visual examples** (before/after comparisons, looping video previews or high-res posters), a clear **title**, a **short description**, **deliverable badges** (e.g., `15s Cinematic Video`, `3 Ad Variations`, `Editorial Poster`), and **production complexity / duration indicators** (public credit pricing is deferred until empirical generation costs are measured).
- Selecting a direction binds the generation job to a dedicated **Creative Direction Engine Profile** with its own domain knowledge base, pipeline graph, provider routing, and quality rubric.

### 3.3 Step 3: Autonomous Generation & Live Progress Stages
- Users click **Generate**. No technical parameters (CFG scale, seeds, sampler steps, negative prompts) are exposed.
- While processing asynchronously, the client receives studio-themed semantic stage updates (never raw LLM token streams or internal prompts):
  - *Analyzing product geometry & lighting...*
  - *Crafting art direction & layout blueprint...*
  - *Producing studio environment & compositing product...*
  - *Rendering typography & brand graphics...*
  - *Running studio quality inspection...*

### 3.4 Step 4: Review & Export
- Users receive verified final deliverables tailored to the chosen Creative Direction:
  - **Cinematic Product Film:** Master `MP4` video (`1080p` / `4K` upscale option), hero keyframe stills, shot list & camera/lighting breakdown.
  - **Corporate Creative Ads:** Master static key visuals (`PNG`), layered/vector overlay export (`SVG` + clean plate), and subtle motion ad (`MP4`).
  - **Performance Marketing:** Multi-angle ad variation pack (e.g., 3 distinct commercial hooks across selected aspect ratios) with structured headline/CTA breakdown.
  - **Micro-Drama Product Story:** Narrative short video (`MP4`), complete scene-by-scene visual storyboard frames, script & dialogue sheet.
  - **Artistic Graphic Design:** High-resolution editorial poster (`PNG` at `2K`/`4K`), vector graphic composition (`SVG`), and clean art plate.

---

## 4. The Five Core Creative Directions — Functional Specifications

### 4.1 Direction 1: `CINEMATIC_PRODUCT_FILM`
- **Creative Mandate:** Transform a static product image into a luxury commercial film (akin to high-end fragrance, watch, automotive, or beverage cinematography).
- **Internal Decisions Handled by AI:** Lens focal length equivalence (e.g., 85mm macro vs. 35mm anamorphic), three-point/rim lighting motivation, environmental atmosphere (caustics, mist, volumetric shafts, tactile surfaces), camera motion language (dolly push-in, orbital arc, rack focus), pacing, and curated commercially licensed music/SFX stem selection (no AI music generation in v1).
- **Primary Outputs:** 6–15 second cinematic product film (`MP4`, H.264/AAC), 3–4 art-directed hero keyframes (`PNG`), cinematographer notes summary.

### 4.2 Direction 2: `CORPORATE_CREATIVE_ADS`
- **Creative Mandate:** Produce authoritative, brand-safe enterprise and premium consumer advertising campaigns with Swiss/modernist typographic discipline, structured brand identity systems, and polished motion graphics.
- **Internal Decisions Handled by AI:** Brand color harmony, strict grid alignment, WCAG-compliant contrast zones, executive tone of voice, restrained motion curves, logo safe-zone enforcement.
- **Primary Outputs:** Master static ad creative (`PNG`), editable vector typography/layout overlay (`SVG`), 6–10 second animated corporate campaign spot (`MP4`).

### 4.3 Direction 3: `PERFORMANCE_MARKETING`
- **Creative Mandate:** Maximize scroll-stopping attention, value clarity, and conversion intent across paid social channels (Meta, TikTok, Instagram, Google Display).
- **Internal Decisions Handled by AI:** Diagnosis of weak input ads, extraction/synthesis of commercial angles (Problem/Solution, Social Proof/Authority, Offer/Urgency, Feature Callout), visual focal point hierarchy (product -> headline hook -> benefit callouts -> high-contrast CTA), multi-variant generation without re-running redundant product segmentation.
- **Primary Outputs:** Pack of 3 distinct commercial angle creatives (`PNG`), structured ad copy matrix (Primary Text, Headline, Description, CTA tag) per variation.

### 4.4 Direction 4: `MICRO_DRAMA_PRODUCT_STORY`
- **Creative Mandate:** Embed the product organically inside an emotionally resonant, character-driven short narrative (tension -> turning point -> emotional resolution anchored by the product).
- **Internal Decisions Handled by AI:** Character casting & visual continuity anchors, dramatic premise, concise dialogue/voiceover script, 4–6 shot storyboard with shot-reverse-shot / insert framing, seamless product placement fidelity across scenes, multi-clip video assembly.
- **Primary Outputs:** Structured script & dialogue document, 4–6 sequential storyboard frames (`PNG`), stitched 15–30 second micro-drama video (`MP4` scored from the curated licensed music/SFX library, with optional synthesized TTS voiceover and captions).

### 4.5 Direction 5: `ARTISTIC_GRAPHIC_DESIGN`
- **Creative Mandate:** Elevate products or generic AI images into gallery-worthy posters, editorial magazine spreads, brutalist/avant-garde compositions, or mixed-media graphic art.
- **Internal Decisions Handled by AI:** Compositional tension (asymmetry, Golden Ratio, Bauhaus/Swiss/Editorial grids), expressive display typography pairing, duotone/halftone/color-grading treatments, layered figure-ground overlap (e.g., subject interacting with display type layers).
- **Primary Outputs:** High-resolution `4K` master poster (`PNG`), layered vector/graphic package (`SVG` + isolated subject & background plates).

---

## 5. Creative Direction Visual Cards — Data Architecture & API Contracts

Because the future UI will present Creative Directions as visual showcase cards containing real examples, titles, and concise descriptions, the backend exposes a dedicated, versioned, public-safe catalog contract.

### 5.1 Design Principles for Direction Cards
1. **Strict Public/Private Separation:** The card API returns *only* presentation metadata, media URLs, supported options, and complexity/duration expectations (public credit allowances and pricing are deferred until real generation costs are benchmarked via `usageEvents`). Proprietary prompt templates, rubric weights, and model routing rules remain strictly server-side.
2. **Real Pre-Rendered Media Assets:** Every card references verified static before/after images (`WebP`/`AVIF` with `blurhash` placeholders) and lightweight preview loops (`MP4`/`WebM`, `< 2.5 MB`) served via Firebase Storage + CDN headers.
3. **Dynamic Capability Flags:** The frontend renders input hints (e.g., whether copy/offer input is recommended or optional, which aspect ratios are supported) purely from the card schema—adding a 6th creative direction later requires zero frontend code changes.

### 5.2 TypeScript / Zod API Contract (`packages/shared/src/contracts/creative-direction-card.ts`)

```typescript
import { z } from "zod";

export const CreativeDirectionIdSchema = z.enum([
  "CINEMATIC_PRODUCT_FILM",
  "CORPORATE_CREATIVE_ADS",
  "PERFORMANCE_MARKETING",
  "MICRO_DRAMA_PRODUCT_STORY",
  "ARTISTIC_GRAPHIC_DESIGN",
]);

export const AspectRatioSchema = z.enum(["1:1", "4:5", "9:16", "16:9", "2:3"]);

export const DeliverableModalitySchema = z.enum([
  "STATIC_GRAPHIC",
  "VECTOR_SVG",
  "ANIMATED_AD",
  "CINEMATIC_VIDEO",
  "STORYBOARD_PACK",
  "VARIATION_SET",
]);

export const CardVisualExampleSchema = z.object({
  exampleId: z.string().min(1),
  title: z.string().max(60),
  productCategory: z.string().max(40), // e.g., "Luxury Fragrance", "Tech Hardware"
  aspectRatio: AspectRatioSchema,
  beforeImage: z.object({
    url: z.string().url(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    blurhash: z.string().min(6),
    alt: z.string().max(140),
  }),
  afterImage: z.object({
    url: z.string().url(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    blurhash: z.string().min(6),
    alt: z.string().max(140),
  }),
  previewVideo: z
    .object({
      mp4Url: z.string().url(),
      webmUrl: z.string().url().optional(),
      posterUrl: z.string().url(),
      durationSeconds: z.number().positive(),
    })
    .nullable(),
  transformationSummary: z.string().max(120), // e.g., "Phone snapshot -> 12s macro caustic commercial"
});

export const CreativeDirectionCardDTOSchema = z.object({
  id: CreativeDirectionIdSchema,
  slug: z.string().regex(/^[a-z0-9-]+$/),
  version: z.string(), // SemVer, e.g. "1.0.0"
  status: z.enum(["ACTIVE", "BETA", "MAINTENANCE"]),
  displayOrder: z.number().int().nonnegative(),

  // Card presentation fields
  title: z.string().max(48),
  tagline: z.string().max(80),
  shortDescription: z.string().max(180),
  badgeLabels: z.array(z.string().max(24)).max(4),

  // Real visual showcase media
  heroCoverImage: z.object({
    url: z.string().url(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
    blurhash: z.string().min(6),
    alt: z.string().max(140),
  }),
  heroHoverVideoUrl: z.string().url().nullable(),
  visualExamples: z.array(CardVisualExampleSchema).min(1).max(6),

  // Capabilities & UX guidance
  deliverableModalities: z.array(DeliverableModalitySchema).min(1),
  supportedAspectRatios: z.array(AspectRatioSchema).min(1),
  defaultAspectRatio: AspectRatioSchema,
  optionalInputsConfig: z.object({
    supportsBrandPalette: z.boolean(),
    supportsLogoUpload: z.boolean(),
    supportsOfferCopy: z.boolean(),
    offerCopyRecommended: z.boolean(),
    supportsStoryPremiseHint: z.boolean(),
  }),

  // Complexity & SLA transparency (credit pricing added only after empirical cost measurement)
  resourceProfile: z.object({
    complexityTier: z.enum([
      "STANDARD_GRAPHIC",
      "MULTI_VARIANT_CAMPAIGN",
      "ANIMATED_CAMPAIGN",
      "CINEMATIC_VIDEO",
      "NARRATIVE_STORY_VIDEO",
    ]),
    includesVideo: z.boolean(),
    supportsOptionalVoiceover: z.boolean(),
  }),
  estimatedDurationSeconds: z.object({
    p50: z.number().int().positive(),
    p90: z.number().int().positive(),
  }),
});

export const CreativeDirectionCatalogResponseSchema = z.object({
  catalogVersion: z.string(),
  generatedAt: z.string().datetime(),
  directions: z.array(CreativeDirectionCardDTOSchema),
});

export type CreativeDirectionCardDTO = z.infer<typeof CreativeDirectionCardDTOSchema>;
export type CreativeDirectionCatalogResponse = z.infer<typeof CreativeDirectionCatalogResponseSchema>;
```

### 5.3 HTTP API Endpoints for Direction Cards

| Method & Path | Auth | Caching Policy | Purpose |
| :--- | :--- | :--- | :--- |
| `GET /api/v1/creative-directions` | Public (or Bearer Token) | `Cache-Control: public, max-age=300, stale-while-revalidate=3600` + `ETag` | Returns ordered `CreativeDirectionCatalogResponse` for rendering the visual direction cards grid. |
| `GET /api/v1/creative-directions/:slug` | Public (or Bearer Token) | `Cache-Control: public, max-age=300, stale-while-revalidate=3600` + `ETag` | Returns single `CreativeDirectionCardDTO` with expanded `visualExamples` gallery for detail preview drawer. |

---

## 6. Non-Goals & Scope Boundaries (Initial Launch)

To ensure architectural focus, cost discipline, and launch reliability, the initial release explicitly excludes:
1. **Manual Layer-by-Layer Canvas Editor (Figma/Photoshop Clone):** Users do not drag bounding boxes or edit Bezier paths in v1. Regeneration/refinement occurs via structured studio adjustments (e.g., "Switch headline variant", "Export clean plate + SVG").
2. **Long-Form Video (> 45 seconds):** Video outputs are tightly scoped to high-impact commercial formats (`6s–15s` for Product Film and Corporate Motion; `15s–30s` multi-shot stitched sequences for Micro-Drama).
3. **Custom Fine-Tuning / LoRA Training per User:** Product and character fidelity are achieved zero-shot via segmentation locking, hard-mask compositing, and multi-reference visual anchoring (`Nano Banana 3` and `Nano Banana 2.1`) rather than expensive per-SKU model training.
4. **Direct Ad-Network Publishing:** Users export production-ready files and copy packs; direct Meta/TikTok Ads Manager OAuth publishing is deferred to Phase 3+.
5. **AI Music Generation & Premature Credit Wallets in v1:** Initial video releases use a curated, commercially licensed music and sound-effects library (with optional specialized TTS), and initial launch tracks exact provider costs via `usageEvents` + internal test quotas before locking public credit pricing or trial grants.

---

## 7. Quality & Product Success Metrics

| Metric Category | Target KPI | Architectural Mechanism |
| :--- | :--- | :--- |
| **Product Visual Fidelity** | Original product geometry & brand labels preserved intact; pass empirically benchmarked SSIM & visual fidelity thresholds | **Preservation Mechanism:** Foreground segmentation masks + deterministic `Sharp` compositing of original product pixels. **Verification Metrics:** SSIM, edge-halo checks, and multimodal critique calibrated via benchmark test suites (never treating SSIM alone as a preservation guarantee). |
| **Typographic Legibility** | `100%` spelling accuracy on rendered copy; WCAG contrast `>= 4.5:1` on body/CTA text | Deterministic SVG + Sharp vector typography rendering (never relying on raw pixel hallucination for ad copy) |
| **First-Pass Acceptance Rate** | `>= 80%` of jobs pass internal Creative Quality Control without requiring user re-run | Automated `CreativeQualityControlEngine` with up to 2 targeted self-repair cycles before job completion |
| **Pipeline Latency (P90)** | Static/Campaign Directions `< 35s`; Cinematic/Micro-Drama Video `< 140s` | Parallel DAG execution in `artforge-worker`, cached visual analysis, tiered model routing |
