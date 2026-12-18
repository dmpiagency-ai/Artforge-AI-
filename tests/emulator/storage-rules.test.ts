import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment
} from "@firebase/rules-unit-testing";
import { getBytes, ref, uploadBytes } from "firebase/storage";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../.."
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

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  const stEndpoint = parseHostPort(
    process.env.FIREBASE_STORAGE_EMULATOR_HOST,
    "127.0.0.1",
    9199
  );
  testEnv = await initializeTestEnvironment({
    projectId: "demo-artforge-ai",
    storage: {
      host: stEndpoint.host,
      port: stEndpoint.port,
      rules: storageRules
    }
  });
});

beforeEach(async () => {
  await testEnv.clearStorage();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const storage = context.storage();
    await uploadBytes(
      ref(storage, "public/directions/cinematic/cover-v1.webp"),
      new Uint8Array([1, 2, 3, 4])
    );
    await uploadBytes(
      ref(storage, "quarantine/user_a/ast_01.png"),
      new Uint8Array([5, 6, 7, 8])
    );
    await uploadBytes(
      ref(storage, "users/user_a/projects/proj_a/inputs/ast_01.png"),
      new Uint8Array([9, 10, 11, 12])
    );
    await uploadBytes(
      ref(storage, "studio-assets/audio-library/track_01.wav"),
      new Uint8Array([13, 14, 15, 16])
    );
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

describe("Firebase Storage Security Rules (Emulator)", () => {
  it("allows public read-only access to /public/directions/** and denies writes", async () => {
    const anonStorage = testEnv.unauthenticatedContext().storage();
    const userAStorage = testEnv
      .authenticatedContext("user_a", { email_verified: true })
      .storage();

    await assertSucceeds(
      getBytes(ref(anonStorage, "public/directions/cinematic/cover-v1.webp"))
    );
    await assertFails(
      uploadBytes(
        ref(anonStorage, "public/directions/cinematic/hack.webp"),
        new Uint8Array([1])
      )
    );
    await assertFails(
      uploadBytes(
        ref(userAStorage, "public/directions/cinematic/hack.webp"),
        new Uint8Array([1])
      )
    );
  });

  it("keeps /quarantine/**, /users/**, and /studio-assets/** non-public and blocks direct client reads/writes", async () => {
    const anonStorage = testEnv.unauthenticatedContext().storage();
    const userAStorage = testEnv
      .authenticatedContext("user_a", { email_verified: true })
      .storage();
    const userBStorage = testEnv
      .authenticatedContext("user_b", { email_verified: true })
      .storage();

    const privatePaths = [
      "quarantine/user_a/ast_01.png",
      "users/user_a/projects/proj_a/inputs/ast_01.png",
      "studio-assets/audio-library/track_01.wav"
    ];

    for (const objectPath of privatePaths) {
      await assertFails(getBytes(ref(anonStorage, objectPath)));
      await assertFails(getBytes(ref(userAStorage, objectPath)));
      await assertFails(getBytes(ref(userBStorage, objectPath)));

      await assertFails(
        uploadBytes(ref(anonStorage, objectPath), new Uint8Array([9]))
      );
      await assertFails(
        uploadBytes(ref(userAStorage, objectPath), new Uint8Array([9]))
      );
      await assertFails(
        uploadBytes(ref(userBStorage, objectPath), new Uint8Array([9]))
      );
    }
  });
});
