# ARTFORGE AI — Database & Storage Schema

**Document ID:** `DOC-07-DATABASE-SCHEMA`  
**Version:** `1.1.0`  
**Status:** `Architecture Baseline — Reviewed & Corrected`

---

## 1. Data Persistence Strategy

ARTFORGE AI uses **Cloud Firestore (Native Mode)** for transactional metadata, real-time job progress streaming, and creative intelligence artifacts, paired with **Firebase Storage (Google Cloud Storage)** for binary media assets.

### Core Schema Design Principles
1. **Explicit Ownership Denormalization (`ownerUserId`):** Every user-owned document carries an immutable `ownerUserId` field at the root level so Firestore Security Rules and Backend Queries enforce tenant isolation in `O(1)` without extra document reads (`get()`).
2. **Public vs. Proprietary Split on Creative Directions:** Public card metadata lives in `/creativeDirections/{directionId}` (readable for visual cards), whereas proprietary system prompts, rubric weights, and provider routing live exclusively in backend code/private `/directionInternalConfigs/{directionId}` (inaccessible to clients).
3. **Subcollection Partitioning for Large Job Artifacts:** `GenerationJob` root documents remain small (`< 8 KB`) for fast real-time UI listening, while heavy nested structures (`blueprints`, `stories`, `checkpoints`, `qualityReports`) reside in typed subcollections under the job.
4. **Mode-Scoped Content-Addressed Visual Analysis Cache:** `/visualAnalyses/{sha256Hash}_{runtimeMode}` prevents redundant multimodal analysis across repeated jobs while ensuring offline deterministic test fixtures never pollute live production caches.
5. **Telemetry Before Monetization:** Premature credit wallets and `/creditLedger` tables are omitted from initial launch; `/users/{userId}` enforces lightweight internal test quotas and concurrency caps while `/usageEvents/{eventId}` captures granular per-call cost metrics to inform future pricing empirically.

---

## 2. Cloud Firestore Collection Hierarchy

```text
/users/{userId}                                         # User profile, internal test quotas, concurrency counters

/creativeDirections/{directionId}                       # Public-safe Visual Card catalog documents
/directionInternalConfigs/{directionId}                 # Server-only tuning overrides, benchmark-calibrated thresholds & routing flags
/audioLibraryTracks/{trackId}                           # Server-managed catalog of curated, commercially licensed music & SFX stems

/visualAnalyses/{cacheKey}                              # Server-only content-addressed VisualAnalysisProfile cache ({sha256}_{mode})

/projects/{projectId}                                   # User workspace project container
  ├── /assets/{assetId}                                 # Uploaded primary SourceAssets (product photo, weak ad, AI image)
  ├── /references/{referenceId}                         # Brand logos, style anchors, palette references
  └── /generatedAssets/{generatedAssetId}               # Final exported deliverables (PNG, SVG, MP4, Copy Packs)

/generationJobs/{jobId}                                 # Top-level collection for global worker leases, admin ops & user queries
  ├── /blueprints/{blueprintId}                         # ArtDirectionBrief + DesignBlueprint(s) + CampaignPlan
  ├── /stories/{storyId}                                # StoryPackage (characters, script, dialogue, shot list) + MotionTimelineSpec
  ├── /checkpoints/{stageId}                            # Idempotent DAG execution checkpoints & intermediate Storage refs
  └── /qualityReports/{reportId}                        # Per-attempt QualityReport (raw metrics + benchmark-calibrated verdicts)

/usageEvents/{eventId}                                  # Immutable server-only AI API, API-surface & worker compute cost telemetry
```

---

## 3. Document Schemas

### 3.1 `/users/{userId}` (Internal Test Quotas & Concurrency Governance)
*(Public credit allowances and transactional credit wallets are intentionally deferred until empirical generation costs are measured via `/usageEvents`.)*

```typescript
export interface UserDocument {
  userId: string;                       // Matches Firebase Auth UID
  email: string;
  displayName: string;
  accessRole: "INTERNAL_TESTER" | "BETA_USER" | "ADMIN";
  accountStatus: "ACTIVE" | "SUSPENDED";
  quotaPolicy: {
    dailyJobLimit: number;              // Configurable internal test quota (no fixed 25-credit public grant yet)
    dailyJobsUsed: number;
    dailyWindowResetAt: Timestamp;
    totalTestJobCap: number | null;     // Optional hard cap during pre-monetization beta
    lifetimeJobsRun: number;
    concurrencyLimit: number;           // e.g., 1 or 2 concurrent active jobs
    activeJobCount: number;             // Maintained atomically in job creation/completion transactions
    liveProvidersAuthorized: boolean;   // Explicit gate allowing live billed API calls
  };
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
```

### 3.2 `/creativeDirections/{directionId}` (Visual Card Backing Store)
Directly backs `GET /api/v1/creative-directions` (`CreativeDirectionCardDTO` defined in `PRODUCT_SPEC.md`).

```typescript
export interface CreativeDirectionCatalogDocument {
  id: CreativeDirectionId;              // e.g., "CINEMATIC_PRODUCT_FILM"
  slug: string;                         // e.g., "cinematic-product-film"
  version: string;
  status: "ACTIVE" | "BETA" | "MAINTENANCE";
  displayOrder: number;
  title: string;
  tagline: string;
  shortDescription: string;
  badgeLabels: string[];
  heroCoverStoragePath: string;         // Mapped to CDN URL by Catalog Service
  heroCoverBlurhash: string;
  heroCoverDimensions: { width: number; height: number };
  heroHoverVideoStoragePath: string | null;
  visualExamples: Array<{
    exampleId: string;
    title: string;
    productCategory: string;
    aspectRatio: "1:1" | "4:5" | "9:16" | "16:9" | "2:3";
    beforeStoragePath: string;
    beforeBlurhash: string;
    afterStoragePath: string;
    afterBlurhash: string;
    dimensions: { width: number; height: number };
    previewVideoStoragePath: string | null;
    transformationSummary: string;
  }>;
  deliverableModalities: string[];
  supportedAspectRatios: string[];
  defaultAspectRatio: string;
  optionalInputsConfig: {
    supportsBrandPalette: boolean;
    supportsLogoUpload: boolean;
    supportsOfferCopy: boolean;
    offerCopyRecommended: boolean;
    supportsStoryPremiseHint: boolean;
  };
  resourceProfile: {
    complexityTier:
      | "STANDARD_GRAPHIC"
      | "MULTI_VARIANT_CAMPAIGN"
      | "ANIMATED_CAMPAIGN"
      | "CINEMATIC_VIDEO"
      | "NARRATIVE_STORY_VIDEO";
    includesVideo: boolean;
    supportsOptionalVoiceover: boolean;
  };
  estimatedDurationSeconds: { p50: number; p90: number };
  updatedAt: Timestamp;
}
```

### 3.3 `/projects/{projectId}`, `/assets/{assetId}`, and `/references/{referenceId}`
```typescript
export interface ProjectDocument {
  projectId: string;
  ownerUserId: string;
  title: string;
  brandContext: {
    brandName?: string;
    primaryPaletteHex: string[];        // Up to 3 validated #RRGGBB values
    logoReferenceId?: string;
  };
  defaultDirectionId?: CreativeDirectionId;
  lastActivityAt: Timestamp;
  archived: boolean;
  createdAt: Timestamp;
}

export interface AssetDocument {
  assetId: string;
  projectId: string;
  ownerUserId: string;
  quarantinePath?: string;
  storagePath: string;                  // Verified immutable input path
  sha256Hash: string;
  mimeType: "image/png" | "image/jpeg" | "image/webp";
  byteSize: number;
  width: number;
  height: number;
  hasAlphaChannel: boolean;
  detectedCategory?: "RAW_PRODUCT_PHOTO" | "GENERIC_AI_IMAGE" | "WEAK_ADVERTISEMENT";
  cachedCutoutStoragePath?: string;
  cachedMaskStoragePath?: string;
  status: "QUARANTINED" | "VERIFIED" | "REJECTED";
  rejectionReason?: string;
  createdAt: Timestamp;
}

export interface ReferenceDocument {
  referenceId: string;
  projectId: string;
  ownerUserId: string;
  role: "BRAND_LOGO" | "STYLE_INSPIRATION" | "PACKAGING_SECONDARY_ANGLE";
  storagePath: string;
  sha256Hash: string;
  mimeType: "image/png" | "image/svg+xml" | "image/webp";
  width: number;
  height: number;
  status: "VERIFIED" | "REJECTED";
  createdAt: Timestamp;
}
```

### 3.4 `/generationJobs/{jobId}` & Subcollections
```typescript
export interface GenerationJobDocument {
  jobId: string;
  idempotencyKey: string;               // Scoped per user to prevent double-click duplicate charges
  ownerUserId: string;
  projectId: string;
  sourceAssetId: string;
  referenceIds: string[];
  directionId: CreativeDirectionId;
  directionVersion: string;

  requestInput: {
    targetAspectRatios: Array<"1:1" | "4:5" | "9:16" | "16:9" | "2:3">;
    qualityTier: "STANDARD" | "PREMIUM";
    productOrBrandName?: string;
    offerOrHeadlineHint?: string;
    storyPremiseHint?: string;
    paletteOverridesHex?: string[];
  };

  status:
    | "QUEUED"
    | "ANALYZING"
    | "PLANNING"
    | "PRODUCING_MEDIA"
    | "COMPOSING_GRAPHICS"
    | "PRODUCING_VIDEO"
    | "EVALUATING_QUALITY"
    | "REPAIRING"
    | "COMPLETED"
    | "FAILED"
    | "CANCELLED";

  progress: {
    percent: number;                    // 0..100
    studioStageLabel: string;           // Human-friendly studio status for React UI
    attemptNumber: 1 | 2 | 3;
  };

  workerLease?: {
    workerInstanceId: string;
    leaseExpiresAt: Timestamp;
    cloudTaskExecutionCount: number;
  };

  executionTelemetry: {
    runtimeMode: "offline_deterministic" | "live";
    isSyntheticTestFixture: boolean;    // True ONLY in offline_deterministic dev/test runs; never true for live production
    providerCallCount: number;
    workerWallTimeMs?: number;
    measuredProviderCostUsd: number;    // Aggregated from /usageEvents for empirical cost & pricing analysis
  };

  deliverableAssetIds: string[];        // Pointers to /projects/{projectId}/generatedAssets/{id}
  finalQualityScore?: number;
  errorSummary?: {
    code: string;
    userSafeMessage: string;
  };

  createdAt: Timestamp;
  startedAt?: Timestamp;
  completedAt?: Timestamp;
  updatedAt: Timestamp;
}
```

#### Subcollections under `/generationJobs/{jobId}`:
- **`/blueprints/{blueprintId}`:** Stores `ArtDirectionBrief`, `DesignBlueprint` (per variation/aspect ratio), and `CampaignPlan` (when active).
- **`/stories/{storyId}`:** Stores `StoryPackage` (logline, `CharacterContinuityAnchor[]`, dialogue script, `StoryShotSpec[]`) and `MotionTimelineSpec`.
- **`/checkpoints/{stageId}`:** Server-only execution snapshot (`stageId`, `completedAt`, `artifactStoragePaths`, `outputHash`) enabling zero-waste job recovery.
- **`/qualityReports/{reportId}`:** Stores `QualityReport` (`attemptNumber`, `overallScore`, `verdict`, `dimensions[]`, `repairDirectives[]`).

### 3.5 `/projects/{projectId}/generatedAssets/{generatedAssetId}`
```typescript
export interface GeneratedAssetDocument {
  generatedAssetId: string;
  projectId: string;
  jobId: string;
  ownerUserId: string;
  directionId: CreativeDirectionId;
  variantKey: string;                   // e.g., "master", "angle-1-direct-benefit", "storyboard-shot-02"
  assetRole:
    | "MASTER_IMAGE"
    | "VECTOR_SVG_OVERLAY"
    | "CLEAN_SCENE_PLATE"
    | "MASTER_VIDEO"
    | "STORYBOARD_FRAME"
    | "COPY_AND_SCRIPT_JSON";
  storagePath: string;
  previewThumbnailPath?: string;
  mimeType: "image/png" | "image/webp" | "image/svg+xml" | "video/mp4" | "application/json";
  byteSize: number;
  width?: number;
  height?: number;
  durationSeconds?: number;
  aspectRatio: "1:1" | "4:5" | "9:16" | "16:9" | "2:3";
  synthIdWatermarked: boolean;
  isSyntheticTestFixture: boolean;      // Explicit provenance flag preventing offline fixtures from masquerading as live outputs
  qualityScore: number;
  createdAt: Timestamp;
}
```

### 3.6 `/usageEvents/{eventId}` & `/audioLibraryTracks/{trackId}`
```typescript
export interface UsageEventDocument {
  eventId: string;
  jobId: string;
  ownerUserId: string;
  directionId: CreativeDirectionId;
  stageName: string;
  runtimeMode: "offline_deterministic" | "live";
  providerName: string;
  modelId: string;
  apiSurface: "GENERATE_CONTENT" | "INTERACTIONS" | "OFFLINE_FIXTURE";
  authMode: "GCP_ADC_SERVICE_IDENTITY" | "SCOPED_API_KEY" | "OFFLINE_NONE";
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
  imagesGeneratedCount?: number;
  outputResolutionTier?: "1K" | "2K" | "4K" | "8K";
  videoSecondsGenerated?: number;
  audioCharactersSynthesized?: number;
  latencyMs: number;
  measuredOrEstimatedCostUsd: number;
  createdAt: Timestamp;
}

export interface AudioLibraryTrackDocument {
  trackId: string;
  category: "MUSIC_BED" | "SFX_ACCENT";
  title: string;
  moodTags: string[];                   // e.g., ["luxury-cinematic", "corporate-minimal", "emotional-drama"]
  bpm?: number;
  durationSeconds: number;
  integratedLufs: number;
  commercialLicenseId: string;          // Verified commercial clearance reference
  storagePath: string;                  // gs://<bucket>/studio-assets/audio-library/{trackId}.wav
  active: boolean;
}
```

---

## 4. Required Composite Firestore Indexes (`firestore.indexes.json`)

| Collection | Indexed Fields | Query Purpose |
| :--- | :--- | :--- |
| `projects` | `ownerUserId ASC`, `archived ASC`, `lastActivityAt DESC` | Load active user projects dashboard sorted by recency. |
| `generationJobs` | `ownerUserId ASC`, `projectId ASC`, `createdAt DESC` | List generation history within a project. |
| `generationJobs` | `ownerUserId ASC`, `status ASC`, `createdAt DESC` | Enforce active concurrency limits and render active job tray. |
| `generationJobs` | `ownerUserId ASC`, `idempotencyKey ASC` | Fast transactional idempotency lookup on `POST /api/v1/jobs`. |
| `generatedAssets` (Collection Group) | `ownerUserId ASC`, `assetRole ASC`, `createdAt DESC` | Cross-project user deliverable gallery filtering (Videos vs. Designs). |
| `usageEvents` | `directionId ASC`, `createdAt DESC` | Unit-economics and per-direction margin monitoring. |

---

## 5. Firebase Storage (GCS) Bucket Organization & Lifecycle Policy

```text
gs://artforge-ai-{env}.firebasestorage.app/
├── public/
│   └── directions/{directionSlug}/             # Immutable versioned showcase media for Creative Direction Cards
│       ├── cover-v1.webp                       # Cache-Control: public, max-age=31536000, immutable
│       ├── hover-v1.mp4
│       └── examples/{exampleId}-{before|after}.webp
│
├── studio-assets/
│   └── audio-library/{trackId}.wav             # Server-private curated, commercially licensed music & SFX stem library
│
├── quarantine/
│   └── {userId}/{uploadId}                     # Temporary landing zone for client V4 Signed PUT uploads
│                                               # GCS Lifecycle Rule: Auto-DELETE after 24 hours
│
└── users/
    └── {userId}/
        └── projects/{projectId}/
            ├── inputs/{assetId}.png            # Sanitized, EXIF-stripped verified SourceAssets & References
            ├── cutouts/{sha256Hash}/           # Reusable RGBA cutout & binary mask PNGs
            ├── intermediate/{jobId}/           # Raw scene plates, character anchors, unmuxed shot clips
            │                                   # GCS Lifecycle Rule: Auto-DELETE after 7 days to slash storage cost!
            └── exports/{jobId}/                # Final verified deliverables (PNG, SVG, MP4, Storyboard Pack)
```

### Storage Cost & Hygiene Guarantees
- **Quarantine Isolation:** Untrusted uploads never enter `/users/...` directly and automatically expire within 24 hours if `/finalize` is abandoned.
- **7-Day Intermediate Purge:** Multi-shot `1080p` video clips and `4K` intermediate uncompressed PNG plates can consume `80–250 MB` per job; placing them under `/intermediate/{jobId}/` with an automated 7-day GCS Object Lifecycle deletion rule prevents silent multi-terabyte storage bloat while preserving 7 days for debugging or instant layout re-exports.
