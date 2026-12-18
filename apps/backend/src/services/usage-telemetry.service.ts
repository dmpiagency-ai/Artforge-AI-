import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import {
  type PlatformOperationStatus,
  type PlatformUsageEvent,
  PlatformUsageEventSchema,
  type QuotaOperation,
  type TelemetryPrimitive,
  type UsageEvent,
  UsageEventSchema
} from "@artforge/shared";
import type { RuntimeConfig } from "../config/runtime-config.js";
import { stripUndefinedDeep } from "../persistence/firestore-serialize.js";

export type UsageEventRecord = UsageEvent | PlatformUsageEvent;

export interface UsageEventStore {
  save(event: UsageEventRecord): Promise<void>;
  getById(eventId: string): Promise<UsageEventRecord | null>;
  listByUser(ownerUserId: string): Promise<UsageEventRecord[]>;
}

const SENSITIVE_KEY_PATTERN =
  /password|passwd|pwd|token|jwt|bearer|authorization|cookie|session|api[-_]?key|secret|private[-_]?key|credential|image[-_]?bytes|raw[-_]?bytes|file[-_]?buffer|buffer|base64|data[-_]?url/i;

const SENSITIVE_VALUE_PATTERNS: readonly RegExp[] = [
  /^data:image\//i,
  /^Bearer\s+/i,
  /^AIza[0-9A-Za-z_-]{10,}/,
  /^sk-[0-9A-Za-z_-]{10,}/,
  /^eyJ[0-9A-Za-z_-]+\.[0-9A-Za-z_-]+/
];

function sanitizePrimitiveValue(
  key: string,
  value: unknown
): TelemetryPrimitive | undefined {
  if (SENSITIVE_KEY_PATTERN.test(key)) {
    return "[REDACTED]";
  }

  if (value === undefined) {
    return undefined;
  }

  if (value === null || typeof value === "boolean") {
    return value;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  if (Buffer.isBuffer(value) || value instanceof Uint8Array) {
    return "[REDACTED_BINARY]";
  }

  if (typeof value === "string") {
    if (
      SENSITIVE_VALUE_PATTERNS.some((pattern) => pattern.test(value.trim()))
    ) {
      return "[REDACTED]";
    }
    return value.length > 256 ? value.slice(0, 256) : value;
  }

  try {
    const serialized = JSON.stringify(value);
    if (!serialized) {
      return undefined;
    }
    return serialized.length > 256 ? serialized.slice(0, 256) : serialized;
  } catch {
    return "[UNSERIALIZABLE]";
  }
}

/**
 * Strips or redacts passwords, tokens, API keys, and raw image buffers before
 * writing metadata into `/usageEvents`.
 */
export function sanitizeTelemetryMetadata(
  rawMetadata: Readonly<Record<string, unknown>> = {}
): Record<string, TelemetryPrimitive> {
  const sanitized: Record<string, TelemetryPrimitive> = {};
  for (const [key, value] of Object.entries(rawMetadata)) {
    const cleaned = sanitizePrimitiveValue(key, value);
    if (cleaned !== undefined) {
      sanitized[key] = cleaned;
    }
  }
  return sanitized;
}

export class FirestoreUsageEventStore implements UsageEventStore {
  private readonly firestore: Firestore;

  constructor(firestore: Firestore) {
    this.firestore = firestore;
  }

  public async save(event: UsageEventRecord): Promise<void> {
    await this.firestore
      .collection("usageEvents")
      .doc(event.eventId)
      .create(stripUndefinedDeep(event));
  }

  public async getById(eventId: string): Promise<UsageEventRecord | null> {
    const snap = await this.firestore.collection("usageEvents").doc(eventId).get();
    if (!snap.exists) {
      return null;
    }
    return parseStoredUsageEvent(snap.data());
  }

  public async listByUser(ownerUserId: string): Promise<UsageEventRecord[]> {
    const snap = await this.firestore
      .collection("usageEvents")
      .where("ownerUserId", "==", ownerUserId)
      .get();

    return snap.docs.map((doc) => parseStoredUsageEvent(doc.data()));
  }
}

export class InMemoryUsageEventStore implements UsageEventStore {
  private readonly events = new Map<string, UsageEventRecord>();

  public async save(event: UsageEventRecord): Promise<void> {
    if (this.events.has(event.eventId)) {
      throw new Error(`UsageEvent ${event.eventId} already exists`);
    }
    this.events.set(event.eventId, event);
  }

  public async getById(eventId: string): Promise<UsageEventRecord | null> {
    return this.events.get(eventId) ?? null;
  }

  public async listByUser(ownerUserId: string): Promise<UsageEventRecord[]> {
    return [...this.events.values()].filter(
      (evt) => evt.ownerUserId === ownerUserId
    );
  }
}

function parseStoredUsageEvent(raw: unknown): UsageEventRecord {
  if (
    raw &&
    typeof raw === "object" &&
    (raw as { eventKind?: unknown }).eventKind === "PLATFORM_OPERATION"
  ) {
    return PlatformUsageEventSchema.parse(raw);
  }
  return UsageEventSchema.parse(raw);
}

export interface RecordPlatformOperationInput {
  readonly eventId?: string;
  readonly ownerUserId: string;
  readonly operation: QuotaOperation;
  readonly status: PlatformOperationStatus;
  readonly resourceId?: string;
  readonly errorCode?: string;
  readonly latencyMs: number;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly createdAt?: Date;
}

/**
 * Trusted backend service for persisting immutable, secret-free telemetry in `/usageEvents`.
 */
export class UsageTelemetryService {
  private readonly store: UsageEventStore;
  private readonly runtimeConfig: Pick<
    RuntimeConfig,
    "runtimeMode" | "isSyntheticTestFixture"
  >;

  constructor(
    store: UsageEventStore,
    runtimeConfig: Pick<RuntimeConfig, "runtimeMode" | "isSyntheticTestFixture">
  ) {
    this.store = store;
    this.runtimeConfig = runtimeConfig;
  }

  public async recordProviderUsageEvent(
    event: UsageEvent
  ): Promise<UsageEvent> {
    const validated = UsageEventSchema.parse(event);
    await this.store.save(validated);
    return validated;
  }

  public async recordPlatformOperationEvent(
    input: RecordPlatformOperationInput
  ): Promise<PlatformUsageEvent> {
    const createdAt = (input.createdAt ?? new Date()).toISOString();
    const candidate: PlatformUsageEvent = {
      eventId: input.eventId ?? `evt_${randomUUID()}`,
      eventKind: "PLATFORM_OPERATION",
      ownerUserId: input.ownerUserId,
      operation: input.operation,
      status: input.status,
      runtimeMode: this.runtimeConfig.runtimeMode,
      isSyntheticTestFixture: this.runtimeConfig.isSyntheticTestFixture,
      resourceId: input.resourceId,
      errorCode: input.errorCode,
      latencyMs: Math.max(0, Math.round(input.latencyMs)),
      metadata: sanitizeTelemetryMetadata(input.metadata),
      createdAt
    };

    const validated = PlatformUsageEventSchema.parse(candidate);
    await this.store.save(validated);
    return validated;
  }

  public async getEventById(eventId: string): Promise<UsageEventRecord | null> {
    return this.store.getById(eventId);
  }

  public async listEventsByUser(
    ownerUserId: string
  ): Promise<UsageEventRecord[]> {
    return this.store.listByUser(ownerUserId);
  }
}
