import { describe, expect, it } from "vitest";
import {
  InMemoryQuotaStore,
  InternalQuotaAndRateLimitService,
  QuotaOrRateLimitError
} from "../src/index.js";

describe("InternalQuotaAndRateLimitService (Phase 1)", () => {
  it("enforces configurable per-operation and per-user rate limits", async () => {
    const store = new InMemoryQuotaStore();
    const service = new InternalQuotaAndRateLimitService(store, {
      rateLimits: {
        JOB_CREATE: { maxRequests: 2, windowMs: 60_000 },
        ASSET_UPLOAD_SESSION: { maxRequests: 20, windowMs: 60_000 },
        ASSET_FINALIZE: { maxRequests: 20, windowMs: 60_000 },
        ASSET_INTAKE: { maxRequests: 20, windowMs: 60_000 },
        CATALOG_READ: { maxRequests: 60, windowMs: 60_000 }
      }
    });

    const t0 = Date.parse("2026-12-17T19:00:00.000Z");

    const r1 = await service.checkAndConsumeRateLimit({
      subjectKey: "user_a",
      operation: "JOB_CREATE",
      nowMs: t0
    });
    const r2 = await service.checkAndConsumeRateLimit({
      subjectKey: "user_a",
      operation: "JOB_CREATE",
      nowMs: t0 + 1000
    });

    expect(r1.remaining).toBe(1);
    expect(r2.remaining).toBe(0);

    // Third call in same window for user_a fails cleanly with RATE_LIMITED
    await expect(
      service.checkAndConsumeRateLimit({
        subjectKey: "user_a",
        operation: "JOB_CREATE",
        nowMs: t0 + 2000
      })
    ).rejects.toThrowError(QuotaOrRateLimitError);

    // Different user has isolated bucket
    const otherUser = await service.checkAndConsumeRateLimit({
      subjectKey: "user_b",
      operation: "JOB_CREATE",
      nowMs: t0 + 2000
    });
    expect(otherUser.allowed).toBe(true);

    // Different operation has isolated bucket for user_a
    const intakeOk = await service.checkAndConsumeRateLimit({
      subjectKey: "user_a",
      operation: "ASSET_INTAKE",
      nowMs: t0 + 2000
    });
    expect(intakeOk.allowed).toBe(true);

    // Window expiry resets counter cleanly
    const afterWindow = await service.checkAndConsumeRateLimit({
      subjectKey: "user_a",
      operation: "JOB_CREATE",
      nowMs: t0 + 61_000
    });
    expect(afterWindow.remaining).toBe(1);
  });

  it("atomically enforces concurrencyLimit across concurrent Promise.all requests", async () => {
    const store = new InMemoryQuotaStore();
    const service = new InternalQuotaAndRateLimitService(store, {
      defaultQuotaPolicy: {
        dailyJobLimit: 10,
        totalTestJobCap: 50,
        concurrencyLimit: 2,
        liveProvidersAuthorized: false
      }
    });

    const outcomes = await Promise.allSettled(
      Array.from({ length: 6 }, () =>
        service.acquireJobSlot({ userId: "user_concurrent" })
      )
    );

    const fulfilled = outcomes.filter((o) => o.status === "fulfilled");
    const rejected = outcomes.filter((o) => o.status === "rejected");

    expect(fulfilled).toHaveLength(2);
    expect(rejected).toHaveLength(4);
    for (const fail of rejected) {
      expect(fail.reason).toBeInstanceOf(QuotaOrRateLimitError);
      expect((fail.reason as QuotaOrRateLimitError).code).toBe(
        "CONCURRENCY_LIMIT_REACHED"
      );
      expect((fail.reason as QuotaOrRateLimitError).httpStatus).toBe(429);
    }

    const statusAfterAcquire =
      await service.getUserQuotaStatus("user_concurrent");
    expect(statusAfterAcquire?.quotaPolicy.activeJobCount).toBe(2);
    expect(statusAfterAcquire?.quotaPolicy.dailyJobsUsed).toBe(2);

    // Release one slot and acquire again
    await service.releaseJobSlot({ userId: "user_concurrent" });
    const reacquired = await service.acquireJobSlot({
      userId: "user_concurrent"
    });
    expect(reacquired.activeJobCount).toBe(2);
    expect(reacquired.dailyJobsUsed).toBe(3);
  });

  it("enforces daily quotas, lifetime caps, suspended accounts, and liveProvidersAuthorized flag without credit/billing fields", async () => {
    const store = new InMemoryQuotaStore();
    const service = new InternalQuotaAndRateLimitService(store);
    const t0 = new Date("2026-12-17T10:00:00.000Z");

    await service.upsertUserQuotaPolicy({
      userId: "user_caps",
      now: t0,
      quotaPolicy: {
        dailyJobLimit: 2,
        totalTestJobCap: 3,
        concurrencyLimit: 5,
        liveProvidersAuthorized: false
      }
    });

    // Live provider authorization denied when liveProvidersAuthorized=false
    await expect(
      service.acquireJobSlot({
        userId: "user_caps",
        requireLiveAuthorization: true,
        now: t0
      })
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403
    });

    // Consume 2 daily jobs
    await service.acquireJobSlot({ userId: "user_caps", now: t0 });
    await service.acquireJobSlot({ userId: "user_caps", now: t0 });

    // 3rd job same day hits daily quota
    await expect(
      service.acquireJobSlot({ userId: "user_caps", now: t0 })
    ).rejects.toMatchObject({
      code: "QUOTA_EXCEEDED",
      httpStatus: 429
    });

    // Next day resets dailyJobsUsed, allows 3rd lifetime job
    const nextDay = new Date("2026-12-18T11:00:00.000Z");
    const thirdJob = await service.acquireJobSlot({
      userId: "user_caps",
      now: nextDay
    });
    expect(thirdJob.dailyJobsUsed).toBe(1);
    expect(thirdJob.lifetimeJobsRun).toBe(3);

    // 4th job hits totalTestJobCap
    await expect(
      service.acquireJobSlot({ userId: "user_caps", now: nextDay })
    ).rejects.toMatchObject({
      code: "QUOTA_EXCEEDED",
      httpStatus: 429
    });

    // Suspended user is blocked
    await service.upsertUserQuotaPolicy({
      userId: "user_caps",
      accountStatus: "SUSPENDED",
      now: nextDay
    });
    await expect(
      service.acquireJobSlot({ userId: "user_caps", now: nextDay })
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      httpStatus: 403
    });
  });
});
