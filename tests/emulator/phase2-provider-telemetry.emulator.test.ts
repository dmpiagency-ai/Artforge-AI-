import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertFails,
  initializeTestEnvironment,
  type RulesTestEnvironment
} from "@firebase/rules-unit-testing";
import { doc, getDoc } from "firebase/firestore";
import sharp from "sharp";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  FirestoreUsageEventStore,
  ProviderRouter,
  UsageTelemetryService,
  createFirebaseAdminContext,
  loadRuntimeConfig,
  type FirebaseAdminContext,
  type ProviderExecutionContext
} from "../../apps/backend/src/index.js";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
);
const firestoreRules = fs.readFileSync(
  path.join(rootDir, "firestore.rules"),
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
  adminCtx = createFirebaseAdminContext(config, "artforge-phase2-emulator");
  const fsEndpoint = parseHostPort(
    config.firebase.emulators.firestoreHost,
    "127.0.0.1",
    8080
  );

  rulesEnv = await initializeTestEnvironment({
    projectId: config.firebase.projectId,
    firestore: {
      host: fsEndpoint.host,
      port: fsEndpoint.port,
      rules: firestoreRules
    }
  });
});

beforeEach(async () => {
  await rulesEnv.clearFirestore();
});

afterAll(async () => {
  await rulesEnv?.cleanup();
  await adminCtx?.dispose();
});

describe("Phase 2 ProviderRouter Telemetry against Firestore Emulator", () => {
  it("routes offline_deterministic calls, persists UsageEvents in /usageEvents, and blocks client reads", async () => {
    const config = loadRuntimeConfig({});
    const telemetryService = new UsageTelemetryService(
      new FirestoreUsageEventStore(adminCtx.firestore),
      config
    );
    const router = new ProviderRouter({ config, telemetryService });

    const png = await sharp({
      create: {
        width: 512,
        height: 512,
        channels: 4,
        background: { r: 20, g: 30, b: 40, alpha: 1 }
      }
    })
      .png()
      .toBuffer();

    const ctx: ProviderExecutionContext = {
      jobId: "job_emu_p2",
      userId: "user_emu_p2",
      directionId: "CORPORATE_CREATIVE_ADS",
      stageName: "VisualIntelligence",
      runtimeMode: "offline_deterministic",
      qualityTier: "STANDARD",
      timeoutMs: 10_000,
      idempotencyKey: "idem_emu_p2"
    };

    const result = await router.analyzeSourceAsset(
      { imageBuffer: png, mimeType: "image/png", width: 512, height: 512 },
      ctx
    );

    expect(result.usage.isSyntheticTestFixture).toBe(true);

    const events = await telemetryService.listEventsByUser("user_emu_p2");
    expect(events).toHaveLength(1);
    const storedEvent = events[0]!;
    expect(storedEvent.runtimeMode).toBe("offline_deterministic");
    expect(storedEvent.isSyntheticTestFixture).toBe(true);

    // Client read on /usageEvents remains denied by firestore.rules
    const clientDb = rulesEnv
      .authenticatedContext("user_emu_p2", { email_verified: true })
      .firestore();
    await assertFails(getDoc(doc(clientDb, `usageEvents/${storedEvent.eventId}`)));
  });
});
