# ARTFORGE AI — Creative Direction Engine & Specialized Studio Modules

**Document ID:** `DOC-05-CREATIVE-DIRECTION-ENGINE`  
**Version:** `1.1.0`  
**Status:** `Architecture Baseline — Reviewed & Corrected`

---

## 1. Architectural Mandate: Zero Generic Prompts

A foundational failure of naive AI wrappers is sending `"Make a professional {direction_name} ad for this product"` to a single model. That approach collapses visual perception, art direction, layout engineering, copywriting, and pixel synthesis into one uncontrollable step.

ARTFORGE AI enforces **two structural invariants**:
1. **Direction Plugin Isolation:** Each of the five Creative Directions is a self-contained `CreativeDirectionPlugin` packaging its own curated domain knowledge canon, allowed layout grids, lighting/camera lexicon, copywriting framework, DAG pipeline topology, and quality rubric thresholds.
2. **Ten Single-Responsibility Studio Engines:** Cognitive creative decisions are strictly decoupled from pixel/vector/video execution. No engine performs two roles.

```mermaid
flowchart TB
    REG["Creative Direction Registry\n5 Versioned Direction Plugins"] --> ORCH["Central Creative Intelligence Orchestrator"]

    subgraph PerceptionAndStrategy["Tier 1: Perception & Creative Strategy Engines"]
        E1["1. VisualIntelligenceEngine\n(Geometry, Material, Defects, Identity Zones)"]
        E2["2. ArtDirectionEngine\n(Concept, Lighting Rig, Palette, Lens)"]
        E4["6. CampaignIntelligenceEngine\n(Value Props, Angles, Hooks, CTAs)"]
        E5["7. StorytellingEngine\n(Characters, Script, Emotional Arc, Shots)"]
    end

    subgraph SpatialAndTemporalPlanning["Tier 2: Deterministic Planning Engines"]
        E3["3. DesignBlueprintEngine\n(Grid Math, Safe Zones, SVG Hierarchy, Masks)"]
        E8["8. MotionDesignEngine\n(Camera Curves, Kinetic Type, Beat Timing)"]
    end

    subgraph MediaProduction["Tier 3: Hybrid Generative + Deterministic Production Engines"]
        E6["4. ImageTransformationEngine\n(Nano Banana 3/2.1 + Sharp Matting/Masks)"]
        E7["5. GraphicRenderingEngine\n(SVG Compiler + Bundled Fonts + Sharp Composite)"]
        E9["9. VideoProductionEngine\n(Gemini Omni + Licensed Audio + Optional TTS + FFmpeg)"]
    end

    subgraph Governance["Tier 4: Studio Quality Assurance"]
        E10["10. CreativeQualityControlEngine\n(Sharp/FFmpeg Metrics + Multimodal Rubric Critique)"]
    end

    ORCH --> PerceptionAndStrategy --> SpatialAndTemporalPlanning --> MediaProduction --> Governance
```

---

## 2. Creative Direction Plugin Architecture

Every Creative Direction implements the `CreativeDirectionPlugin` contract inside `apps/backend/src/directions/`:

```typescript
export interface CreativeDirectionPlugin {
  readonly id: CreativeDirectionId;
  readonly version: string;

  // Public card projection metadata (merged with CDN example URLs)
  readonly cardMetadata: Omit<CreativeDirectionCardDTO, "visualExamples" | "heroCoverImage" | "heroHoverVideoUrl">;

  // Domain-specific creative intelligence assets (cached in Gemini context cache)
  readonly knowledgeCanonMarkdown: string;
  readonly allowedGridArchetypes: DesignBlueprint["gridArchetype"][];
  readonly allowedFontPairings: Array<{ display: string; body: string }>;

  // Engine activation & DAG selection
  readonly pipelineTopologyId:
    | "DAG_CINEMATIC_FILM"
    | "DAG_CORPORATE_ADS"
    | "DAG_PERFORMANCE_VARIATIONS"
    | "DAG_MICRO_DRAMA"
    | "DAG_ARTISTIC_POSTER";

  // Direction-specific prompt compilers (zero shared generic prompt!)
  compileArtDirectionDirective(analysis: VisualAnalysisProfile, brand?: BrandContext): string;
  compileSceneSynthesisPrompt(brief: ArtDirectionBrief, blueprint: DesignBlueprint, shot?: StoryShotSpec): string;

  // Direction-specific quality thresholds & weights
  readonly qualityRubric: DirectionQualityRubric;
}
```

---

## 3. Domain Profiles of the Five Core Creative Directions

### 3.1 Engine Activation Matrix Across Directions

| Specialized Engine | 1. Cinematic Product Film | 2. Corporate Creative Ads | 3. Performance Marketing | 4. Micro-Drama Product Story | 5. Artistic Graphic Design |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **1. Visual Intelligence** | Required | Required | Required | Required | Required |
| **2. Art Direction** | Required (Cinematography Canon) | Required (Brand Identity Canon) | Required (Conversion Visual Canon) | Required (Narrative Production Design) | Required (Editorial/Poster Canon) |
| **3. Design Blueprint** | Keyframe Framing & End-Card Grid | Swiss/Corporate Master Grid | Multi-Variant Callout/Hook Grids | Storyboard Shot Framing Specs | Editorial / Swiss / Experimental Grid |
| **4. Image Transformation** | Hero Keyframes + Relit Product Plates | Clean Branded Studio Plate | Shared Cutout + 3 Angle Plates | Character Anchors + 4–6 Storyboard Plates | Stylized / Layered 4K Artwork + Cutout |
| **5. Graphic Rendering** | End-Slate Title & Logo Lockup SVG | Full Corporate Typography + SVG Export | High-Contrast Hooks, Badges, CTA Buttons | Optional Subtitle / End-Card Lockup | Expressive Display Typography & Layered SVG |
| **6. Campaign Intelligence** | Minimal (Tagline Lockup Only) | Executive Messaging & Value Hierarchy | **Primary Driver** (3 Distinct Sales Angles) | Product Catalyst Integration Hook | Optional Editorial Title / Exhibition Copy |
| **7. Storytelling** | 2–3 Shot Sensory Visual Arc | Inactive | Inactive | **Primary Driver** (Characters, Dialogue, 4–6 Shots) | Inactive |
| **8. Motion Design** | Camera Trajectory & End-Title Reveal | Corporate Kinetic Type & Subtle Parallax | Inactive (Static Pack Default) | Multi-Shot Pacing, Transitions & Audio Cues | Inactive |
| **9. Video Production** | **Primary Output** (6–15s Master MP4) | Animated Campaign Spot (6–10s MP4) | Inactive | **Primary Output** (15–30s Narrative MP4) | Inactive |
| **10. Creative Quality Control** | Fidelity + Motion + Lighting Continuity | Fidelity + Brand Delta-E + WCAG Contrast | Fidelity + CTA Contrast + Hook Clarity | Character/Product Continuity + Narrative Arc | Composition Tension + Typography + 4K Edge |

---

### 3.2 Direction Knowledge Bases & Creative Rules

1. **`CINEMATIC_PRODUCT_FILM`**
   - **Knowledge Canon:** Commercial tabletop cinematography (macro lens optics 85mm–100mm, specular roll-off on glass/metal, motivated rim/backlight, atmospheric caustics/condensation/smoke, speed-ramp timing, luxury commercial color grading).
   - **Hard Creative Rules:** Zero cluttered sales badges or discount stickers during cinematic shots; camera movement must have a single clear vector per shot (no chaotic multi-axis warping); product label must hit crisp focal plane at peak reveal beat; lighting key angle must match the uploaded product's natural highlight side within `+-30 deg`.

2. **`CORPORATE_CREATIVE_ADS`**
   - **Knowledge Canon:** International Typographic Style (Swiss grid systems), enterprise brand architecture (Apple, Stripe, Braun, Porsche Design visual restraint), generous negative space (`>= 35%` calm canvas area), authoritative concise copy.
   - **Hard Creative Rules:** Strict 12-column / modular margin alignment; maximum 2 font weights + 1 display weight; WCAG AA minimum contrast (`>= 4.5:1`, target `7:1`); mandatory logo clear-space equal to `0.5x` logo height; prohibited from using sensationalist clickbait punctuation (`!!!`, neon starbursts).

3. **`PERFORMANCE_MARKETING`**
   - **Knowledge Canon:** Direct-response visual psychology, thumb-stop focal contrast, F-pattern and Z-pattern eye scanning, PAS (Problem-Agitate-Solve) and Value-Stack visual callouts, mobile feed safe zones (avoiding TikTok/Reels UI overlays in `9:16`).
   - **Hard Creative Rules:** Product occupies `>= 28%` visual area with crisp contact shadow; headline limited to `<= 7 words` readable in `< 1.2 seconds`; mandatory distinct CTA pill or benefit callout system; generates 3 distinct commercial angles per job (`Direct Benefit`, `Problem/Solution`, `Social Proof / Offer`) reusing the single segmented product cutout.

4. **`MICRO_DRAMA_PRODUCT_STORY`**
   - **Knowledge Canon:** Three-act micro-screenwriting (5s emotional hook/conflict -> 10s human interaction & product catalyst -> 5–10s payoff), 180-degree camera axis rule, shot-reverse-shot continuity, character wardrobe/facial anchor consistency.
   - **Hard Creative Rules:** Product must appear as an authentic narrative catalyst (never a jarring disconnected infomercial slide); Character Reference Anchor image is generated first and injected as `CHARACTER_ANCHOR` reference into every subsequent shot via `Nano Banana 2.1`; dialogue capped at `<= 2.2 words/second` for natural pacing.

5. **`ARTISTIC_GRAPHIC_DESIGN`**
   - **Knowledge Canon:** Contemporary poster design, editorial magazine art direction, Bauhaus geometric balance, duotone/risograph/brutalist/avant-garde color theory, figure-ground depth interleaving (e.g., display typography partially behind isolated product foreground and partially in front).
   - **Hard Creative Rules:** Enables three-layer Z-depth sandwiching (`Background Art Plate` -> `Middle Display SVG Layer` -> `Foreground Isolated Product Cutout` -> `Top Micro-Editorial Metadata SVG Layer`); enforces deliberate asymmetric tension or monumental symmetry; delivers `4K` print-grade raster + live `SVG`.

---

## 4. Specifications of the Ten Specialized Studio Engines

### 4.1 `VisualIntelligenceEngine`
- **Inputs:** Verified `SourceAsset` buffer, optional user brand hint.
- **Operations:**
  1. Deterministic `Sharp` inspection: exact pixel dimensions, aspect ratio, ICC color space conversion to `sRGB`, alpha-channel presence check, Laplacian variance blur score, k-means dominant hex palette extraction.
  2. Multimodal perception via `VisionProvider` (initial candidate: `gemini-4-hydrogen`; configurable `neon`/`carbon` when eligible): classifies input (`RAW_PRODUCT_PHOTO` vs. `GENERIC_AI_IMAGE` vs. `WEAK_ADVERTISEMENT`), locates subject & critical identity zones (logos/labels), estimates camera elevation/focal length/key-light direction, diagnoses visual defects, and extracts any existing ad copy.
- **Output:** Validated `VisualAnalysisProfile` cached in Firestore by `sourceAsset.sha256Hash`.

### 4.2 `ArtDirectionEngine`
- **Inputs:** `SourceAsset`, `VisualAnalysisProfile`, active `CreativeDirectionPlugin`, optional `BrandKit`, target `AspectRatio`.
- **Operations:** Invokes `ArtDirectionProvider` with the direction's cached `knowledgeCanonMarkdown`. Reconciles user brand colors with studio color-harmony rules and locks a lighting setup physically compatible with the product's existing specular highlights.
- **Output:** `ArtDirectionBrief`.

### 4.3 `DesignBlueprintEngine`
- **Inputs:** `VisualAnalysisProfile`, `ArtDirectionBrief`, `CampaignPlan` (if applicable), target `AspectRatio`(s), `CreativeDirectionPlugin`.
- **Operations:** Computes exact normalized and pixel coordinates for product placement, negative-space background safe zones, platform UI exclusion margins (e.g., bottom 18% & right 14% safe inset on `9:16` vertical ads), Z-index layer stack, and bounded typography zones. Validates deterministically in TypeScript that no `BlueprintTextElement` overlaps `criticalIdentityZones` on the product (except intentional `EDITORIAL_POSTER_OVERLAP` behind the foreground product alpha mask).
- **Output:** `DesignBlueprint` (one per variation/aspect ratio).

### 4.4 `ImageTransformationEngine`
- **Inputs:** `SourceAsset`, `VisualAnalysisProfile`, `ArtDirectionBrief`, `DesignBlueprint`.
- **Operations:**
  1. **Precision Subject Isolation:** Calls `ImageEditingProvider.segmentSubject` (`gemini-nano-banana-3` via supported `Interactions`/`GenerateContent` API) to extract native RGBA subject + binary mask, followed by `Sharp` morphological alpha-edge refinement and trim calculation. Cached on `SourceAsset` so multi-variant jobs segment only once.
  2. **Canvas Pre-Staging:** Uses `Sharp` to position the isolated product onto the target canvas coordinates defined in `DesignBlueprint.productPlacement` and generates a strict binary protection mask (`white = protected product region`, `1–2px` controlled optical boundary).
  3. **Protected Scene Synthesis & Relighting:** Calls `ImageEditingProvider.editWithProtectionMask` (`gemini-nano-banana-3`) or `ImageGenerationProvider.generateImage` (`gemini-nano-banana-2.1` for multi-reference storyboards), explicitly commanding calm low-frequency textures inside `DesignBlueprint.negativeSpaceSafeZones` and **zero raster text** in the background plate.
  4. **Deterministic Original-Pixel Product Compositing (Core Preservation Mechanism):** Rather than trusting any generative pass (or an SSIM score) to preserve product identity, `Sharp` deterministically composites the original isolated product pixels (`ProductCutoutPlate`) directly onto the synthesized/upscaled `ScenePlate` using the refined alpha mask, applying only subtle edge-matting and contact-shadow layers beneath the locked foreground pixels.
  5. **Resolution Mastering:** Invokes `upscaleImage` (`2K` / `4K`) on background/scene plates prior to final `Sharp` product & SVG compositing so original product details and vector typography remain razor-sharp.
- **Output:** Clean composited `ScenePlate` (`PNG`) + preserved foreground `ProductCutoutPlate` (`PNG`).

### 4.5 `GraphicRenderingEngine`
- **Inputs:** `ScenePlate`, `ProductCutoutPlate`, `DesignBlueprint`, `ArtDirectionBrief`, optional vector/PNG `BrandLogo`.
- **Operations:**
  1. **Deterministic Typography Layout:** Measures text strings using bundled studio font metrics (`opentype.js` lightweight glyph advance reader) to wrap headlines/copy into explicit `<tspan x="..." dy="...">` lines that never overflow `zone` bounds, dynamically scaling font size between `minFontSizePx` and `maxFontSizePx`.
  2. **Live Contrast Verification & Guard:** Samples actual luminance of `ScenePlate` pixels underneath each text zone via `Sharp.stats()`. If measured WCAG contrast ratio falls below threshold (`4.5:1` body/CTA, `3.0:1` large display), automatically applies a subtle optical scrim gradient or pill container from `ArtDirectionBrief.colorSystem`.
  3. **SVG Compilation & Z-Sandwich Compositing:** Emits standards-compliant `SVG` overlay(s). Uses `Sharp.composite()` to sandwich `[ScenePlate] -> [Midground Display SVG (if artistic overlap)] -> [ProductCutoutPlate (if artistic overlap)] -> [Foreground UI/Copy/Logo SVG]` into the final lossless master `PNG`.
- **Output:** Master `PNG`/`WebP` deliverable + standalone editable `SVG` graphic overlay.

### 4.6 `CampaignIntelligenceEngine`
- **Inputs:** `VisualAnalysisProfile`, optional user offer/brand text, `CreativeDirectionPlugin`.
- **Operations:** Uses `ReasoningProvider` (configurable model; initial candidate `gemini-4-hydrogen`, upgradable to `neon`/`carbon` when eligible) to distill the product's core commercial hook, eliminate weak/wordy claims from `existingAdClaims`, and generate structured `CampaignAngleVariant` sets obeying strict character budgets per grid slot.
- **Output:** `CampaignPlan`.

### 4.7 `StorytellingEngine`
- **Inputs:** `VisualAnalysisProfile`, `ArtDirectionBrief`, optional user premise hint, `CreativeDirectionPlugin`.
- **Operations:** Uses `ReasoningProvider` (initial candidate `gemini-4-hydrogen`; configurable `neon`/`carbon` where eligible) to write the narrative arc, define `CharacterContinuityAnchor` profiles, script concise time-budgeted dialogue/VO lines, and emit a shot-by-shot `StoryPackage` obeying cinematic continuity rules.
- **Output:** `StoryPackage`.

### 4.8 `MotionDesignEngine`
- **Inputs:** `DesignBlueprint`, `StoryPackage` (or single-spot brief), `ArtDirectionBrief`.
- **Operations:** Computes deterministic `MotionTimelineSpec`: shot durations, transition types/offsets, camera motion directives (`SLOW_DOLLY_IN`, `ORBIT_ARC`), animated end-card/kinetic-typography PNG frame sequences or timed SVG overlay fades, mood-matched track selection from the **curated commercially licensed music & sound-effects library**, and EBU R128 `-14 LUFS` audio mastering targets.
- **Output:** `MotionTimelineSpec`.

### 4.9 `VideoProductionEngine`
- **Inputs:** `StoryPackage` keyframes / `ScenePlate`, `MotionTimelineSpec`, `GraphicRenderingEngine` end-cards/overlays.
- **Operations:**
  1. **Clip Synthesis:** Dispatches shot generation requests (in bounded parallel batches) to `VideoGenerationProvider` (`gemini-omni-1.2-flash` routed via the **`Interactions` API**), anchoring every shot with its art-directed `startKeyframePng` (and `endKeyframePng` where interpolated).
  2. **Curated Licensed Score & Optional TTS Voiceover:** Selects pre-cleared tracks and sonic accents from the **curated, commercially licensed music & SFX library** (no AI music generation in the initial video release). When `StoryPackage` includes spoken lines and the optional `SpeechSynthesisProvider` (`gemini-3.8-flash-tts` via `GenerateContent` API) is enabled, synthesizes voiceover audio; otherwise falls back cleanly to licensed music + SFX + optional visual captions.
  3. **Deterministic FFmpeg Assembly:** Executes `FFmpegRunner` (safe `child_process.spawn` argument array, zero shell interpolation) to normalize frame rate (`24` or `30 fps`), apply transitions (`xfade`), composite transparent animated graphic/end-card overlays, duck background music under optional TTS, normalize loudness with `loudnorm=I=-14:TP=-1.5:LRA=11`, and encode web-ready `H.264 MP4` (`-pix_fmt yuv420p -movflags +faststart`).
- **Output:** Master `MP4` video deliverable + poster frame + individual shot clips.

### 4.10 `CreativeQualityControlEngine`
- **Inputs:** Original `SourceAsset`, generated deliverables (`PNG` / `MP4`), `DesignBlueprint`, `ArtDirectionBrief`, `StoryPackage`, active `DirectionQualityRubric`.
- **Operations:**
  1. **Phase A — Deterministic Technical & Visual Metric Audit (Zero LLM Cost):**
     - Verifies exact pixel resolution, aspect ratio, file integrity, and non-corrupt video/audio streams (`ffprobe`).
     - Computes observational product-region metrics—masked `SSIM`, perceptual structure delta, edge-matting halo luminance jump, and unexpected foreground occlusion checks—comparing the composite deliverable's product region against the segmented `SourceAsset`. *(Note: preservation itself is achieved mechanically via segmentation masks and deterministic `Sharp` compositing; SSIM and edge checks act strictly as observational verification metrics).*
     - Re-verifies rendered typography bounding boxes and pixel contrast ratios.
  2. **Phase B — Multimodal Studio Critique:**
     - Passes `[Original SourceAsset, Candidate Deliverable (or sampled FFmpeg keyframes), Blueprint Summary, Phase A Metrics]` to `QualityEvaluationProvider` (initial candidate `gemini-4-hydrogen`; configurable `neon`/`carbon` when eligible) to evaluate lighting integration realism, cutout halo/fringing artifacts, unwanted hallucinated background text, brand tone, and shot-to-shot character/product continuity against **benchmark-calibrated thresholds**.
- **Output:** `QualityReport` (`PASS`, `AUTO_REPAIR` with targeted `RepairDirective[]`, or `FAIL`).

---

## 5. Measurable Studio Quality Standards (Benchmark-Calibrated)

> [!IMPORTANT]
> **Preservation Mechanism vs. Empirical Quality Thresholds:**  
> Original product pixels, logos, and packaging geometry are preserved mechanically through **segmentation masks and deterministic `Sharp` compositing**—never by treating an `SSIM` number as a preservation guarantee. `SSIM` and companion visual checks serve as quality diagnostics, and all pass/repair thresholds are stored in `QualityCalibrationProfile` and **defined empirically through benchmark test runs** across diverse product categories (opaque packaging, clear glass, specular metals, textiles) before locking production gates.

| Quality Dimension | Observational Metrics & Checks | Threshold Governance | Auto-Repair Strategy When Breached |
| :--- | :--- | :--- | :--- |
| **1. Product Fidelity** | Masked product-region `SSIM`, alpha-boundary halo delta, unintended foreground occlusion check, and Multimodal label/lighting integration critique | **Benchmark-Calibrated** per material class (`opaque` vs. `translucent/glass` vs. `video-shot`) via golden test suite | Re-composite clean original `ProductCutoutPlate` over background plate via `Sharp` with refined alpha choke/decontamination (`0` AI tokens) or regenerate occluded shot. |
| **2. Typography & Legibility** | Exact string match (100% deterministic via SVG), zero text-box clipping, measured luminance contrast ratio | `0` clipped glyphs; WCAG AA Contrast `>= 4.5:1` (body/CTA), `>= 3.0:1` (large display) | Deterministic re-render in `GraphicRenderingEngine`: step down font size within `[min, max]` or enable subtle backdrop scrim (`0` AI tokens spent). |
| **3. Composition & Safe Zones** | Zero unpermitted overlap between text zones, logo clear-space, platform UI margins, and product critical zones; background clutter variance in copy zones | `0%` forbidden geometric overlap; Benchmark-calibrated composition rubric score | Shift grid archetype (e.g., `HERO_CENTER` -> `SPLIT_ASYMMETRIC`) or add targeted calm gradient wash over safe zone. |
| **4. Branding Coherence** | CIE `Delta-E (dE00)` between requested `BrandKit` hex colors and rendered vector accents; logo aspect ratio lock | Vector graphic hex exact (`Delta-E <= 2.0`); Logo distortion `0%` | Enforce exact hex codes in SVG compiler and apply subtle `Sharp` color-balance tint pass to background plate. |
| **5. Storytelling Clarity** | Narrative arc completeness (hook -> catalyst -> payoff), dialogue-to-duration pacing (`<= 2.2 words/sec`), authentic product motivation | Pacing within bounds & Benchmark-calibrated narrative rubric score | Trim dialogue line length via `ReasoningProvider` or adjust shot duration in `MotionTimelineSpec`. |
| **6. Visual & Shot Continuity** | Character facial/wardrobe consistency and lighting color-temperature consistency across multi-shot video sequences | Benchmark-calibrated cross-shot continuity score; `0` resolution/FPS mismatches | Regenerate only the outlier `shotNumber` clip/keyframe re-injecting Shot 1 + Character Anchor as high-weight references. |
| **7. Technical Output Spec** | Exact target pixel dimensions, `sRGB` color profile, `H.264 yuv420p +faststart`, audio `-14 +- 1 LUFS`, zero corrupt frames | `100%` deterministic binary compliance | Re-run deterministic `Sharp` / `FFmpeg` mastering pass. |
