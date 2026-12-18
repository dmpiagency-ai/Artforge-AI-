import { z } from "zod";
import {
  CreativeDirectionIdSchema,
  HexColorSchema,
  IsoDateTimeSchema,
  ProviderRuntimeModeSchema
} from "../domain/enums.js";
import { JobStatusSchema } from "../domain/job-state-machine.js";
import { JobRequestInputSchema } from "../schemas/job-quality-usage.js";

export const ApiErrorCodeSchema = z.enum([
  "VALIDATION_ERROR",
  "UNAUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "RATE_LIMITED",
  "QUOTA_EXCEEDED",
  "CONCURRENCY_LIMIT_REACHED",
  "INVALID_SOURCE_ASSET",
  "LIVE_PROVIDER_UNAVAILABLE",
  "MODEL_ACCESS_DENIED",
  "CONTENT_POLICY_BLOCKED",
  "INTERNAL_ERROR"
]);
export type ApiErrorCode = z.infer<typeof ApiErrorCodeSchema>;

export const ApiErrorResponseSchema = z.object({
  error: z.object({
    code: ApiErrorCodeSchema,
    message: z.string().min(1).max(400),
    requestId: z.string().min(1).optional(),
    details: z.record(z.string(), z.unknown()).optional()
  })
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

export const BrandContextSchema = z.object({
  brandName: z.string().min(1).max(80).optional(),
  primaryPaletteHex: z.array(HexColorSchema).max(3),
  logoReferenceId: z.string().min(1).optional()
});
export type BrandContext = z.infer<typeof BrandContextSchema>;

export const CreateProjectRequestSchema = z.object({
  title: z.string().min(1).max(120),
  brandContext: BrandContextSchema.optional(),
  defaultDirectionId: CreativeDirectionIdSchema.optional()
});
export type CreateProjectRequest = z.infer<typeof CreateProjectRequestSchema>;

export const ProjectDTOSchema = z.object({
  projectId: z.string().min(1),
  ownerUserId: z.string().min(1),
  title: z.string().min(1).max(120),
  brandContext: BrandContextSchema,
  defaultDirectionId: CreativeDirectionIdSchema.optional(),
  lastActivityAt: IsoDateTimeSchema,
  archived: z.boolean(),
  createdAt: IsoDateTimeSchema
});
export type ProjectDTO = z.infer<typeof ProjectDTOSchema>;

export const CreateJobRequestSchema = z.object({
  idempotencyKey: z.string().min(1).max(128),
  projectId: z.string().min(1),
  sourceAssetId: z.string().min(1),
  referenceIds: z.array(z.string().min(1)).max(8).default([]),
  directionId: CreativeDirectionIdSchema,
  requestInput: JobRequestInputSchema
});
export type CreateJobRequest = z.infer<typeof CreateJobRequestSchema>;

export const CreateJobResponseSchema = z.object({
  jobId: z.string().min(1),
  status: JobStatusSchema,
  runtimeMode: ProviderRuntimeModeSchema,
  isSyntheticTestFixture: z.boolean(),
  createdAt: IsoDateTimeSchema
});
export type CreateJobResponse = z.infer<typeof CreateJobResponseSchema>;
