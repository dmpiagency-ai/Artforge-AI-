import { z } from "zod";

const FORBIDDEN_FRONTEND_SECRET_PATTERNS: readonly RegExp[] = [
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

export class ClientEnvSecurityError extends Error {
  public readonly offendingKeys: readonly string[];

  constructor(offendingKeys: readonly string[]) {
    super(
      `Forbidden AI/server secret variable(s) detected in client VITE_* environment: ${offendingKeys.join(", ")}. Browser bundles must never hold AI provider credentials.`
    );
    this.name = "ClientEnvSecurityError";
    this.offendingKeys = offendingKeys;
  }
}

export const ClientEnvSchema = z.object({
  apiBaseUrl: z.url(),
  firebaseProjectId: z.string().min(1),
  useFirebaseEmulators: z.boolean(),
  firebaseAuthEmulatorHost: z.string().min(1),
  firestoreEmulatorHost: z.string().min(1)
});
export type ClientEnv = z.infer<typeof ClientEnvSchema>;

/**
 * Validates public client-side configuration and blocks accidental `VITE_*` AI secret exposure.
 * Phase 0 only provides contract and environment validation; no frontend UI is implemented in Phase 0.
 */
export function loadClientEnv(
  rawEnv: Readonly<Record<string, string | undefined>> = {}
): ClientEnv {
  const offendingKeys: string[] = [];

  for (const key of Object.keys(rawEnv)) {
    if (!key.startsWith("VITE_")) {
      continue;
    }
    if (
      FORBIDDEN_FRONTEND_SECRET_PATTERNS.some((pattern) => pattern.test(key))
    ) {
      offendingKeys.push(key);
    }
  }

  if (offendingKeys.length > 0) {
    throw new ClientEnvSecurityError(offendingKeys);
  }

  const useEmulatorsRaw = rawEnv.VITE_USE_FIREBASE_EMULATORS?.trim().toLowerCase();
  const useFirebaseEmulators =
    useEmulatorsRaw === undefined || useEmulatorsRaw === ""
      ? true
      : useEmulatorsRaw === "true" || useEmulatorsRaw === "1";

  return ClientEnvSchema.parse({
    apiBaseUrl: rawEnv.VITE_API_BASE_URL?.trim() || "http://127.0.0.1:8081",
    firebaseProjectId:
      rawEnv.VITE_FIREBASE_PROJECT_ID?.trim() || "demo-artforge-ai",
    useFirebaseEmulators,
    firebaseAuthEmulatorHost:
      rawEnv.VITE_FIREBASE_AUTH_EMULATOR_HOST?.trim() || "127.0.0.1:9099",
    firestoreEmulatorHost:
      rawEnv.VITE_FIRESTORE_EMULATOR_HOST?.trim() || "127.0.0.1:8080"
  });
}

export interface BrowserLocationLike {
  readonly origin: string;
  readonly protocol: string;
  readonly hostname: string;
  readonly port: string;
}

/**
 * Resolves the active browser API base URL:
 * 1. Explicit `VITE_API_BASE_URL` always wins when configured.
 * 2. When served through Vite dev (`5173`) or preview (`4173`), uses the same-origin Vite proxy
 *    (`location.origin` -> `http://127.0.0.1:8081`), eliminating cross-origin / Private Network Access
 *    blocks across `localhost`, `127.0.0.1`, and LAN IP origins while faithfully surfacing 502/network
 *    errors whenever port 8081 is unreachable.
 * 3. On any other static host, connects directly to `<protocol>//<hostname>:8081`.
 */
export function resolveBrowserApiBaseUrl(
  rawEnv: Readonly<Record<string, string | undefined>> = {},
  location?: BrowserLocationLike | null
): { readonly primaryBaseUrl: string; readonly directFallbackBaseUrl: string } {
  const explicit = rawEnv.VITE_API_BASE_URL?.trim();
  if (explicit) {
    return {
      primaryBaseUrl: explicit,
      directFallbackBaseUrl: explicit
    };
  }

  if (location && location.hostname) {
    const protocol =
      location.protocol === "https:" ? "https:" : "http:";
    const directHostUrl = `${protocol}//${location.hostname}:8081`;
    if (
      location.port === "5173" ||
      location.port === "4173" ||
      location.port === "3000" ||
      location.port === ""
    ) {
      return {
        primaryBaseUrl: location.origin,
        directFallbackBaseUrl: directHostUrl
      };
    }
    return {
      primaryBaseUrl: directHostUrl,
      directFallbackBaseUrl: "http://127.0.0.1:8081"
    };
  }

  return {
    primaryBaseUrl: "http://127.0.0.1:8081",
    directFallbackBaseUrl: "http://127.0.0.1:8081"
  };
}
