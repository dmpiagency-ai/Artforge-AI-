import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment
} from "@firebase/rules-unit-testing";
import { getBytes, ref } from "firebase/storage";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  AssetIntakeService,
  CreativeDirectionCatalogService,
  FirebaseAdminAssetBinaryStorage,
  FirestoreAssetIntakeRepository,
  FirestoreCreativeDirectionCatalogStore,
  FirestoreQuotaStore,
  FirestoreUsageEventStore,
  InternalQuotaAndRateLimitService,
  QuotaOrRateLimitError,
  UsageTelemetryService,
  createFirebaseAdminContext,
  loadRuntimeConfig,
  seedPublicCreativeDirectionsCatalog,
  type FirebaseAdminContext
} from "../../apps/backend/src/index.js";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const firestoreRules = fs.readFileSync(
  path.join(rootDir, "firestore.rules"),
  "utf8"
);
const storageRules = fs.readFileSync(
  path.join(rootDir, "storage.rules"),
  "utf8"
);

function parseHostPort(
  raw: string | undefined,
  fallbackHost: string,
  fallbackPort: number
): { host: string; port: number } {
  if (!raw) {
    return { host: fallbackHost, port: fallbackPort };
  }
  const [host, portStr] = raw.split(":");
  const port = Number(portStr);
  return {
    host: host || fallbackHost,
    port: Number.isInteger(port) && port > 0 ? port : fallbackPort
  };
}

let adminCtx: FirebaseAdminContext;
let rulesEnv: RulesTestEnvironment;

beforeAll(async () => {
  const config = loadRuntimeConfig({});
  adminCtx = createFirebaseAdminContext(config, "artforge-emulator-int");

  const fsEndpoint = parseHostPort(
    config.firebase.emulators.firestoreHost,
    "127.0.0.1",
    8080
  );
  const stEndpoint = parseHostPort(
    config.firebase.emulators.storageHost,
    "127.0.0.1",
    9199
  );

  rulesEnv = await initializeTestEnvironment({
    projectId: config.firebase.projectId,
    firestore: {
      host: fsEndpoint.host,
      port: fsEndpoint.port,
      rules: firestoreRules
    },
    storage: {
      host: stEndpoint.host,
      port: stEndpoint.port,
      rules: storageRules
    }
  });
});

beforeEach(async () => {
  await rulesEnv.clearFirestore();
  await rulesEnv.clearStorage();
});

afterAll(async () => {
  await rulesEnv?.cleanup();
  await adminCtx?.dispose();
});

describe("Phase 1 Backend Services against Firebase Emulators", () => {
  it("enforces atomic quotas & rate limits under concurrent Firestore transactions", async () => {
    const quotaService = new InternalQuotaAndRateLimitService(
      new FirestoreQuotaStore(adminCtx.firestore),
      {
        defaultQuotaPolicy: {
          dailyJobLimit: 10,
          totalTestJobCap: 50,
          concurrencyLimit: 2,
          liveProvidersAuthorized: false
        },
        rateLimits: {
          JOB_CREATE: { maxRequests: 3, windowMs: 60_000 },
          ASSET_UPLOAD_SESSION: { maxRequests: 20, windowMs: 60_000 },
          ASSET_FINALIZE: { maxRequests: 20, windowMs: 60_000 },
          ASSET_INTAKE: { maxRequests: 20, windowMs: 60_000 },
          CATALOG_READ: { maxRequests: 60, windowMs: 60_000 }
        }
      }
    );

    // Concurrent rate-limit calls: 3 succeed, 3 reject with RATE_LIMITED
    const rateOutcomes = await Promise.allSettled(
      Array.from({ length: 6 }, () =>
        quotaService.checkAndConsumeRateLimit({
          subjectKey: "user_fs_concurrent",
          operation: "JOB_CREATE"
        })
      )
    );
    expect(rateOutcomes.filter((o) => o.status === "fulfilled")).toHaveLength(
      3
    );
    const rateRejected = rateOutcomes.filter((o) => o.status === "rejected");
    expect(rateRejected).toHaveLength(3);
    for (const r of rateRejected) {
      expect(r.reason).toBeInstanceOf(QuotaOrRateLimitError);
      expect((r.reason as QuotaOrRateLimitError).code).toBe("RATE_LIMITED");
    }

    // Concurrent job slot acquisitions: 2 succeed, 4 reject with CONCURRENCY_LIMIT_REACHED
    const slotOutcomes = await Promise.allSettled(
      Array.from({ length: 6 }, () =>
        quotaService.acquireJobSlot({ userId: "user_fs_concurrent" })
      )
    );
    expect(slotOutcomes.filter((o) => o.status === "fulfilled")).toHaveLength(
      2
    );
    const slotRejected = slotOutcomes.filter((o) => o.status === "rejected");
    expect(slotRejected).toHaveLength(4);
    for (const r of slotRejected) {
      expect((r.reason as QuotaOrRateLimitError).code).toBe(
        "CONCURRENCY_LIMIT_REACHED"
      );
    }
  });

  it("persists sanitized usageEvents, runs 4-gate AssetIntake into Storage/Firestore Emulators, and keeps quarantine non-public", async () => {
    const config = loadRuntimeConfig({});
    const telemetryService = new UsageTelemetryService(
      new FirestoreUsageEventStore(adminCtx.firestore),
      config
    );
    const intakeService = new AssetIntakeService({
      repository: new FirestoreAssetIntakeRepository(adminCtx.firestore),
      storage: new FirebaseAdminAssetBinaryStorage(adminCtx.bucket),
      telemetryService,
      config
    });

    await adminCtx.firestore.collection("projects").doc("proj_emu_1").set({
      projectId: "proj_emu_1",
      ownerUserId: "user_emu_a",
      title: "Emulator Project"
    });

    const pngBuffer = await sharp({
      create: {
        width: 512,
        height: 512,
        channels: 4,
        background: { r: 30, g: 60, b: 90, alpha: 1 }
      }
    })
      .png()
      .toBuffer();

    const result = await intakeService.ingestAsset({
      actor: { userId: "user_emu_a", emailVerified: true },
      projectId: "proj_emu_1",
      originalFilename: "product.png",
      assetKind: "SOURCE_IMAGE",
      buffer: pngBuffer
    });

    expect(result.quarantineRecord.status).toBe("VERIFIED");
    expect(result.quarantineRecord.malwareScanStatus).toBe("NOT_CONFIGURED");

    // Verify object exists in Storage Emulator via Admin SDK
    const [quarantineExists] = await adminCtx.bucket
      .file(result.quarantineRecord.quarantineStoragePath)
      .exists();
    expect(quarantineExists).toBe(true);

    // Verify unauthenticated and authenticated clients CANNOT read quarantined or user files directly
    const anonStorage = rulesEnv
      .unauthenticatedContext()
      .storage(`gs://${config.firebase.storageBucket}`);
    const userAStorage = rulesEnv
      .authenticatedContext("user_emu_a", { email_verified: true })
      .storage(`gs://${config.firebase.storageBucket}`);

    await assertFails(
      getBytes(
        ref(anonStorage, result.quarantineRecord.quarantineStoragePath)
      )
    );
    await assertFails(
      getBytes(
        ref(userAStorage, result.quarantineRecord.quarantineStoragePath)
      )
    );
    await assertFails(
      getBytes(ref(userAStorage, result.quarantineRecord.verifiedStoragePath))
    );

    // Verify telemetry event in /usageEvents
    const events = await telemetryService.listEventsByUser("user_emu_a");
    expect(events).toHaveLength(1);
    expect(events[0]?.runtimeMode).toBe("offline_deterministic");
  });

  it("seeds and serves all 5 CreativeDirectionCardDTOs from Firestore Emulator", async () => {
    const seededCount = await seedPublicCreativeDirectionsCatalog(
      adminCtx.firestore
    );
    expect(seededCount).toBe(5);

    const catalogService = new CreativeDirectionCatalogService(
      new FirestoreCreativeDirectionCatalogStore(adminCtx.firestore)
    );
    const catalog = await catalogService.listCatalog();

    expect(catalog.directions).toHaveLength(5);
    expect(catalog.directions.map((d) => d.id)).toEqual([
      "CINEMATIC_PRODUCT_FILM",
      "CORPORATE_CREATIVE_ADS",
      "PERFORMANCE_MARKETING",
      "MICRO_DRAMA_PRODUCT_STORY",
      "ARTISTIC_GRAPHIC_DESIGN"
    ]);
  });
});
