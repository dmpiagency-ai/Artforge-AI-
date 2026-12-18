import { describe, expect, it } from "vitest";
import {
  ClientEnvSecurityError,
  CreativeDirectionCardDTOSchema,
  loadClientEnv,
  resolveBrowserApiBaseUrl
} from "../src/index.js";

describe("@artforge/web — Phase 0 client env hygiene & shared contract linkage", () => {
  it("loads local offline emulator defaults without requiring credentials", () => {
    const env = loadClientEnv({});

    expect(env).toEqual({
      apiBaseUrl: "http://127.0.0.1:8081",
      firebaseProjectId: "demo-artforge-ai",
      useFirebaseEmulators: true,
      firebaseAuthEmulatorHost: "127.0.0.1:9099",
      firestoreEmulatorHost: "127.0.0.1:8080"
    });
  });

  it("blocks any VITE_* variable attempting to expose AI provider or service-account secrets", () => {
    expect(() =>
      loadClientEnv({
        VITE_API_BASE_URL: "http://127.0.0.1:8081",
        VITE_GEMINI_API_KEY: "should-never-exist-in-client"
      })
    ).toThrowError(ClientEnvSecurityError);

    expect(() =>
      loadClientEnv({
        VITE_SERVICE_ACCOUNT_PRIVATE_KEY: "forbidden"
      })
    ).toThrowError(ClientEnvSecurityError);
  });

  it("links @artforge/shared CreativeDirectionCardDTOSchema cleanly", () => {
    expect(typeof CreativeDirectionCardDTOSchema.safeParse).toBe("function");
  });

  it("resolves same-origin Vite proxy URLs on ports 5173 and 4173 with direct 8081 fallback", () => {
    const devResolved = resolveBrowserApiBaseUrl({}, {
      origin: "http://localhost:5173",
      protocol: "http:",
      hostname: "localhost",
      port: "5173"
    });
    expect(devResolved).toEqual({
      primaryBaseUrl: "http://localhost:5173",
      directFallbackBaseUrl: "http://localhost:8081"
    });

    const lanResolved = resolveBrowserApiBaseUrl({}, {
      origin: "http://192.168.0.101:5173",
      protocol: "http:",
      hostname: "192.168.0.101",
      port: "5173"
    });
    expect(lanResolved).toEqual({
      primaryBaseUrl: "http://192.168.0.101:5173",
      directFallbackBaseUrl: "http://192.168.0.101:8081"
    });

    const explicitOverride = resolveBrowserApiBaseUrl(
      { VITE_API_BASE_URL: "http://127.0.0.1:8081" },
      {
        origin: "http://localhost:5173",
        protocol: "http:",
        hostname: "localhost",
        port: "5173"
      }
    );
    expect(explicitOverride).toEqual({
      primaryBaseUrl: "http://127.0.0.1:8081",
      directFallbackBaseUrl: "http://127.0.0.1:8081"
    });
  });
});
