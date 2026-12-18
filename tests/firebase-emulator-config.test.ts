import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_DEMO_FIREBASE_PROJECT_ID,
  DEFAULT_FIREBASE_EMULATOR_HOSTS
} from "../apps/backend/src/index.js";

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  ".."
);

describe("Firebase Emulator Suite offline configuration integrity", () => {
  it("configures .firebaserc with an offline demo-* project ID requiring zero cloud credentials", () => {
    const firebasercPath = path.join(rootDir, ".firebaserc");
    expect(fs.existsSync(firebasercPath)).toBe(true);

    const firebaserc = JSON.parse(fs.readFileSync(firebasercPath, "utf8")) as {
      projects?: { default?: string };
    };
    expect(firebaserc.projects?.default).toBe(DEFAULT_DEMO_FIREBASE_PROJECT_ID);
    expect(firebaserc.projects?.default?.startsWith("demo-")).toBe(true);
  });

  it("aligns firebase.json emulator hosts and ports with backend RuntimeConfig defaults", () => {
    const firebaseJsonPath = path.join(rootDir, "firebase.json");
    expect(fs.existsSync(firebaseJsonPath)).toBe(true);

    const firebaseJson = JSON.parse(
      fs.readFileSync(firebaseJsonPath, "utf8")
    ) as {
      firestore?: { rules?: string; indexes?: string };
      storage?: { rules?: string };
      emulators?: {
        singleProjectMode?: boolean;
        auth?: { host?: string; port?: number };
        firestore?: { host?: string; port?: number };
        storage?: { host?: string; port?: number };
      };
    };

    expect(firebaseJson.emulators?.singleProjectMode).toBe(true);

    const authEndpoint = `${firebaseJson.emulators?.auth?.host}:${firebaseJson.emulators?.auth?.port}`;
    const firestoreEndpoint = `${firebaseJson.emulators?.firestore?.host}:${firebaseJson.emulators?.firestore?.port}`;
    const storageEndpoint = `${firebaseJson.emulators?.storage?.host}:${firebaseJson.emulators?.storage?.port}`;

    expect(authEndpoint).toBe(DEFAULT_FIREBASE_EMULATOR_HOSTS.authHost);
    expect(firestoreEndpoint).toBe(
      DEFAULT_FIREBASE_EMULATOR_HOSTS.firestoreHost
    );
    expect(storageEndpoint).toBe(DEFAULT_FIREBASE_EMULATOR_HOSTS.storageHost);

    // Verify referenced Phase 0 bootstrap rules and indexes files exist
    expect(
      fs.existsSync(path.join(rootDir, firebaseJson.firestore?.rules ?? ""))
    ).toBe(true);
    expect(
      fs.existsSync(path.join(rootDir, firebaseJson.firestore?.indexes ?? ""))
    ).toBe(true);
    expect(
      fs.existsSync(path.join(rootDir, firebaseJson.storage?.rules ?? ""))
    ).toBe(true);
  });
});
