import type {
  GoogleApiSurface,
  ProviderAuthMode,
  ProviderRuntimeMode
} from "@artforge/shared";
import type {
  ProviderCapabilitySlot,
  RuntimeConfig
} from "../../config/runtime-config.js";
import { scrubProviderSecrets } from "../interfaces/index.js";
import type { GoogleGenAiClientFactory } from "./credential-resolver.js";

export interface CapabilityEligibilityResult {
  readonly capability: ProviderCapabilitySlot;
  readonly enabled: boolean;
  readonly modelId: string;
  readonly apiSurface: GoogleApiSurface;
  readonly authMode: ProviderAuthMode;
  readonly location?: string;
  readonly eligible: boolean;
  readonly reason?: string;
}

export interface ModelEligibilityReport {
  readonly runtimeMode: ProviderRuntimeMode;
  readonly networkProbed: boolean;
  readonly eligibleCount: number;
  readonly totalEnabled: number;
  readonly results: readonly CapabilityEligibilityResult[];
}

const CAPABILITY_ORDER: readonly ProviderCapabilitySlot[] = [
  "reasoningVision",
  "imagePrimary",
  "imageMultiRef",
  "video",
  "optionalTts"
];

/**
 * Verifies configured model availability and auth readiness.
 * Never performs network calls in `offline_deterministic` mode.
 */
export class ModelEligibilityProbe {
  private readonly config: RuntimeConfig;
  private readonly clientFactory: GoogleGenAiClientFactory;

  constructor(params: {
    readonly config: RuntimeConfig;
    readonly clientFactory: GoogleGenAiClientFactory;
  }) {
    this.config = params.config;
    this.clientFactory = params.clientFactory;
  }

  public async probeAll(): Promise<ModelEligibilityReport> {
    if (this.config.runtimeMode === "offline_deterministic") {
      const results: CapabilityEligibilityResult[] = CAPABILITY_ORDER.map(
        (capability) => {
          const slot = this.config.models[capability];
          return {
            capability,
            enabled: slot.enabled,
            modelId: slot.modelId,
            apiSurface: slot.apiSurface,
            authMode: slot.authMode,
            eligible: false,
            reason: "Skipped network probe in offline_deterministic mode."
          };
        }
      );

      return {
        runtimeMode: this.config.runtimeMode,
        networkProbed: false,
        eligibleCount: 0,
        totalEnabled: results.filter((r) => r.enabled).length,
        results
      };
    }

    const results: CapabilityEligibilityResult[] = [];
    for (const capability of CAPABILITY_ORDER) {
      const slot = this.config.models[capability];
      if (!slot.enabled) {
        results.push({
          capability,
          enabled: false,
          modelId: slot.modelId,
          apiSurface: slot.apiSurface,
          authMode: slot.authMode,
          location: slot.gcpLocation,
          eligible: false,
          reason: "Capability disabled by configuration."
        });
        continue;
      }

      try {
        const apiVersionOverride =
          capability === "optionalTts" ? "v1beta" : undefined;
        const { client, binding } =
          await this.clientFactory.getClientForCapability(
            capability,
            apiVersionOverride
          );
        await client.models.get({ model: binding.modelId });
        results.push({
          capability,
          enabled: true,
          modelId: binding.modelId,
          apiSurface: binding.apiSurface,
          authMode: binding.authMode,
          location: binding.gcpLocation,
          eligible: true
        });
      } catch (err) {
        const rawMessage =
          err instanceof Error ? err.message : "Unknown model probe error";
        results.push({
          capability,
          enabled: true,
          modelId: slot.modelId,
          apiSurface: slot.apiSurface,
          authMode: slot.authMode,
          location: slot.gcpLocation,
          eligible: false,
          reason: scrubProviderSecrets(rawMessage)
        });
      }
    }

    return {
      runtimeMode: this.config.runtimeMode,
      networkProbed: true,
      eligibleCount: results.filter((r) => r.eligible).length,
      totalEnabled: results.filter((r) => r.enabled).length,
      results
    };
  }
}
