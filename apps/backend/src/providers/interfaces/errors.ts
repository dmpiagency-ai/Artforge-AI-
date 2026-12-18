import type { ApiErrorCode, UsageProviderName } from "@artforge/shared";

const SECRET_SCRUB_PATTERNS: readonly RegExp[] = [
  /AIza[0-9A-Za-z_-]{10,}/g,
  /sk-[0-9A-Za-z_-]{10,}/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
  /ya29\.[0-9A-Za-z_-]+/g
];

export function scrubProviderSecrets(message: string): string {
  let clean = message;
  for (const pattern of SECRET_SCRUB_PATTERNS) {
    clean = clean.replace(pattern, "[REDACTED_CREDENTIAL]");
  }
  return clean;
}

export interface ProviderErrorParams {
  readonly code: ApiErrorCode;
  readonly providerName: UsageProviderName;
  readonly modelId: string;
  readonly retryable: boolean;
  readonly message: string;
  readonly httpStatus?: number;
  readonly cause?: unknown;
}

export class ProviderError extends Error {
  public readonly code: ApiErrorCode;
  public readonly providerName: UsageProviderName;
  public readonly modelId: string;
  public readonly retryable: boolean;
  public readonly httpStatus?: number;

  constructor(params: ProviderErrorParams) {
    super(scrubProviderSecrets(params.message), { cause: params.cause });
    this.name = "ProviderError";
    this.code = params.code;
    this.providerName = params.providerName;
    this.modelId = params.modelId;
    this.retryable = params.retryable;
    this.httpStatus = params.httpStatus;
  }
}

export class ProviderRateLimitError extends ProviderError {
  public readonly retryAfterMs?: number;

  constructor(params: {
    providerName: UsageProviderName;
    modelId: string;
    message: string;
    retryAfterMs?: number;
    cause?: unknown;
  }) {
    super({
      code: "RATE_LIMITED",
      providerName: params.providerName,
      modelId: params.modelId,
      retryable: true,
      httpStatus: 429,
      message: params.message,
      cause: params.cause
    });
    this.name = "ProviderRateLimitError";
    this.retryAfterMs = params.retryAfterMs;
  }
}

export class ProviderTransientError extends ProviderError {
  constructor(params: {
    providerName: UsageProviderName;
    modelId: string;
    message: string;
    httpStatus?: 500 | 502 | 503 | 504;
    cause?: unknown;
  }) {
    super({
      code: "INTERNAL_ERROR",
      providerName: params.providerName,
      modelId: params.modelId,
      retryable: true,
      httpStatus: params.httpStatus ?? 503,
      message: params.message,
      cause: params.cause
    });
    this.name = "ProviderTransientError";
  }
}

export class ProviderModelAccessError extends ProviderError {
  constructor(params: {
    providerName: UsageProviderName;
    modelId: string;
    message: string;
    httpStatus?: 401 | 403 | 404;
    cause?: unknown;
  }) {
    super({
      code: "MODEL_ACCESS_DENIED",
      providerName: params.providerName,
      modelId: params.modelId,
      retryable: false,
      httpStatus: params.httpStatus ?? 403,
      message: params.message,
      cause: params.cause
    });
    this.name = "ProviderModelAccessError";
  }
}

export class ProviderSafetyBlockedError extends ProviderError {
  constructor(params: {
    providerName: UsageProviderName;
    modelId: string;
    message: string;
    cause?: unknown;
  }) {
    super({
      code: "CONTENT_POLICY_BLOCKED",
      providerName: params.providerName,
      modelId: params.modelId,
      retryable: false,
      httpStatus: 422,
      message: params.message,
      cause: params.cause
    });
    this.name = "ProviderSafetyBlockedError";
  }
}

export class ProviderSchemaValidationError extends ProviderError {
  public readonly issues: readonly string[];

  constructor(params: {
    providerName: UsageProviderName;
    modelId: string;
    message: string;
    issues: readonly string[];
    cause?: unknown;
  }) {
    super({
      code: "VALIDATION_ERROR",
      providerName: params.providerName,
      modelId: params.modelId,
      retryable: false,
      httpStatus: 502,
      message: params.message,
      cause: params.cause
    });
    this.name = "ProviderSchemaValidationError";
    this.issues = [...params.issues];
  }
}

export class ProviderCapabilityDisabledError extends ProviderError {
  constructor(params: {
    providerName: UsageProviderName;
    modelId: string;
    message: string;
  }) {
    super({
      code: "LIVE_PROVIDER_UNAVAILABLE",
      providerName: params.providerName,
      modelId: params.modelId,
      retryable: false,
      httpStatus: 503,
      message: params.message
    });
    this.name = "ProviderCapabilityDisabledError";
  }
}
