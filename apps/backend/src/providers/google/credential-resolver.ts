import { GoogleGenAI, type GoogleGenAIOptions } from "@google/genai";
import {
  LiveProviderUnavailableError,
  type ProviderCapabilitySlot,
  type RuntimeConfig
} from "../../config/runtime-config.js";
import type { ModelEndpointBinding } from "../interfaces/index.js";

export const CAPABILITY_API_KEY_ENV_MAP: Readonly<
  Record<ProviderCapabilitySlot, string>
> = {
  reasoningVision: "GEMINI_REASONING_API_KEY",
  imagePrimary: "GEMINI_IMAGE_API_KEY",
  imageMultiRef: "GEMINI_IMAGE_API_KEY",
  video: "GEMINI_VIDEO_API_KEY",
  optionalTts: "GEMINI_TTS_API_KEY"
};

export interface SecretResolver {
  resolveSecret(secretName: string): Promise<string | undefined>;
}

/**
 * Resolves capability-scoped API keys from server-side environment variables.
 * Never reads client `VITE_*` variables and never falls back to a shared catch-all key.
 */
export class EnvScopedSecretResolver implements SecretResolver {
  private readonly env: Readonly<Record<string, string | undefined>>;

  constructor(env: Readonly<Record<string, string | undefined>> = process.env) {
    this.env = env;
  }

  public async resolveSecret(secretName: string): Promise<string | undefined> {
    if (secretName.startsWith("VITE_")) {
      return undefined;
    }
    const raw = this.env[secretName]?.trim();
    return raw && raw.length > 0 ? raw : undefined;
  }
}

export interface GoogleGenerateContentPart {
  readonly text?: string;
  readonly inlineData?: {
    readonly mimeType: string;
    readonly data: string;
  };
}

export interface GoogleGenerateContentResponseLike {
  readonly text?: string;
  readonly candidates?: ReadonlyArray<{
    readonly finishReason?: string;
    readonly content?: {
      readonly parts?: ReadonlyArray<GoogleGenerateContentPart>;
    };
  }>;
  readonly usageMetadata?: {
    readonly promptTokenCount?: number;
    readonly candidatesTokenCount?: number;
    readonly cachedContentTokenCount?: number;
  };
  readonly responseId?: string;
}

export interface GoogleInteractionResponseLike {
  readonly id: string;
  readonly status?: string;
  readonly output_text?: string;
  readonly output_image?: {
    readonly data?: string;
    readonly mime_type?: string;
  };
  readonly output_video?: {
    readonly data?: string;
    readonly mime_type?: string;
  };
  readonly output_audio?: {
    readonly data?: string;
    readonly mime_type?: string;
  };
  readonly errors?: ReadonlyArray<{
    readonly code?: string;
    readonly message?: string;
  }>;
  readonly usage?: {
    readonly total_input_tokens?: number;
    readonly total_output_tokens?: number;
    readonly total_cached_tokens?: number;
  };
}

export interface GoogleModelInfoLike {
  readonly name?: string;
  readonly displayName?: string;
  readonly supportedActions?: readonly string[];
}

export interface GoogleSdkClient {
  readonly models: {
    generateContent(params: Record<string, unknown>): Promise<GoogleGenerateContentResponseLike>;
    get(params: { readonly model: string }): Promise<GoogleModelInfoLike>;
  };
  readonly interactions: {
    create(params: Record<string, unknown>): Promise<GoogleInteractionResponseLike>;
  };
}

export type GoogleSdkFactory = (options: GoogleGenAIOptions) => GoogleSdkClient;

function defaultGoogleSdkFactory(options: GoogleGenAIOptions): GoogleSdkClient {
  const sdk = new GoogleGenAI(options);
  return {
    models: {
      generateContent: (params) =>
        sdk.models.generateContent(params as never) as Promise<GoogleGenerateContentResponseLike>,
      get: (params) =>
        sdk.models.get(params as never) as Promise<GoogleModelInfoLike>
    },
    interactions: {
      create: (params) =>
        sdk.interactions.create(params as never) as Promise<GoogleInteractionResponseLike>
    }
  };
}

export function buildEndpointBindingFromConfig(
  config: RuntimeConfig,
  capability: ProviderCapabilitySlot,
  apiVersionOverride?: "v1" | "v1beta"
): ModelEndpointBinding {
  const slot = config.models[capability];
  if (slot.apiSurface === "OFFLINE_FIXTURE" || slot.authMode === "OFFLINE_NONE") {
    throw new LiveProviderUnavailableError(
      `Capability "${capability}" is bound to offline mode and cannot create a live endpoint binding.`,
      [`${capability}: live mode required`]
    );
  }

  return {
    capability,
    modelId: slot.modelId,
    apiSurface: slot.apiSurface,
    authMode: slot.authMode,
    gcpProjectId: slot.gcpProjectId,
    gcpLocation: slot.gcpLocation,
    apiVersion: apiVersionOverride,
    secretName:
      slot.authMode === "SCOPED_API_KEY"
        ? CAPABILITY_API_KEY_ENV_MAP[capability]
        : undefined
  };
}

/**
 * Constructs and caches authenticated `@google/genai` SDK clients per capability binding.
 * Strictly blocks live client creation unless `config.runtimeMode === "live"`.
 */
export class GoogleGenAiClientFactory {
  private readonly config: RuntimeConfig;
  private readonly secretResolver: SecretResolver;
  private readonly sdkFactory: GoogleSdkFactory;
  private readonly clients = new Map<string, GoogleSdkClient>();

  constructor(params: {
    readonly config: RuntimeConfig;
    readonly secretResolver?: SecretResolver;
    readonly sdkFactory?: GoogleSdkFactory;
  }) {
    this.config = params.config;
    this.secretResolver = params.secretResolver ?? new EnvScopedSecretResolver();
    this.sdkFactory = params.sdkFactory ?? defaultGoogleSdkFactory;
  }

  public async getClientForCapability(
    capability: ProviderCapabilitySlot,
    apiVersionOverride?: "v1" | "v1beta"
  ): Promise<{ client: GoogleSdkClient; binding: ModelEndpointBinding }> {
    if (this.config.runtimeMode !== "live") {
      throw new LiveProviderUnavailableError(
        `Cannot initialize live Google GenAI client while runtimeMode="${this.config.runtimeMode}".`,
        ["PROVIDER_RUNTIME_MODE=live"]
      );
    }

    const binding = buildEndpointBindingFromConfig(
      this.config,
      capability,
      apiVersionOverride
    );

    const cacheKey = `${binding.capability}:${binding.authMode}:${binding.gcpLocation ?? "api"}:${binding.apiVersion ?? "default"}`;
    const cached = this.clients.get(cacheKey);
    if (cached) {
      return { client: cached, binding };
    }

    let options: GoogleGenAIOptions;
    if (binding.authMode === "GCP_ADC_SERVICE_IDENTITY") {
      if (!binding.gcpProjectId) {
        throw new LiveProviderUnavailableError(
          `Capability "${capability}" configured for GCP_ADC_SERVICE_IDENTITY is missing GCP_PROJECT_ID.`,
          [`${capability}: GCP_PROJECT_ID`]
        );
      }
      options = {
        vertexai: true,
        project: binding.gcpProjectId,
        location: binding.gcpLocation ?? "us-central1",
        apiVersion: binding.apiVersion
      };
    } else {
      const secretName =
        binding.secretName ?? CAPABILITY_API_KEY_ENV_MAP[capability];
      const apiKey = await this.secretResolver.resolveSecret(secretName);
      if (!apiKey) {
        throw new LiveProviderUnavailableError(
          `Capability "${capability}" configured for SCOPED_API_KEY could not resolve secret "${secretName}".`,
          [`${capability}: ${secretName}`]
        );
      }
      options = {
        apiKey,
        apiVersion: binding.apiVersion
      };
    }

    const client = this.sdkFactory(options);
    this.clients.set(cacheKey, client);
    return { client, binding };
  }
}
