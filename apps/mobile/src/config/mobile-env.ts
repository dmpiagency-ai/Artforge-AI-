import { z } from "zod";

const FORBIDDEN_MOBILE_SECRET_PATTERNS: readonly RegExp[] = [
  /GEMINI/i,
  /GENAI/i,
  /VERTEX/i,
  /ANTHROPIC/i,
  /CLAUDE/i,
  /OPENAI/i,
  /SECRET/i,
  /PRIVATE_KEY/i,
  /SERVICE_ACCOUNT/i
];

export class MobileEnvSecurityError extends Error {
  public readonly offendingKeys: readonly string[];

  constructor(offendingKeys: readonly string[]) {
    super(
      `Forbidden AI/server secret variable(s) detected in EXPO_PUBLIC_* environment: ${offendingKeys.join(", ")}. Mobile bundles must never hold AI provider credentials.`
    );
    this.name = "MobileEnvSecurityError";
    this.offendingKeys = offendingKeys;
  }
}

export const MobileEnvSchema = z.object({
  apiBaseUrl: z.url(),
  firebaseProjectId: z.string().min(1),
  useFirebaseEmulators: z.boolean()
});
export type MobileEnv = z.infer<typeof MobileEnvSchema>;

/**
 * Validates public mobile app configuration and blocks accidental `EXPO_PUBLIC_*` AI secret exposure.
 * Defaults to Android emulator loopback (`http://10.0.2.2:8081`) when unset; Expo Go physical
 * devices can override via `EXPO_PUBLIC_API_BASE_URL` or the in-app Connection settings sheet.
 */
export function loadMobileEnv(
  rawEnv: Readonly<Record<string, string | undefined>> = {}
): MobileEnv {
  const offendingKeys: string[] = [];

  for (const key of Object.keys(rawEnv)) {
    if (!key.startsWith("EXPO_PUBLIC_")) {
      continue;
    }
    if (
      FORBIDDEN_MOBILE_SECRET_PATTERNS.some((pattern) => pattern.test(key))
    ) {
      offendingKeys.push(key);
    }
  }

  if (offendingKeys.length > 0) {
    throw new MobileEnvSecurityError(offendingKeys);
  }

  const useEmulatorsRaw = rawEnv.EXPO_PUBLIC_USE_FIREBASE_EMULATORS?.trim().toLowerCase();
  const useFirebaseEmulators =
    useEmulatorsRaw === undefined || useEmulatorsRaw === ""
      ? true
      : useEmulatorsRaw === "true" || useEmulatorsRaw === "1";

  return MobileEnvSchema.parse({
    apiBaseUrl:
      rawEnv.EXPO_PUBLIC_API_BASE_URL?.trim() || "http://10.0.2.2:8081",
    firebaseProjectId:
      rawEnv.EXPO_PUBLIC_FIREBASE_PROJECT_ID?.trim() || "demo-artforge-ai",
    useFirebaseEmulators
  });
}
