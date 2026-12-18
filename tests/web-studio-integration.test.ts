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
});
