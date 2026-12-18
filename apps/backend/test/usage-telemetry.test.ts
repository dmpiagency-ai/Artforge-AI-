import { describe, expect, it } from "vitest";
import {
  InMemoryUsageEventStore,
  UsageTelemetryService,
  loadRuntimeConfig,
  sanitizeTelemetryMetadata
} from "../src/index.js";

describe("UsageTelemetryService (Phase 1)", () => {
  it("persists structured offline platform usage events and strips secrets and binary image buffers", async () => {
    const config = loadRuntimeConfig({});
    const store = new InMemoryUsageEventStore();
    const service = new UsageTelemetryService(store, config);

    const saved = await service.recordPlatformOperationEvent({
      ownerUserId: "user_01",
      operation: "ASSET_INTAKE",
      status: "SUCCEEDED",
      resourceId: "ast_123",
      latencyMs: 18,
      metadata: {
        password: "super-secret-password",
        apiKey: "AIzaSyFakeKey1234567890",
        authorization: "Bearer eyJhbGciOiJIUzI1NiJ9.payload.sig",
        imageBytes: Buffer.from("raw-image-binary-bytes"),
        nestedToken: "Bearer should-be-redacted",
        dataPreview: "data:image/png;base64,iVBORw0KGgo=",
        width: 1024,
        height: 1024,
        assetKind: "SOURCE_IMAGE"
      }
    });

    expect(saved.runtimeMode).toBe("offline_deterministic");
    expect(saved.isSyntheticTestFixture).toBe(true);
    expect(saved.eventKind).toBe("PLATFORM_OPERATION");

    const retrieved = await service.getEventById(saved.eventId);
    expect(retrieved).toEqual(saved);

    const serialized = JSON.stringify(retrieved);
    expect(serialized).not.toContain("super-secret-password");
    expect(serialized).not.toContain("AIzaSyFakeKey1234567890");
    expect(serialized).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(serialized).not.toContain("raw-image-binary-bytes");
    expect(serialized).not.toContain("iVBORw0KGgo=");

    expect(saved.metadata.password).toBe("[REDACTED]");
    expect(saved.metadata.apiKey).toBe("[REDACTED]");
    expect(saved.metadata.imageBytes).toBe("[REDACTED]");
    expect(saved.metadata.width).toBe(1024);
    expect(saved.metadata.assetKind).toBe("SOURCE_IMAGE");
  });

  it("sanitizes raw binary Uint8Array and long strings cleanly", () => {
    const cleaned = sanitizeTelemetryMetadata({
      payloadChunk: new Uint8Array([1, 2, 3, 4]),
      safeNote: "x".repeat(300)
    });

    expect(cleaned.payloadChunk).toBe("[REDACTED_BINARY]");
    expect(typeof cleaned.safeNote).toBe("string");
    expect((cleaned.safeNote as string).length).toBe(256);
  });

  it("validates and persists provider UsageEvent records", async () => {
    const config = loadRuntimeConfig({});
    const store = new InMemoryUsageEventStore();
    const service = new UsageTelemetryService(store, config);

    const evt = await service.recordProviderUsageEvent({
      eventId: "evt_provider_01",
      jobId: "job_01",
      ownerUserId: "user_01",
      directionId: "CORPORATE_CREATIVE_ADS",
      stageName: "VisualIntelligence",
      runtimeMode: "offline_deterministic",
      providerName: "offline-deterministic-fixture",
      modelId: "deterministic-vision-v1",
      apiSurface: "OFFLINE_FIXTURE",
      authMode: "OFFLINE_NONE",
      isSyntheticTestFixture: true,
      latencyMs: 5,
      measuredOrEstimatedCostUsd: 0,
      createdAt: "2026-12-17T19:00:00.000Z"
    });

    expect(evt.eventId).toBe("evt_provider_01");
    const userEvents = await service.listEventsByUser("user_01");
    expect(userEvents).toHaveLength(1);
  });
});
