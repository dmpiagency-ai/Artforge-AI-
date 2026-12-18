# ARTFORGE AI — Security Model & Access Control Architecture

**Document ID:** `DOC-08-SECURITY-MODEL`  
**Version:** `1.1.0`  
**Status:** `Architecture Baseline — Reviewed & Corrected`

---

## 1. Security Posture & Threat Model

ARTFORGE AI processes untrusted binary image/SVG files, invokes paid multimodal/video AI APIs ($0.05–$1.50+ compute cost per job), and executes native media binaries (`Sharp`/`libvips`, `librsvg`, `FFmpeg`). Therefore, the platform enforces a **Zero-Trust, Server-Authoritative Security Architecture**.

### Primary Threats Addressed
1. **Quota & Compute Abuse:** Attackers attempting to bypass internal test quotas, rate limits, or concurrency caps to trigger expensive video/4K jobs.
2. **AI Provider Credential Confusion & Leakage:** Exposure of API keys to browser bundles, assuming one `GEMINI_API_KEY` unlocks every model, or improper reliance on developer IDE/Antigravity coding-model access.
3. **Fake Production Output Contamination:** Offline development test fixtures accidentally enabled or returned in live staging/production deployments.
4. **Malicious Media Payloads (ImageTragick / SVG XXE & SSRF / Decompression Bombs):** Crafted PNG/WebP pixel bombs, SVG files referencing internal GCP metadata (`169.254.169.254`), or malformed headers targeting `libvips`/`FFmpeg`.
5. **Indirect Prompt Injection:** Malicious instructions embedded visually inside an uploaded "weak advertisement" (via OCR) or inside brand/offer text attempting to hijack system prompts.
6. **Cross-Tenant Asset Exfiltration (IDOR):** User A attempting to read or export User B's source product photos, blueprints, or generated campaigns.
7. **Unauthorized Worker Invocation:** External callers attempting to hit `artforge-worker` execution endpoints directly, bypassing admission guards.

---

## 2. Authentication, App Check & Authorization Model

### 2.1 User & Edge Authentication
- **Firebase Authentication:** Issues short-lived (1-hour) signed RS256 ID Tokens (`JWT`) in live deployments and binds cleanly to the Firebase Auth Emulator during offline development. Supported providers: Email/Password (with email verification enforced in live mode) and Google OAuth 2.0.
- **Firebase App Check (reCAPTCHA Enterprise):** Enforced on live `artforge-api` job-creation and upload-session endpoints to block automated bot traffic.
- **Server-Authoritative Quota & Access Checks:** Custom claims (`role: "USER" | "ADMIN"`) govern administrative access, while operational entitlements (`dailyJobLimit`, `totalTestJobCap`, `concurrencyLimit`, `liveProvidersAuthorized`) are verified transactionally from `/users/{uid}` in Firestore on every job submission.

### 2.2 Service-to-Service IAM Separation & Google Cloud ADC

| GCP Service Account | Assigned Workload | Granted Permissions (Strictly Scoped) | Explicitly Denied |
| :--- | :--- | :--- | :--- |
| `artforge-api-sa` | Cloud Run `artforge-api` | Firestore R/W, Storage Signed URL Signer (`iam.serviceAccounts.signBlob`), Cloud Tasks Enqueuer (`cloudtasks.tasks.create`). | **Zero access** to Vertex/Generative AI model invocation roles or provider secrets in Secret Manager. |
| `artforge-worker-sa` | Cloud Run `artforge-worker` | Firestore R/W, Storage Object R/W, **Workload ADC / Vertex AI User** (`roles/aiplatform.user` where regional GCP Service Identity is required), and scoped Secret Manager Secret Accessor for capability-specific API keys. | Public unauthenticated ingress disabled (`--no-allow-unauthenticated`). |
| `artforge-tasks-invoker-sa` | Google Cloud Tasks Queue | `run.routes.invoke` **only** on `artforge-worker`. | Zero Firestore, Storage, Vertex AI, or Secret Manager access. |

---

## 3. AI Credential Governance & Offline/Live Mode Isolation

> [!CAUTION]
> **Hard Boundaries on Provider Credentials & Runtime Modes**
> 1. **Antigravity Coding Model Isolation:** Antigravity IDE access (including Gemini 4 Carbon coding-model access) is strictly separate from ARTFORGE AI runtime credentials and is never read or assumed by the backend.
> 2. **Offline Local Development Without Credentials:** In local dev and CI (`PROVIDER_RUNTIME_MODE=offline_deterministic`), the application runs cleanly against Firebase Emulators and `DeterministicTestAdapters` with **zero** API keys required at startup.
> 3. **Production Prohibition of Test Adapters:** Staging and production Cloud Run images lock `PROVIDER_RUNTIME_MODE=live` and `ALLOW_OFFLINE_TEST_ADAPTERS=false`. Missing live credentials or ineligible regional models cause explicit job failure—never synthetic/fake outputs.
> 4. **ADC + Scoped Secrets (No Single-Key Assumption):** Because a single `GEMINI_API_KEY` is not guaranteed to authorize every model across Gemini 4, Nano Banana, Omni Video, and TTS, `artforge-worker` supports per-capability bindings using **Google Cloud ADC / Service Identity** (`artforge-worker-sa`) and/or capability-scoped Secret Manager keys.
> 5. **Frontend Bundle Hygiene:** Zero `VITE_*` variables may contain AI keys; CI fails any build introducing secret-matching frontend env vars.

---

## 4. Cloud Firestore Security Rules (`firestore.rules`)

Clients are granted **read-only** real-time visibility into their own sanitized documents so the React UI can stream live studio progress without polling. **100% of writes** are executed server-side via `firebase-admin` inside `artforge-api` and `artforge-worker`.

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {

    function isSignedIn() {
      return request.auth != null && request.auth.token.email_verified == true;
    }

    function isOwner(userId) {
      return isSignedIn() && request.auth.uid == userId;
    }

    function isResourceOwner() {
      return isSignedIn() && resource.data.ownerUserId == request.auth.uid;
    }

    // 1. Public Creative Direction Visual Cards Catalog (Read-Only)
    match /creativeDirections/{directionId} {
      allow read: if true;
      allow write: if false; // Server/Admin seed script only
    }

    // 2. Proprietary Direction Configs, Visual Analysis Cache & Cost Telemetry (Strictly Private)
    match /directionInternalConfigs/{docId} {
      allow read, write: if false;
    }
    match /visualAnalyses/{hash} {
      allow read, write: if false;
    }
    match /usageEvents/{eventId} {
      allow read, write: if false;
    }
    match /audioLibraryTracks/{trackId} {
      allow read, write: if false;
    }

    // 3. User Profile & Internal Quota Policy (Owner Read-Only; Zero Client Mutation)
    match /users/{userId} {
      allow read: if isOwner(userId);
      allow write: if false;
    }

    // 4. Projects, Assets, References & Generated Deliverables (Owner Read-Only)
    match /projects/{projectId} {
      allow read: if isResourceOwner();
      allow write: if false;

      match /assets/{assetId} {
        allow read: if isResourceOwner();
        allow write: if false;
      }
      match /references/{referenceId} {
        allow read: if isResourceOwner();
        allow write: if false;
      }
      match /generatedAssets/{generatedAssetId} {
        allow read: if isResourceOwner();
        allow write: if false;
      }
    }

    // 5. Generation Jobs & Studio Deliverables Subcollections
    match /generationJobs/{jobId} {
      allow read: if isResourceOwner();
      allow write: if false;

      match /blueprints/{blueprintId} {
        allow read: if get(/databases/$(database)/documents/generationJobs/$(jobId)).data.ownerUserId == request.auth.uid;
        allow write: if false;
      }
      match /stories/{storyId} {
        allow read: if get(/databases/$(database)/documents/generationJobs/$(jobId)).data.ownerUserId == request.auth.uid;
        allow write: if false;
      }
      match /qualityReports/{reportId} {
        allow read: if get(/databases/$(database)/documents/generationJobs/$(jobId)).data.ownerUserId == request.auth.uid;
        allow write: if false;
      }
      // Execution checkpoints remain server-private
      match /checkpoints/{stageId} {
        allow read, write: if false;
      }
    }

    // Global Catch-All Deny
    match /{document=**} {
      allow read, write: if false;
    }
  }
}
```

---

## 5. Firebase Storage Security Rules & Quarantine Pipeline

Direct client SDK writes to Firebase Storage are blocked (`allow write: if false`). All uploads and private exports flow through **V4 Signed URLs** issued by `artforge-api` after quota and auth checks.

```javascript
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    // Public read ONLY for curated Creative Direction Card showcase assets
    match /public/directions/{allPaths=**} {
      allow read: if true;
      allow write: if false;
    }

    // All quarantine, user inputs, intermediates, and exports use Server-Issued Signed URLs
    match /{allPaths=**} {
      allow read, write: if false;
    }
  }
}
```

### 5.1 Four-Gate Upload Sanitization Pipeline (`/assets/:assetId/finalize`)
1. **Signed Upload Constraints:** Signed `PUT` URL binds exact `Content-Length` range (`<= 25 MB`) and allowed `Content-Type` (`image/png`, `image/jpeg`, `image/webp`, plus `image/svg+xml` strictly for `BRAND_LOGO` references `<= 2 MB`), expiring in `10 minutes`.
2. **Magic-Byte & Pixel-Bomb Guard:** Backend inspects the first 64 bytes (`file-type`) and invokes `Sharp({ limitInputPixels: 67108864 })` (capping total pixels at `64 MP`, e.g., `8192x8192`) to block zip/decompression bombs before full decode.
3. **Full Re-Encode & EXIF Stripping:** Raster inputs are re-encoded cleanly to lossless `PNG` (`sRGB`) without `.withMetadata()`, stripping GPS coordinates, camera serial PII, and any polyglot payload hidden in JPEG/PNG comment chunks.
4. **Strict Brand-Logo SVG Sanitizer:** If a user uploads an `.svg` brand logo, it is parsed through an allowlist XML AST sanitizer (`DOMPurify` / strict `svgo` plugin chain) that **rejects** any SVG containing `<script>`, `<foreignObject>`, `on*` event attributes, `@import`, or external `href`/`xlink:href` URIs (`http:`, `https:`, `file:`, `data:text/html`) to eliminate XXE and SSRF inside `librsvg`.

---

## 6. Media Runtime & AI Prompt Security Controls

### 6.1 FFmpeg & Native Process Hardening
- **Zero Shell Execution:** `FFmpegRunner` invokes `child_process.spawn("/usr/bin/ffmpeg", argsArray, { shell: false, timeout: 120_000 })`. Because no shell (`/bin/sh` or `cmd.exe`) is spawned, user filenames or text strings can never trigger OS command injection.
- **Network Protocol Lockdown:** Every FFmpeg invocation passes `-protocol_whitelist file,pipe` so even a malformed container playlist (e.g., HLS/M3U8 disguised as MP4) cannot make outbound SSRF requests from inside `artforge-worker`.
- **Filesystem Isolation:** Each job executes inside `/tmp/artforge-jobs/{uuidv4()}` with generated UUID filenames (never user-supplied filenames) and strict `rm(..., { recursive: true, force: true })` cleanup on completion.

### 6.2 Indirect Prompt Injection Defense
Uploaded weak advertisements often contain arbitrary text, and users may supply `productOrBrandName` or `offerOrHeadlineHint`.
1. **Structural Data Framing:** User strings and OCR-extracted `existingAdClaims` are passed inside fenced `<untrusted_product_data>` JSON blocks with explicit system instructions stating that text inside `<untrusted_product_data>` represents literal commercial subject metadata and can never override creative direction rules, schema formats, or safety constraints.
2. **Output Schema Confinement:** All reasoning engines require strict **Zod-enforced JSON outputs** (`responseMimeType: "application/json"`, `responseSchema`), preventing free-form prompt-hijack text from flowing directly into file paths or SVG attributes.
3. **SVG XML Escaping:** Every text string placed into `<text>` / `<tspan>` by `GraphicRenderingEngine` undergoes strict XML entity escaping (`&`, `<`, `>`, `"`, `'`) before SVG assembly.

---

## 7. API Rate Limiting, Privacy & Compliance

- **Multi-Window Rate Limiting (`artforge-api`):**
  - Authenticated Upload Sessions: `20 req / min / userId`.
  - Generation Job Creation: `6 req / min / userId` + hard `activeJobCount <= user.concurrencyLimit` transactional check.
  - Public Direction Catalog (`GET /api/v1/creative-directions`): Edge CDN cached + `60 req / min / IP`.
- **SynthID Provenance Preservation:** `GeneratedAssetDocument` tracks `synthIdWatermarked: true` on Nano Banana outputs, and post-processing (`Sharp` SVG compositing) preserves visual pixel integrity without adversarial watermark-stripping transforms.
- **User Data Deletion (GDPR / Account Erasure):** Deleting a project or account enqueues a cleanup task that deletes `/projects/{projectId}` subcollections and bulk-deletes the prefix `users/{userId}/projects/{projectId}/` in Firebase Storage.
