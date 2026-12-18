import { describe, expect, it } from "vitest";
import {
  CreativeDirectionCardDTOSchema,
  STUDIO_TOKENS
} from "@artforge/shared";
import { MobileEnvSecurityError, loadMobileEnv } from "../src/config/mobile-env.js";

describe("@artforge/mobile — Environment Hygiene & Shared Contract Linkage", () => {
  it("loads Android emulator / offline defaults without credentials", () => {
    const env = loadMobileEnv({});
    expect(env).toEqual({
      apiBaseUrl: "http://10.0.2.2:8081",
      firebaseProjectId: "demo-artforge-ai",
      useFirebaseEmulators: true
    });
  });

  it("blocks any EXPO_PUBLIC_* variable exposing AI provider or server secrets", () => {
    expect(() =>
      loadMobileEnv({
        EXPO_PUBLIC_API_BASE_URL: "http://192.168.1.50:8081",
        EXPO_PUBLIC_GEMINI_API_KEY: "should-never-exist"
      })
    ).toThrowError(MobileEnvSecurityError);

    expect(() =>
      loadMobileEnv({
        EXPO_PUBLIC_SERVICE_ACCOUNT_SECRET: "forbidden"
      })
    ).toThrowError(MobileEnvSecurityError);
  });

  it("reuses @artforge/shared tokens and Zod schemas", () => {
    expect(STUDIO_TOKENS.colors.accentGold).toBe("#D4AF6A");
    expect(typeof CreativeDirectionCardDTOSchema.safeParse).toBe("function");
  });
});
