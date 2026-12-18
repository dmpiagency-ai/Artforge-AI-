import { z } from "zod";
import {
  type ApiErrorCode,
  ApiErrorResponseSchema
} from "../contracts/api.js";
import {
  type CreativeDirectionCardDTO,
  CreativeDirectionCardDTOSchema,
  type CreativeDirectionCatalogResponse,
  CreativeDirectionCatalogResponseSchema
} from "../contracts/creative-direction-card.js";
import {
  type StudioJobListResponse,
  StudioJobListResponseSchema,
  type StudioProduceRequest,
  type StudioProductionResult,
  StudioProductionResultSchema
} from "../contracts/studio-production.js";
import { ProviderRuntimeModeSchema } from "../domain/enums.js";

export const BackendCapabilitiesSchema = z.object({
  productionPipeline: z.boolean(),
  motionStudio: z.boolean(),
  campaignPackExport: z.boolean(),
  geminiLiveEnabled: z.boolean()
});
export type BackendCapabilities = z.infer<typeof BackendCapabilitiesSchema>;

export const BackendHealthResponseSchema = z.object({
  status: z.literal("ok"),
  phase: z.number().int().nonnegative(),
  runtimeMode: ProviderRuntimeModeSchema,
  isSyntheticTestFixture: z.boolean(),
  capabilities: BackendCapabilitiesSchema.optional()
});
export type BackendHealthResponse = z.infer<typeof BackendHealthResponseSchema>;

export class StudioApiClientError extends Error {
  public readonly code: ApiErrorCode | "NETWORK_ERROR" | "INVALID_RESPONSE";
  public readonly httpStatus?: number;

  constructor(params: {
    code: ApiErrorCode | "NETWORK_ERROR" | "INVALID_RESPONSE";
    message: string;
    httpStatus?: number;
    cause?: unknown;
  }) {
    super(params.message, { cause: params.cause });
    this.name = "StudioApiClientError";
    this.code = params.code;
    this.httpStatus = params.httpStatus;
  }
}

export interface StudioApiClientOptions {
  readonly baseUrl: string;
  readonly fetchImpl?: typeof fetch;
}

export interface StudioApiClient {
  readonly baseUrl: string;
  getHealth(): Promise<BackendHealthResponse>;
  listCreativeDirections(): Promise<CreativeDirectionCatalogResponse>;
  getCreativeDirectionBySlug(slug: string): Promise<CreativeDirectionCardDTO>;
  produceStudioAsset(
    request: StudioProduceRequest
  ): Promise<StudioProductionResult>;
  listStudioJobs(): Promise<StudioJobListResponse>;
  getStudioJob(jobId: string): Promise<StudioProductionResult>;
}

function normalizeBaseUrl(rawUrl: string): string {
  return rawUrl.trim().replace(/\/+$/, "");
}

async function requestJson<T>(params: {
  readonly url: string;
  readonly method?: "GET" | "POST";
  readonly body?: unknown;
  readonly fetchImpl: typeof fetch;
  readonly schema: z.ZodType<T>;
}): Promise<T> {
  let response: Response;
  const invokeFetch = params.fetchImpl;
  const method = params.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json"
  };
  const init: RequestInit = {
    method,
    headers
  };
  if (params.body !== undefined) {
    headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(params.body);
  }

  try {
    response = await invokeFetch(params.url, init);
  } catch (err) {
    throw new StudioApiClientError({
      code: "NETWORK_ERROR",
      message: `Unable to reach ARTFORGE backend at ${params.url}.`,
      cause: err
    });
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch (err) {
    throw new StudioApiClientError({
      code: "INVALID_RESPONSE",
      httpStatus: response.status,
      message: `Backend returned non-JSON response (HTTP ${response.status}).`,
      cause: err
    });
  }

  if (!response.ok) {
    const parsedErr = ApiErrorResponseSchema.safeParse(body);
    if (parsedErr.success) {
      throw new StudioApiClientError({
        code: parsedErr.data.error.code,
        httpStatus: response.status,
        message: parsedErr.data.error.message
      });
    }
    throw new StudioApiClientError({
      code: "INTERNAL_ERROR",
      httpStatus: response.status,
      message: `Backend request failed with HTTP ${response.status}.`
    });
  }

  const parsed = params.schema.safeParse(body);
  if (!parsed.success) {
    throw new StudioApiClientError({
      code: "INVALID_RESPONSE",
      httpStatus: response.status,
      message: `Backend response failed contract validation: ${parsed.error.issues
        .map((i) => i.message)
        .join("; ")}`
    });
  }

  return parsed.data;
}

export function createStudioApiClient(
  options: StudioApiClientOptions
): StudioApiClient {
  const baseUrl = normalizeBaseUrl(options.baseUrl);
  const fetchImpl: typeof fetch = options.fetchImpl
    ? (input, init) => options.fetchImpl!(input, init)
    : (input, init) => globalThis.fetch(input, init);

  return {
    baseUrl,
    getHealth() {
      return requestJson({
        url: `${baseUrl}/health`,
        fetchImpl,
        schema: BackendHealthResponseSchema
      });
    },
    listCreativeDirections() {
      return requestJson({
        url: `${baseUrl}/api/v1/creative-directions`,
        fetchImpl,
        schema: CreativeDirectionCatalogResponseSchema
      });
    },
    getCreativeDirectionBySlug(slug: string) {
      return requestJson({
        url: `${baseUrl}/api/v1/creative-directions/${encodeURIComponent(slug)}`,
        fetchImpl,
        schema: CreativeDirectionCardDTOSchema
      });
    },
    produceStudioAsset(request: StudioProduceRequest) {
      return requestJson({
        url: `${baseUrl}/api/v1/studio/produce`,
        method: "POST",
        body: request,
        fetchImpl,
        schema: StudioProductionResultSchema
      });
    },
    listStudioJobs() {
      return requestJson({
        url: `${baseUrl}/api/v1/studio/jobs`,
        fetchImpl,
        schema: StudioJobListResponseSchema
      });
    },
    getStudioJob(jobId: string) {
      return requestJson({
        url: `${baseUrl}/api/v1/studio/jobs/${encodeURIComponent(jobId)}`,
        fetchImpl,
        schema: StudioProductionResultSchema
      });
    }
  };
}
