import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createInitialBriefDraft,
  createStudioApiClient,
  validateStudioBriefDraft
} from "@artforge/shared";
import {
  createApiServer,
  loadRuntimeConfig
} from "../apps/backend/src/index.js";

describe("Connected Studio Backend Integration (Web & Mobile Shared Client)", () => {
  const config = loadRuntimeConfig({});
  const server = createApiServer({ config });
  let baseUrl = "";

  beforeAll(async () => {
    const address = await server.listen({ host: "127.0.0.1", port: 0 });
    baseUrl = address;
  });

  afterAll(async () => {
    await server.close();
  });

  it("connects to live Fastify backend over HTTP + CORS, fetches 5 directions, and validates studio brief", async () => {
    const client = createStudioApiClient({ baseUrl });

    const health = await client.getHealth();
    expect(health.status).toBe("ok");
    expect(health.runtimeMode).toBe("offline_deterministic");
    expect(health.isSyntheticTestFixture).toBe(true);

    const catalog = await client.listCreativeDirections();
    expect(catalog.directions).toHaveLength(5);
    expect(catalog.directions.map((d) => d.id)).toEqual([
      "CINEMATIC_PRODUCT_FILM",
      "CORPORATE_CREATIVE_ADS",
      "PERFORMANCE_MARKETING",
      "MICRO_DRAMA_PRODUCT_STORY",
      "ARTISTIC_GRAPHIC_DESIGN"
    ]);

    const selected = await client.getCreativeDirectionBySlug(
      "cinematic-product-film"
    );
    expect(selected.id).toBe("CINEMATIC_PRODUCT_FILM");

    const draft = createInitialBriefDraft(selected);
    const brief = validateStudioBriefDraft(
      {
        ...draft,
        productOrBrandName: "Lumen Serum",
        storyPremiseHint: "Macro rim light over wet basalt"
      },
      selected
    );
    expect(brief.valid).toBe(true);

    // Verify CORS header is returned for cross-origin Web/Expo requests
    const corsCheck = await fetch(`${baseUrl}/api/v1/creative-directions`, {
      headers: { Origin: "http://localhost:5173" }
    });
    expect(corsCheck.status).toBe(200);
    expect(corsCheck.headers.get("access-control-allow-origin")).toBeTruthy();
  });

  it("executes real studio production over HTTP, lists jobs, and enforces validation & 404 boundaries", async () => {
    const client = createStudioApiClient({ baseUrl });

    const health = await client.getHealth();
    expect(health.phase).toBe(3);
    expect(health.capabilities?.productionPipeline).toBe(true);
    expect(health.capabilities?.motionStudio).toBe(true);
    expect(health.capabilities?.campaignPackExport).toBe(true);

    const produced = await client.produceStudioAsset({
      objectiveId: "CREATE_CAMPAIGN",
      directionId: "PERFORMANCE_MARKETING",
      materialKind: "PRODUCT_PHOTO",
      targetAudienceId: "ECOMMERCE_SHOPPERS",
      productOrBrandName: "Café Monte Verde",
      offerOrHeadlineHint: "20% desconto hoje",
      userIntentPrompt: "Campanha multi-formato de alta conversão",
      targetAspectRatios: ["1:1", "9:16", "16:9"],
      qualityTier: "STANDARD",
      revisionPreset: "BALANCED",
      hasReferenceAsset: false
    });

    expect(produced.engineSource).toBe("DETERMINISTIC_STUDIO_ENGINE");
    expect(produced.stages).toHaveLength(4);
    expect(produced.copySuggestions).toHaveLength(3);

    const jobs = await client.listStudioJobs();
    expect(jobs.jobs.length).toBeGreaterThanOrEqual(1);
    expect(jobs.jobs.some((j) => j.jobId === produced.jobId)).toBe(true);

    const fetched = await client.getStudioJob(produced.jobId);
    expect(fetched.jobId).toBe(produced.jobId);
    expect(fetched.creativeConceptTitle).toContain("Café Monte Verde");

    // Invalid payload returns 400
    const badReq = await fetch(`${baseUrl}/api/v1/studio/produce`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ objectiveId: "INVALID_OBJECTIVE" })
    });
    expect(badReq.status).toBe(400);

    // Unknown job returns 404
    const missingJob = await fetch(
      `${baseUrl}/api/v1/studio/jobs/job_does_not_exist_123`
    );
    expect(missingJob.status).toBe(404);
  });
});

describe("Unified Web + API Single-Process Server", () => {
  it("serves index.html for root and SPA routes while returning JSON 404 for unknown /api paths", async () => {
    const { mkdtempSync, mkdirSync, rmSync, writeFileSync } = await import(
      "node:fs"
    );
    const { tmpdir } = await import("node:os");
    const path = await import("node:path");

    const tempWebDir = mkdtempSync(path.join(tmpdir(), "artforge-web-dist-"));
    mkdirSync(path.join(tempWebDir, "assets"), { recursive: true });
    writeFileSync(
      path.join(tempWebDir, "index.html"),
      "<!doctype html><html><body><div id=\"root\"></div></body></html>"
    );
    writeFileSync(
      path.join(tempWebDir, "assets", "app.js"),
      "console.log('ok');"
    );

    const app = createApiServer({
      config: loadRuntimeConfig({}),
      webDistDir: tempWebDir
    });

    try {
      const rootRes = await app.inject({ method: "GET", url: "/" });
      expect(rootRes.statusCode).toBe(200);
      expect(rootRes.headers["content-type"]).toContain("text/html");
      expect(rootRes.body).toContain('<div id="root"></div>');

      const assetRes = await app.inject({
        method: "GET",
        url: "/assets/app.js"
      });
      expect(assetRes.statusCode).toBe(200);
      expect(assetRes.headers["content-type"]).toContain("javascript");

      const spaRes = await app.inject({ method: "GET", url: "/studio/draft" });
      expect(spaRes.statusCode).toBe(200);
      expect(spaRes.headers["content-type"]).toContain("text/html");

      const missingAsset = await app.inject({
        method: "GET",
        url: "/images/missing.png"
      });
      expect(missingAsset.statusCode).toBe(404);

      const unknownApi = await app.inject({
        method: "GET",
        url: "/api/v1/does-not-exist"
      });
      expect(unknownApi.statusCode).toBe(404);
      expect(unknownApi.json().error.code).toBe("NOT_FOUND");
    } finally {
      await app.close();
      rmSync(tempWebDir, { recursive: true, force: true });
    }
  });
});
