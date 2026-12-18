# ARTFORGE AI — Platform Foundation (Phase 0 – Phase 2)

ARTFORGE AI is a modular creative production platform designed with an **offline-first, zero-credential local development workflow**.

ARTFORGE AI currently delivers:
- **Phase 0:** TypeScript ESM monorepo (`packages/shared`, `apps/backend`, `apps/web`), strict TypeScript project references, ESLint module-boundary rules, shared **Zod 4** contracts, `offline_deterministic` default `RuntimeConfig`, local Firebase Emulator Suite config, and deterministic Vitest suites.
- **Phase 1:** Tenant-isolated Firestore & Storage Security Rules, composite Firestore indexes, `InternalQuotaAndRateLimitService`, `UsageTelemetryService`, Four-Gate `AssetIntakeService`, and `GET /api/v1/creative-directions` public Catalog API.
- **Phase 2:** Hexagonal provider ports (7 core + optional `SpeechSynthesisProvider`), offline `DeterministicTestAdapters`, configurable `@google/genai` live adapters, `ModelEligibilityProbe`, and `ProviderRouter`.
- **Connected Web + Native Mobile Clients (`apps/web` + `apps/mobile`):**
  - `apps/web`: Responsive React 19 + Vite Studio UI (desktop, tablet, phone) connected to `apps/backend`.
  - `apps/mobile`: Dedicated Native Android & iOS Expo + React Native app (with gallery/camera capture via `expo-image-picker`, safe-area navigation, and shared Zod contracts/tokens) ready for **Expo Go** preview.

---

## Monorepo Layout

```text
ARTFORGE-AI/
├── apps/
│   ├── backend/                # @artforge/backend — Fastify API, Phase 1 security/intake & Phase 2 providers
│   ├── web/                    # @artforge/web — Responsive React 19 + Vite Studio web client
│   └── mobile/                 # @artforge/mobile — Native Android & iOS Expo + React Native Studio app
├── packages/
│   └── shared/                 # @artforge/shared — Pure TypeScript + Zod domain & API contracts
├── tests/                      # Cross-workspace & Firebase Emulator configuration tests
├── docs/                       # Architecture & implementation specifications (v1.1.0)
├── firebase.json               # Local Auth, Firestore & Storage Emulator configuration
├── .firebaserc                 # Offline demo project alias (demo-artforge-ai)
├── firestore.rules             # Deny-by-default tenant-isolated Firestore security rules
├── firestore.indexes.json      # Composite indexes for projects, jobs, assets & usageEvents
├── storage.rules               # Non-public quarantine/user storage & public directions rules
├── scripts/
│   └── run-with-emulators.mjs  # Launches Auth/Firestore/Storage Emulators with local Java detection
├── eslint.config.mjs           # Workspace & hexagonal module-boundary lint rules
├── tsconfig.base.json          # Strict shared TypeScript compiler configuration
├── vitest.config.ts            # Deterministic offline unit & HTTP test runner configuration
├── vitest.emulators.config.ts  # Firebase Emulator security & integration test runner configuration
└── .env.example                # Documented offline defaults (zero production credentials)
```

---

## Windows Prerequisites

| Requirement | Purpose | Local Host Status |
| :--- | :--- | :--- |
| **Node.js `>= 22.0.0`** | TypeScript build, Vitest, backend runtime, Firebase Auth Emulator | Verified (`v26.15.0`; use Node 22 LTS in production containers) |
| **npm `>= 10.0.0`** | Native `npm workspaces` dependency management | Verified (`11.21.3`) |
| **Git** | Source control | Verified (`2.55.0.windows.1`) |
| **Java JRE/JDK `21+` (64-bit)** | **Required to launch Firestore & Storage Emulators** (JVM processes) | Portable Temurin 21 JRE provisioned at `~/.jdks/temurin-21-jre` (auto-detected by `scripts/run-with-emulators.mjs`) |

### Java Runtime for Firestore & Storage Emulators

`scripts/run-with-emulators.mjs` checks `java` on `PATH` and automatically falls back to `~/.jdks/temurin-21-jre/bin` when present. If you prefer a system-wide installation on `PATH`, install OpenJDK 21 via `winget`:

```powershell
winget install --id EclipseAdoptium.Temurin.21.JDK --source winget
```

---

## Windows Setup & Commands (PowerShell)

Run all commands from the repository root (`ARTFORGE-AI`):

### 1. Install Workspace Dependencies
```powershell
npm install
```

### 2. Build All Workspaces
```powershell
npm run build
```

### 3. Typecheck Source & Test Suites
```powershell
npm run typecheck
```

### 4. Lint & Verify Module Boundaries
```powershell
npm run lint
```

### 5. Run Deterministic Vitest Suite (100% Offline, Zero Credentials)
```powershell
npm test
```

### 6. Run Full Static & Unit Verification Check (Typecheck + Lint + Unit Tests)
```powershell
npm run check
```

### 7. Run Firebase Emulator Security & Integration Tests (Auth + Firestore + Storage)
```powershell
npm run test:emulators
```

---

## Launching Backend, Web Studio & Native Mobile (Expo Go)

1. **Start Backend API (`http://0.0.0.0:8081` in `offline_deterministic` mode):**
   ```powershell
   npm run build
   npm run dev:api
   ```

2. **Start Responsive Web Studio (`http://localhost:5173`):**
   ```powershell
   npm run dev:web
   ```

3. **Start Native Mobile App (Android & iOS via Expo Go):**
   ```powershell
   npm run dev:mobile
   ```
   - Scan the QR code with **Expo Go** on Android/iOS (device on the same Wi-Fi LAN as your PC).
   - Tap the top-right status pill in the Mobile Studio header and enter your PC's LAN URL (for example `http://192.168.1.50:8081`). Android emulators default to `http://10.0.2.2:8081`.

---

## Running Firebase Emulators Locally

`firebase-tools` is installed locally in `devDependencies` and configured against the offline demo project `demo-artforge-ai`. **No `firebase login`, Firebase cloud project, or API keys are required.**

- **Start Auth Emulator only (works without Java):**
  ```powershell
  npm run emulators:auth
  ```
- **Start Full Emulator Suite — Auth (`9099`), Firestore (`8080`), Storage (`9199`), Emulator UI (`4000`) (requires Java JDK 21+ on `PATH`):**
  ```powershell
  npm run emulators
  ```

*(Note: In Windows PowerShell 5.1, chain separate commands with `;` rather than `&&`.)*

---

## Runtime Modes & Credential Safety

1. **`PROVIDER_RUNTIME_MODE=offline_deterministic` (Default):**
   - Active automatically when no `.env` file or API keys exist.
   - Binds `demo-artforge-ai` and local loopback emulator hosts (`127.0.0.1`).
   - Stamps telemetry and jobs with `isSyntheticTestFixture: true`.
   - Hard-blocked when `NODE_ENV` is `staging` or `production`.
2. **`PROVIDER_RUNTIME_MODE=live`:**
   - Hard-disables synthetic test adapters (`allowOfflineTestAdapters = false`).
   - Refuses to execute or fake deliverables (`LIVE_PROVIDER_UNAVAILABLE`) unless real Firebase/GCP ADC or capability-scoped credentials are configured.
