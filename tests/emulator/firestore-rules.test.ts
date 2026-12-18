import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment
} from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, updateDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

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

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  const fsEndpoint = parseHostPort(
    process.env.FIRESTORE_EMULATOR_HOST,
    "127.0.0.1",
    8080
  );
  testEnv = await initializeTestEnvironment({
    projectId: "demo-artforge-ai",
    firestore: {
      host: fsEndpoint.host,
      port: fsEndpoint.port,
      rules: firestoreRules
    }
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();

    await setDoc(doc(db, "creativeDirections/CINEMATIC_PRODUCT_FILM"), {
      id: "CINEMATIC_PRODUCT_FILM",
      title: "Cinematic Product Film"
    });
    await setDoc(doc(db, "directionInternalConfigs/CINEMATIC_PRODUCT_FILM"), {
      secretSystemPrompt: "PROPRIETARY_CANON"
    });
    await setDoc(doc(db, "visualAnalyses/hash_offline_deterministic"), {
      analysisId: "ana_01"
    });
    await setDoc(doc(db, "usageEvents/evt_01"), {
      eventId: "evt_01",
      ownerUserId: "user_a"
    });
    await setDoc(doc(db, "rateLimitBuckets/JOB_CREATE__user_a"), {
      count: 1
    });
    await setDoc(doc(db, "assetQuarantineSessions/ast_01"), {
      assetId: "ast_01",
      ownerUserId: "user_a"
    });
    await setDoc(doc(db, "users/user_a"), {
      userId: "user_a",
      quotaPolicy: { dailyJobLimit: 20, dailyJobsUsed: 0 }
    });
    await setDoc(doc(db, "projects/proj_a"), {
      projectId: "proj_a",
      ownerUserId: "user_a",
      title: "User A Project"
    });
    await setDoc(doc(db, "projects/proj_a/assets/ast_01"), {
      assetId: "ast_01",
      ownerUserId: "user_a"
    });
    await setDoc(doc(db, "projects/proj_a/references/ref_01"), {
      referenceId: "ref_01",
      ownerUserId: "user_a"
    });
    await setDoc(doc(db, "projects/proj_a/generatedAssets/gen_01"), {
      generatedAssetId: "gen_01",
      ownerUserId: "user_a"
    });
    await setDoc(doc(db, "generationJobs/job_a"), {
      jobId: "job_a",
      ownerUserId: "user_a"
    });
    await setDoc(doc(db, "generationJobs/job_a/blueprints/bp_01"), {
      blueprintId: "bp_01"
    });
    await setDoc(doc(db, "generationJobs/job_a/checkpoints/stage_0"), {
      stageId: "stage_0"
    });
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe("Firestore Security Rules (Emulator)", () => {
  it("allows public read-only access to /creativeDirections and blocks all client writes", async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const userADb = testEnv
      .authenticatedContext("user_a", { email_verified: true })
      .firestore();

    await assertSucceeds(
      getDoc(doc(anonDb, "creativeDirections/CINEMATIC_PRODUCT_FILM"))
    );
    await assertFails(
      setDoc(doc(anonDb, "creativeDirections/FAKE"), { id: "FAKE" })
    );
    await assertFails(
      setDoc(doc(userADb, "creativeDirections/CINEMATIC_PRODUCT_FILM"), {
        title: "Tampered"
      })
    );
  });

  it("denies unauthenticated and unverified users from accessing user/project/job documents", async () => {
    const anonDb = testEnv.unauthenticatedContext().firestore();
    const unverifiedDb = testEnv
      .authenticatedContext("user_a", { email_verified: false })
      .firestore();

    await assertFails(getDoc(doc(anonDb, "users/user_a")));
    await assertFails(getDoc(doc(anonDb, "projects/proj_a")));
    await assertFails(getDoc(doc(anonDb, "projects/proj_a/assets/ast_01")));

    await assertFails(getDoc(doc(unverifiedDb, "users/user_a")));
    await assertFails(getDoc(doc(unverifiedDb, "projects/proj_a")));
    await assertFails(getDoc(doc(unverifiedDb, "generationJobs/job_a")));
  });

  it("enforces owner read-only access and strict cross-tenant isolation", async () => {
    const userADb = testEnv
      .authenticatedContext("user_a", { email_verified: true })
      .firestore();
    const userBDb = testEnv
      .authenticatedContext("user_b", { email_verified: true })
      .firestore();

    // User A can read own records
    await assertSucceeds(getDoc(doc(userADb, "users/user_a")));
    await assertSucceeds(getDoc(doc(userADb, "projects/proj_a")));
    await assertSucceeds(getDoc(doc(userADb, "projects/proj_a/assets/ast_01")));
    await assertSucceeds(
      getDoc(doc(userADb, "projects/proj_a/references/ref_01"))
    );
    await assertSucceeds(
      getDoc(doc(userADb, "projects/proj_a/generatedAssets/gen_01"))
    );
    await assertSucceeds(getDoc(doc(userADb, "generationJobs/job_a")));
    await assertSucceeds(
      getDoc(doc(userADb, "generationJobs/job_a/blueprints/bp_01"))
    );

    // User B cannot read User A's records
    await assertFails(getDoc(doc(userBDb, "users/user_a")));
    await assertFails(getDoc(doc(userBDb, "projects/proj_a")));
    await assertFails(getDoc(doc(userBDb, "projects/proj_a/assets/ast_01")));
    await assertFails(getDoc(doc(userBDb, "generationJobs/job_a")));
    await assertFails(
      getDoc(doc(userBDb, "generationJobs/job_a/blueprints/bp_01"))
    );

    // Zero client mutations allowed even by the resource owner
    await assertFails(
      updateDoc(doc(userADb, "users/user_a"), {
        "quotaPolicy.dailyJobLimit": 999999
      })
    );
    await assertFails(
      setDoc(doc(userADb, "projects/proj_new"), {
        projectId: "proj_new",
        ownerUserId: "user_a"
      })
    );
    await assertFails(
      setDoc(doc(userADb, "projects/proj_a/assets/ast_injected"), {
        assetId: "ast_injected",
        ownerUserId: "user_a"
      })
    );
  });

  it("blocks all client reads and writes to internal/telemetry/quarantine collections", async () => {
    const userADb = testEnv
      .authenticatedContext("user_a", { email_verified: true })
      .firestore();

    const privatePaths = [
      "directionInternalConfigs/CINEMATIC_PRODUCT_FILM",
      "visualAnalyses/hash_offline_deterministic",
      "usageEvents/evt_01",
      "rateLimitBuckets/JOB_CREATE__user_a",
      "assetQuarantineSessions/ast_01",
      "generationJobs/job_a/checkpoints/stage_0"
    ];

    for (const docPath of privatePaths) {
      await assertFails(getDoc(doc(userADb, docPath)));
      await assertFails(
        setDoc(doc(userADb, docPath), { ownerUserId: "user_a", tampered: true })
      );
    }
  });
});
