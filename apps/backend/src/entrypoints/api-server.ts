import { createHash } from "node:crypto";
import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import { ZodError } from "zod";
import {
  type ApiErrorResponse,
  ApiErrorResponseSchema,
  CreativeDirectionCardDTOSchema,
  CreativeDirectionCatalogResponseSchema
} from "@artforge/shared";
import type { RuntimeConfig } from "../config/runtime-config.js";
import { AssetIntakeError } from "../services/asset-intake.service.js";
import {
  CreativeDirectionCatalogService,
  StaticCreativeDirectionCatalogStore
} from "../services/creative-direction-catalog.service.js";
import {
  InMemoryQuotaStore,
  InternalQuotaAndRateLimitService,
  QuotaOrRateLimitError
} from "../services/internal-quota-rate-limit.service.js";

export interface ApiServerDependencies {
  readonly config: RuntimeConfig;
  readonly catalogService?: CreativeDirectionCatalogService;
  readonly quotaService?: InternalQuotaAndRateLimitService;
}

const PUBLIC_CATALOG_CACHE_CONTROL =
  "public, max-age=300, stale-while-revalidate=3600";

function buildErrorBody(
  code: ApiErrorResponse["error"]["code"],
  message: string,
  requestId?: string,
  details?: Record<string, unknown>
): ApiErrorResponse {
  return ApiErrorResponseSchema.parse({
    error: {
      code,
      message,
      requestId,
      details
    }
  });
}

function computeWeakEtag(payload: unknown): string {
  const hash = createHash("sha256")
    .update(JSON.stringify(payload))
    .digest("hex")
    .slice(0, 16);
  return `W/"${hash}"`;
}

/**
 * Builds the Phase 1 Control Plane Fastify HTTP server (`artforge-api` foundation).
 * Phase 1 exposes `/health` and the public Creative Directions Catalog endpoints.
 */
export function createApiServer(deps: ApiServerDependencies): FastifyInstance {
  const app = Fastify({ logger: false });
  const catalogService =
    deps.catalogService ??
    new CreativeDirectionCatalogService(
      new StaticCreativeDirectionCatalogStore()
    );
  const quotaService =
    deps.quotaService ??
    new InternalQuotaAndRateLimitService(new InMemoryQuotaStore());

  void app.register(cors, {
    origin: deps.config.nodeEnv === "production" ? false : true,
    methods: ["GET", "OPTIONS"]
  });

  if (deps.config.nodeEnv !== "production") {
    app.addHook("onSend", async (request, reply, payload) => {
      if (request.headers["access-control-request-private-network"] === "true") {
        void reply.header("Access-Control-Allow-Private-Network", "true");
      }
      return payload;
    });
  }

  app.setErrorHandler((err, request, reply) => {
    if (err instanceof QuotaOrRateLimitError) {
      if (
        typeof err.details.retryAfterSeconds === "number" &&
        err.httpStatus === 429
      ) {
        void reply.header(
          "Retry-After",
          String(err.details.retryAfterSeconds)
        );
      }
      return reply
        .status(err.httpStatus)
        .send(
          buildErrorBody(err.code, err.message, request.id, {
            ...err.details
          })
        );
    }

    if (err instanceof AssetIntakeError) {
      return reply
        .status(err.httpStatus)
        .send(
          buildErrorBody(err.code, err.message, request.id, {
            gate: err.gate,
            reasonCode: err.reasonCode
          })
        );
    }

    if (err instanceof ZodError) {
      return reply
        .status(400)
        .send(
          buildErrorBody(
            "VALIDATION_ERROR",
            "Request validation failed.",
            request.id
          )
        );
    }

    return reply
      .status(500)
      .send(
        buildErrorBody(
          "INTERNAL_ERROR",
          "An unexpected internal error occurred.",
          request.id
        )
      );
  });

  app.get("/health", async () => {
    return {
      status: "ok",
      phase: 1,
      runtimeMode: deps.config.runtimeMode,
      isSyntheticTestFixture: deps.config.isSyntheticTestFixture
    };
  });

  app.get("/api/v1/creative-directions", async (request, reply) => {
    const subjectKey = request.ip || "unknown";
    const rate = await quotaService.checkAndConsumeRateLimit({
      subjectKey,
      operation: "CATALOG_READ"
    });

    const catalog = CreativeDirectionCatalogResponseSchema.parse(
      await catalogService.listCatalog()
    );

    const etag = computeWeakEtag(catalog.directions);
    void reply
      .header("Cache-Control", PUBLIC_CATALOG_CACHE_CONTROL)
      .header("ETag", etag)
      .header("X-RateLimit-Limit", String(rate.limit))
      .header("X-RateLimit-Remaining", String(rate.remaining));

    return catalog;
  });

  app.get<{ Params: { slug: string } }>(
    "/api/v1/creative-directions/:slug",
    async (request, reply) => {
      const subjectKey = request.ip || "unknown";
      const rate = await quotaService.checkAndConsumeRateLimit({
        subjectKey,
        operation: "CATALOG_READ"
      });

      const rawSlug = request.params.slug;
      if (!/^[a-z0-9-]+$/.test(rawSlug)) {
        return reply
          .status(400)
          .send(
            buildErrorBody(
              "VALIDATION_ERROR",
              "Creative direction slug must be lowercase kebab-case.",
              request.id
            )
          );
      }

      const direction = await catalogService.getDirectionBySlug(rawSlug);
      if (!direction) {
        return reply
          .status(404)
          .send(
            buildErrorBody(
              "NOT_FOUND",
              `Creative direction "${rawSlug}" was not found.`,
              request.id
            )
          );
      }

      const validated = CreativeDirectionCardDTOSchema.parse(direction);
      const etag = computeWeakEtag(validated);

      void reply
        .header("Cache-Control", PUBLIC_CATALOG_CACHE_CONTROL)
        .header("ETag", etag)
        .header("X-RateLimit-Limit", String(rate.limit))
        .header("X-RateLimit-Remaining", String(rate.remaining));

      return validated;
    }
  );

  return app;
}
