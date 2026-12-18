import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import cors from "@fastify/cors";
import Fastify, { type FastifyInstance } from "fastify";
import { ZodError } from "zod";
import {
  type ApiErrorResponse,
  ApiErrorResponseSchema,
  CreativeDirectionCardDTOSchema,
  CreativeDirectionCatalogResponseSchema,
  StudioJobListResponseSchema,
  StudioProductionResultSchema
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
import {
  StudioProductionService,
  StudioProductionUpstreamError
} from "../services/studio-production.service.js";

export interface ApiServerDependencies {
  readonly config: RuntimeConfig;
  readonly catalogService?: CreativeDirectionCatalogService;
  readonly quotaService?: InternalQuotaAndRateLimitService;
  readonly productionService?: StudioProductionService;
  readonly webDistDir?: string;
}

const STATIC_MIME_TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".map": "application/json; charset=utf-8"
};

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
  const app = Fastify({ logger: false, bodyLimit: 1_048_576 });
  const catalogService =
    deps.catalogService ??
    new CreativeDirectionCatalogService(
      new StaticCreativeDirectionCatalogStore()
    );
  const quotaService =
    deps.quotaService ??
    new InternalQuotaAndRateLimitService(new InMemoryQuotaStore());
  const productionService =
    deps.productionService ??
    new StudioProductionService({
      config: deps.config,
      catalogService,
      geminiApiKey:
        deps.config.runtimeMode === "live"
          ? process.env.GEMINI_API_KEY
          : undefined
    });

  void app.register(cors, {
    origin: deps.config.nodeEnv === "production" ? false : true,
    methods: ["GET", "POST", "DELETE", "OPTIONS"]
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

    if (err instanceof StudioProductionUpstreamError) {
      return reply
        .status(err.httpStatus)
        .send(buildErrorBody("INTERNAL_ERROR", err.message, request.id));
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
      phase: 3,
      runtimeMode: deps.config.runtimeMode,
      isSyntheticTestFixture: deps.config.isSyntheticTestFixture,
      capabilities: {
        productionPipeline: true,
        motionStudio: true,
        campaignPackExport: true,
        geminiLiveEnabled: productionService.isGeminiLiveEnabled()
      }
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

  app.post("/api/v1/studio/produce", async (request, reply) => {
    const subjectKey = request.ip || "unknown";
    const rate = await quotaService.checkAndConsumeRateLimit({
      subjectKey,
      operation: "JOB_CREATE"
    });

    const result = StudioProductionResultSchema.parse(
      await productionService.produce(request.body)
    );

    void reply
      .header("Cache-Control", "no-store")
      .header("X-RateLimit-Limit", String(rate.limit))
      .header("X-RateLimit-Remaining", String(rate.remaining));

    return result;
  });

  app.get("/api/v1/studio/jobs", async (_request, reply) => {
    const payload = StudioJobListResponseSchema.parse({
      jobs: productionService.listJobs()
    });
    void reply.header("Cache-Control", "no-store");
    return payload;
  });

  app.get<{ Params: { jobId: string } }>(
    "/api/v1/studio/jobs/:jobId",
    async (request, reply) => {
      const rawJobId = request.params.jobId;
      if (!/^[a-zA-Z0-9_-]{3,80}$/.test(rawJobId)) {
        return reply
          .status(400)
          .send(
            buildErrorBody(
              "VALIDATION_ERROR",
              "Invalid job identifier format.",
              request.id
            )
          );
      }

      const found = productionService.getJob(rawJobId);
      if (!found) {
        return reply
          .status(404)
          .send(
            buildErrorBody(
              "NOT_FOUND",
              `Studio production job "${rawJobId}" was not found.`,
              request.id
            )
          );
      }

      void reply.header("Cache-Control", "no-store");
      return StudioProductionResultSchema.parse(found);
    }
  );

  if (deps.webDistDir) {
    const resolvedRoot = path.resolve(deps.webDistDir);
    const indexPath = path.join(resolvedRoot, "index.html");

    if (existsSync(indexPath)) {
      app.get("/*", async (request, reply) => {
        const rawPath = (request.url.split("?")[0] ?? "/").trim() || "/";
        let decodedPath: string;
        try {
          decodedPath = decodeURIComponent(rawPath);
        } catch {
          return reply
            .status(400)
            .send(
              buildErrorBody("VALIDATION_ERROR", "Invalid request path.", request.id)
            );
        }

        if (decodedPath === "/api" || decodedPath.startsWith("/api/")) {
          return reply
            .status(404)
            .send(
              buildErrorBody(
                "NOT_FOUND",
                `Route "${decodedPath}" was not found.`,
                request.id
              )
            );
        }

        const relativePath =
          decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
        const candidatePath = path.resolve(resolvedRoot, relativePath);

        if (
          candidatePath !== resolvedRoot &&
          !candidatePath.startsWith(resolvedRoot + path.sep)
        ) {
          return reply
            .status(403)
            .send(buildErrorBody("FORBIDDEN", "Access denied.", request.id));
        }

        try {
          const fileStats = await stat(candidatePath);
          if (fileStats.isFile()) {
            const ext = path.extname(candidatePath).toLowerCase();
            const contentType =
              STATIC_MIME_TYPES[ext] ?? "application/octet-stream";
            const cacheControl = relativePath.startsWith("assets/")
              ? "public, max-age=31536000, immutable"
              : ext === ".html"
                ? "no-cache"
                : "public, max-age=3600";
            const fileBuffer = await readFile(candidatePath);
            return reply
              .header("Content-Type", contentType)
              .header("Cache-Control", cacheControl)
              .send(fileBuffer);
          }
        } catch {
          // Fall through to missing-asset 404 or SPA index fallback below.
        }

        if (path.extname(relativePath) !== "") {
          return reply
            .status(404)
            .send(
              buildErrorBody(
                "NOT_FOUND",
                `Asset "${decodedPath}" was not found.`,
                request.id
              )
            );
        }

        const html = await readFile(indexPath);
        return reply
          .header("Content-Type", "text/html; charset=utf-8")
          .header("Cache-Control", "no-cache")
          .send(html);
      });
    }
  }

  return app;
}
