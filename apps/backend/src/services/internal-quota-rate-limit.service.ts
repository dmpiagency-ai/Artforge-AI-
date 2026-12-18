import type { Firestore } from "firebase-admin/firestore";
import {
  type ApiErrorCode,
  type InternalQuotaPolicy,
  type QuotaOperation,
  type UserQuotaDocument,
  UserQuotaDocumentSchema
} from "@artforge/shared";
import { stripUndefinedDeep } from "../persistence/firestore-serialize.js";

export interface RateLimitRule {
  readonly maxRequests: number;
  readonly windowMs: number;
}

export interface DefaultInternalQuotaConfig {
  readonly dailyJobLimit: number;
  readonly totalTestJobCap: number | null;
  readonly concurrencyLimit: number;
  readonly liveProvidersAuthorized: boolean;
}

export interface InternalLimitsConfig {
  readonly defaultQuotaPolicy: DefaultInternalQuotaConfig;
  readonly rateLimits: Readonly<Record<QuotaOperation, RateLimitRule>>;
}

export const DEFAULT_INTERNAL_LIMITS_CONFIG: InternalLimitsConfig = {
  defaultQuotaPolicy: {
    dailyJobLimit: 20,
    totalTestJobCap: 100,
    concurrencyLimit: 2,
    liveProvidersAuthorized: false
  },
  rateLimits: {
    JOB_CREATE: { maxRequests: 6, windowMs: 60_000 },
    ASSET_UPLOAD_SESSION: { maxRequests: 20, windowMs: 60_000 },
    ASSET_FINALIZE: { maxRequests: 20, windowMs: 60_000 },
    ASSET_INTAKE: { maxRequests: 20, windowMs: 60_000 },
    CATALOG_READ: { maxRequests: 60, windowMs: 60_000 }
  }
};

export type QuotaErrorCode = Extract<
  ApiErrorCode,
  "RATE_LIMITED" | "QUOTA_EXCEEDED" | "CONCURRENCY_LIMIT_REACHED" | "FORBIDDEN"
>;

export class QuotaOrRateLimitError extends Error {
  public readonly code: QuotaErrorCode;
  public readonly httpStatus: 429 | 403;
  public readonly details: Readonly<Record<string, unknown>>;

  constructor(
    code: QuotaErrorCode,
    httpStatus: 429 | 403,
    message: string,
    details: Readonly<Record<string, unknown>> = {}
  ) {
    super(message);
    this.name = "QuotaOrRateLimitError";
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

export interface RateLimitCheckResult {
  readonly allowed: true;
  readonly operation: QuotaOperation;
  readonly limit: number;
  readonly remaining: number;
  readonly resetAtIso: string;
}

export interface QuotaStore {
  consumeRateLimitBucket(params: {
    bucketId: string;
    maxRequests: number;
    windowMs: number;
    nowMs: number;
  }): Promise<{
    allowed: boolean;
    count: number;
    limit: number;
    resetAtMs: number;
  }>;

  runUserQuotaTransaction<T>(
    userId: string,
    updater: (existing: UserQuotaDocument | null) => {
      nextDoc?: UserQuotaDocument;
      result: T;
    }
  ): Promise<T>;

  getUserQuotaDocument(userId: string): Promise<UserQuotaDocument | null>;
}

const ONE_DAY_MS = 24 * 60 * 60 * 1000;

function sanitizeBucketKey(raw: string): string {
  return raw.replace(/[^A-Za-z0-9_.:-]/g, "_").slice(0, 128);
}

function isFirestoreContentionError(err: unknown): boolean {
  if (!err || typeof err !== "object") {
    return false;
  }
  const maybe = err as { code?: unknown; message?: unknown };
  if (maybe.code === 10 || maybe.code === "aborted" || maybe.code === "ABORTED") {
    return true;
  }
  if (typeof maybe.message === "string") {
    return /ABORTED|cross-transaction contention|too much contention/i.test(
      maybe.message
    );
  }
  return false;
}

async function runTransactionWithRetry<T>(
  firestore: Firestore,
  fn: Parameters<Firestore["runTransaction"]>[0],
  maxAttempts = 12
): Promise<T> {
  let attempt = 0;
  for (;;) {
    try {
      return (await firestore.runTransaction(fn)) as T;
    } catch (err) {
      attempt += 1;
      if (attempt >= maxAttempts || !isFirestoreContentionError(err)) {
        throw err;
      }
      const jitterMs = 5 + Math.floor(Math.random() * 20);
      await new Promise((resolve) => setTimeout(resolve, jitterMs));
    }
  }
}

export class FirestoreQuotaStore implements QuotaStore {
  private readonly firestore: Firestore;

  constructor(firestore: Firestore) {
    this.firestore = firestore;
  }

  public async consumeRateLimitBucket(params: {
    bucketId: string;
    maxRequests: number;
    windowMs: number;
    nowMs: number;
  }): Promise<{
    allowed: boolean;
    count: number;
    limit: number;
    resetAtMs: number;
  }> {
    const docRef = this.firestore
      .collection("rateLimitBuckets")
      .doc(params.bucketId);

    return runTransactionWithRetry(this.firestore, async (tx) => {
      const snap = await tx.get(docRef);
      const data = snap.exists
        ? (snap.data() as {
            count?: number;
            windowStartMs?: number;
            resetAtMs?: number;
          })
        : undefined;

      const isActiveWindow =
        data !== undefined &&
        typeof data.resetAtMs === "number" &&
        typeof data.count === "number" &&
        params.nowMs < data.resetAtMs;

      const windowStartMs = isActiveWindow
        ? (data.windowStartMs ?? params.nowMs)
        : params.nowMs;
      const resetAtMs = isActiveWindow
        ? (data.resetAtMs as number)
        : params.nowMs + params.windowMs;
      const currentCount = isActiveWindow ? (data.count as number) : 0;

      if (currentCount >= params.maxRequests) {
        return {
          allowed: false,
          count: currentCount,
          limit: params.maxRequests,
          resetAtMs
        };
      }

      const nextCount = currentCount + 1;
      tx.set(docRef, {
        bucketId: params.bucketId,
        count: nextCount,
        windowStartMs,
        resetAtMs,
        updatedAt: new Date(params.nowMs).toISOString()
      });

      return {
        allowed: true,
        count: nextCount,
        limit: params.maxRequests,
        resetAtMs
      };
    });
  }

  public async runUserQuotaTransaction<T>(
    userId: string,
    updater: (existing: UserQuotaDocument | null) => {
      nextDoc?: UserQuotaDocument;
      result: T;
    }
  ): Promise<T> {
    const docRef = this.firestore.collection("users").doc(userId);
    return runTransactionWithRetry(this.firestore, async (tx) => {
      const snap = await tx.get(docRef);
      const existing = snap.exists
        ? UserQuotaDocumentSchema.parse(snap.data())
        : null;
      const outcome = updater(existing);
      if (outcome.nextDoc) {
        tx.set(
          docRef,
          stripUndefinedDeep(UserQuotaDocumentSchema.parse(outcome.nextDoc))
        );
      }
      return outcome.result;
    });
  }

  public async getUserQuotaDocument(
    userId: string
  ): Promise<UserQuotaDocument | null> {
    const snap = await this.firestore.collection("users").doc(userId).get();
    if (!snap.exists) {
      return null;
    }
    return UserQuotaDocumentSchema.parse(snap.data());
  }
}

export class InMemoryQuotaStore implements QuotaStore {
  private readonly buckets = new Map<
    string,
    { count: number; resetAtMs: number }
  >();
  private readonly users = new Map<string, UserQuotaDocument>();
  private readonly locks = new Map<string, Promise<unknown>>();

  private runSerialized<T>(key: string, fn: () => T | Promise<T>): Promise<T> {
    const prev = this.locks.get(key) ?? Promise.resolve();
    const next = prev.then(() => fn());
    this.locks.set(
      key,
      next.catch(() => undefined)
    );
    return next;
  }

  public consumeRateLimitBucket(params: {
    bucketId: string;
    maxRequests: number;
    windowMs: number;
    nowMs: number;
  }): Promise<{
    allowed: boolean;
    count: number;
    limit: number;
    resetAtMs: number;
  }> {
    return this.runSerialized(`bucket:${params.bucketId}`, () => {
      const existing = this.buckets.get(params.bucketId);
      const active = existing && params.nowMs < existing.resetAtMs;
      const resetAtMs = active
        ? existing.resetAtMs
        : params.nowMs + params.windowMs;
      const currentCount = active ? existing.count : 0;

      if (currentCount >= params.maxRequests) {
        return {
          allowed: false,
          count: currentCount,
          limit: params.maxRequests,
          resetAtMs
        };
      }

      const nextCount = currentCount + 1;
      this.buckets.set(params.bucketId, { count: nextCount, resetAtMs });
      return {
        allowed: true,
        count: nextCount,
        limit: params.maxRequests,
        resetAtMs
      };
    });
  }

  public runUserQuotaTransaction<T>(
    userId: string,
    updater: (existing: UserQuotaDocument | null) => {
      nextDoc?: UserQuotaDocument;
      result: T;
    }
  ): Promise<T> {
    return this.runSerialized(`user:${userId}`, () => {
      const existing = this.users.get(userId) ?? null;
      const outcome = updater(existing);
      if (outcome.nextDoc) {
        this.users.set(userId, UserQuotaDocumentSchema.parse(outcome.nextDoc));
      }
      return outcome.result;
    });
  }

  public async getUserQuotaDocument(
    userId: string
  ): Promise<UserQuotaDocument | null> {
    return this.users.get(userId) ?? null;
  }
}

export function mergeInternalLimitsConfig(
  overrides?: {
    defaultQuotaPolicy?: Partial<DefaultInternalQuotaConfig>;
    rateLimits?: Partial<Record<QuotaOperation, RateLimitRule>>;
  }
): InternalLimitsConfig {
  return {
    defaultQuotaPolicy: {
      ...DEFAULT_INTERNAL_LIMITS_CONFIG.defaultQuotaPolicy,
      ...overrides?.defaultQuotaPolicy
    },
    rateLimits: {
      ...DEFAULT_INTERNAL_LIMITS_CONFIG.rateLimits,
      ...overrides?.rateLimits
    }
  };
}

/**
 * Enforces internal operational quotas, concurrency caps, and per-user/per-operation rate limits
 * atomically without any billing, credit, or payment logic.
 */
export class InternalQuotaAndRateLimitService {
  private readonly store: QuotaStore;
  private readonly config: InternalLimitsConfig;

  constructor(
    store: QuotaStore,
    limitsOverrides?: {
      defaultQuotaPolicy?: Partial<DefaultInternalQuotaConfig>;
      rateLimits?: Partial<Record<QuotaOperation, RateLimitRule>>;
    }
  ) {
    this.store = store;
    this.config = mergeInternalLimitsConfig(limitsOverrides);
  }

  public getLimitsConfig(): InternalLimitsConfig {
    return this.config;
  }

  public async checkAndConsumeRateLimit(params: {
    subjectKey: string;
    operation: QuotaOperation;
    nowMs?: number;
  }): Promise<RateLimitCheckResult> {
    const nowMs = params.nowMs ?? Date.now();
    const rule = this.config.rateLimits[params.operation];
    const bucketId = `${params.operation}__${sanitizeBucketKey(params.subjectKey)}`;

    const result = await this.store.consumeRateLimitBucket({
      bucketId,
      maxRequests: rule.maxRequests,
      windowMs: rule.windowMs,
      nowMs
    });

    if (!result.allowed) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((result.resetAtMs - nowMs) / 1000)
      );
      throw new QuotaOrRateLimitError(
        "RATE_LIMITED",
        429,
        `Rate limit exceeded for ${params.operation} (${result.limit} requests per ${Math.round(rule.windowMs / 1000)}s). Retry in ${retryAfterSeconds}s.`,
        {
          operation: params.operation,
          limit: result.limit,
          current: result.count,
          retryAfterSeconds,
          resetAtIso: new Date(result.resetAtMs).toISOString()
        }
      );
    }

    return {
      allowed: true,
      operation: params.operation,
      limit: result.limit,
      remaining: Math.max(0, result.limit - result.count),
      resetAtIso: new Date(result.resetAtMs).toISOString()
    };
  }

  public async upsertUserQuotaPolicy(params: {
    userId: string;
    email?: string;
    displayName?: string;
    accessRole?: UserQuotaDocument["accessRole"];
    accountStatus?: UserQuotaDocument["accountStatus"];
    quotaPolicy?: Partial<InternalQuotaPolicy>;
    now?: Date;
  }): Promise<UserQuotaDocument> {
    const nowDate = params.now ?? new Date();
    const nowIso = nowDate.toISOString();

    return this.store.runUserQuotaTransaction(params.userId, (existing) => {
      const baseDoc =
        existing ?? this.createDefaultUserDocument(params.userId, nowDate);
      const nextDoc: UserQuotaDocument = {
        ...baseDoc,
        email: params.email ?? baseDoc.email,
        displayName: params.displayName ?? baseDoc.displayName,
        accessRole: params.accessRole ?? baseDoc.accessRole,
        accountStatus: params.accountStatus ?? baseDoc.accountStatus,
        quotaPolicy: {
          ...baseDoc.quotaPolicy,
          ...params.quotaPolicy
        },
        updatedAt: nowIso
      };
      return { nextDoc, result: nextDoc };
    });
  }

  public async acquireJobSlot(params: {
    userId: string;
    requireLiveAuthorization?: boolean;
    now?: Date;
  }): Promise<InternalQuotaPolicy> {
    const nowDate = params.now ?? new Date();
    const nowMs = nowDate.getTime();
    const nowIso = nowDate.toISOString();

    return this.store.runUserQuotaTransaction(params.userId, (existing) => {
      const userDoc =
        existing ?? this.createDefaultUserDocument(params.userId, nowDate);

      if (userDoc.accountStatus !== "ACTIVE") {
        throw new QuotaOrRateLimitError(
          "FORBIDDEN",
          403,
          "Account is suspended and cannot submit jobs.",
          { userId: params.userId, accountStatus: userDoc.accountStatus }
        );
      }

      const resetTimeMs = Date.parse(userDoc.quotaPolicy.dailyWindowResetAt);
      const windowExpired = Number.isNaN(resetTimeMs) || nowMs >= resetTimeMs;

      const effectiveDailyUsed = windowExpired
        ? 0
        : userDoc.quotaPolicy.dailyJobsUsed;
      const effectiveResetAt = windowExpired
        ? new Date(nowMs + ONE_DAY_MS).toISOString()
        : userDoc.quotaPolicy.dailyWindowResetAt;

      if (
        params.requireLiveAuthorization &&
        !userDoc.quotaPolicy.liveProvidersAuthorized
      ) {
        throw new QuotaOrRateLimitError(
          "FORBIDDEN",
          403,
          "User is not authorized for live provider execution.",
          { userId: params.userId, liveProvidersAuthorized: false }
        );
      }

      if (
        userDoc.quotaPolicy.activeJobCount >=
        userDoc.quotaPolicy.concurrencyLimit
      ) {
        throw new QuotaOrRateLimitError(
          "CONCURRENCY_LIMIT_REACHED",
          429,
          `Concurrency limit reached (${userDoc.quotaPolicy.activeJobCount}/${userDoc.quotaPolicy.concurrencyLimit} active jobs). Wait for an active job to finish.`,
          {
            operation: "JOB_CREATE",
            limit: userDoc.quotaPolicy.concurrencyLimit,
            current: userDoc.quotaPolicy.activeJobCount
          }
        );
      }

      if (effectiveDailyUsed >= userDoc.quotaPolicy.dailyJobLimit) {
        throw new QuotaOrRateLimitError(
          "QUOTA_EXCEEDED",
          429,
          `Daily internal test quota reached (${effectiveDailyUsed}/${userDoc.quotaPolicy.dailyJobLimit} jobs). Resets at ${effectiveResetAt}.`,
          {
            operation: "JOB_CREATE",
            limit: userDoc.quotaPolicy.dailyJobLimit,
            current: effectiveDailyUsed,
            resetAtIso: effectiveResetAt
          }
        );
      }

      if (
        userDoc.quotaPolicy.totalTestJobCap !== null &&
        userDoc.quotaPolicy.lifetimeJobsRun >=
          userDoc.quotaPolicy.totalTestJobCap
      ) {
        throw new QuotaOrRateLimitError(
          "QUOTA_EXCEEDED",
          429,
          `Lifetime internal test cap reached (${userDoc.quotaPolicy.lifetimeJobsRun}/${userDoc.quotaPolicy.totalTestJobCap} jobs).`,
          {
            operation: "JOB_CREATE",
            limit: userDoc.quotaPolicy.totalTestJobCap,
            current: userDoc.quotaPolicy.lifetimeJobsRun
          }
        );
      }

      const nextPolicy: InternalQuotaPolicy = {
        ...userDoc.quotaPolicy,
        dailyJobsUsed: effectiveDailyUsed + 1,
        dailyWindowResetAt: effectiveResetAt,
        lifetimeJobsRun: userDoc.quotaPolicy.lifetimeJobsRun + 1,
        activeJobCount: userDoc.quotaPolicy.activeJobCount + 1
      };

      const nextDoc: UserQuotaDocument = {
        ...userDoc,
        quotaPolicy: nextPolicy,
        updatedAt: nowIso
      };

      return { nextDoc, result: nextPolicy };
    });
  }

  public async releaseJobSlot(params: {
    userId: string;
    now?: Date;
  }): Promise<InternalQuotaPolicy> {
    const nowDate = params.now ?? new Date();
    const nowIso = nowDate.toISOString();

    return this.store.runUserQuotaTransaction(params.userId, (existing) => {
      const userDoc =
        existing ?? this.createDefaultUserDocument(params.userId, nowDate);
      const nextPolicy: InternalQuotaPolicy = {
        ...userDoc.quotaPolicy,
        activeJobCount: Math.max(0, userDoc.quotaPolicy.activeJobCount - 1)
      };
      const nextDoc: UserQuotaDocument = {
        ...userDoc,
        quotaPolicy: nextPolicy,
        updatedAt: nowIso
      };
      return { nextDoc, result: nextPolicy };
    });
  }

  public async getUserQuotaStatus(
    userId: string
  ): Promise<UserQuotaDocument | null> {
    return this.store.getUserQuotaDocument(userId);
  }

  private createDefaultUserDocument(
    userId: string,
    now: Date
  ): UserQuotaDocument {
    const nowIso = now.toISOString();
    const resetAtIso = new Date(now.getTime() + ONE_DAY_MS).toISOString();

    return {
      userId,
      email: `${userId}@offline.artforge.local`,
      displayName: `Internal Tester (${userId})`,
      accessRole: "INTERNAL_TESTER",
      accountStatus: "ACTIVE",
      quotaPolicy: {
        dailyJobLimit: this.config.defaultQuotaPolicy.dailyJobLimit,
        dailyJobsUsed: 0,
        dailyWindowResetAt: resetAtIso,
        totalTestJobCap: this.config.defaultQuotaPolicy.totalTestJobCap,
        lifetimeJobsRun: 0,
        concurrencyLimit: this.config.defaultQuotaPolicy.concurrencyLimit,
        activeJobCount: 0,
        liveProvidersAuthorized:
          this.config.defaultQuotaPolicy.liveProvidersAuthorized
      },
      createdAt: nowIso,
      updatedAt: nowIso
    };
  }
}
