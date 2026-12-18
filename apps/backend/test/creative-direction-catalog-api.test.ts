import { describe, expect, it } from "vitest";
import {
  CreativeDirectionCardDTOSchema,
  CreativeDirectionCatalogResponseSchema
} from "@artforge/shared";
import {
  CreativeDirectionCatalogService,
  InMemoryQuotaStore,
  InternalQuotaAndRateLimitService,
  StaticCreativeDirectionCatalogStore,
  createApiServer,
  loadRuntimeConfig
} from "../src/index.js";

const EXPECTED_DIRECTION_IDS = [
  "CINEMATIC_PRODUCT_FILM",
  "CORPORATE_CREATIVE_ADS",
  "PERFORMANCE_MARKETING",
  "MICRO_DRAMA_PRODUCT_STORY",
  "ARTISTIC_GRAPHIC_DESIGN"
] as const;

describe("GET /api/v1/creative-directions — Catalog API (Phase 1)", () => {
  it("returns exactly the five public CreativeDirectionCardDTOs with zero private prompt/rule/provider leakage", async () => {
    const config = loadRuntimeConfig({});
    const app = createApiServer({ config });

    try {
      const response = await app.inject({
        method: "GET",
        url: "/api/v1/creative-directions"
      });

      expect(response.statusCode).toBe(200);
      expect(response.headers["cache-control"]).toContain("public");
      expect(response.headers.etag).toBeTruthy();

      const parsed = CreativeDirectionCatalogResponseSchema.parse(
        response.json()
      );
      expect(parsed.directions).toHaveLength(5);
      expect(parsed.directions.map((d) => d.id)).toEqual(EXPECTED_DIRECTION_IDS);

      for (const card of parsed.directions) {
        expect(card.category).toBeTruthy();
        expect(card.title.length).toBeGreaterThan(0);
        expect(card.shortDescription.length).toBeGreaterThan(0);
        expect(card.visualExamples.length).toBeGreaterThanOrEqual(1);
      }

      // Ensure zero private properties leak into serialized payload
      const rawText = response.body;
      expect(rawText).not.toContain("knowledgeCanonMarkdown");
      expect(rawText).not.toContain("systemInstruction");
      expect(rawText).not.toContain("qualityRubric");
      expect(rawText).not.toContain("pipelineTopologyId");
      expect(rawText).not.toContain("gemini-");
    } finally {
      await app.close();
    }
  });

  it("serves individual card by slug and returns structured 404/400/429 responses", async () => {
    const config = loadRuntimeConfig({});
    const quotaService = new InternalQuotaAndRateLimitService(
      new InMemoryQuotaStore(),
      {
        rateLimits: {
          JOB_CREATE: { maxRequests: 6, windowMs: 60_000 },
          ASSET_UPLOAD_SESSION: { maxRequests: 20, windowMs: 60_000 },
          ASSET_FINALIZE: { maxRequests: 20, windowMs: 60_000 },
          ASSET_INTAKE: { maxRequests: 20, windowMs: 60_000 },
          CATALOG_READ: { maxRequests: 3, windowMs: 60_000 }
        }
      }
    );
    const app = createApiServer({
      config,
      quotaService,
      catalogService: new CreativeDirectionCatalogService(
        new StaticCreativeDirectionCatalogStore()
      )
    });

    try {
      const okCard = await app.inject({
        method: "GET",
        url: "/api/v1/creative-directions/performance-marketing"
      });
      expect(okCard.statusCode).toBe(200);
      expect(
        CreativeDirectionCardDTOSchema.parse(okCard.json()).id
      ).toBe("PERFORMANCE_MARKETING");

      const notFound = await app.inject({
        method: "GET",
        url: "/api/v1/creative-directions/non-existent-direction"
      });
      expect(notFound.statusCode).toBe(404);
      expect(notFound.json().error.code).toBe("NOT_FOUND");

      const invalidSlug = await app.inject({
        method: "GET",
        url: "/api/v1/creative-directions/BAD_SLUG"
      });
      expect(invalidSlug.statusCode).toBe(400);
      expect(invalidSlug.json().error.code).toBe("VALIDATION_ERROR");

      // 4th request exceeds CATALOG_READ limit (3)
      const rateLimited = await app.inject({
        method: "GET",
        url: "/api/v1/creative-directions"
      });
      expect(rateLimited.statusCode).toBe(429);
      expect(rateLimited.json().error.code).toBe("RATE_LIMITED");
      expect(rateLimited.headers["retry-after"]).toBeTruthy();
    } finally {
      await app.close();
    }
  });
});
