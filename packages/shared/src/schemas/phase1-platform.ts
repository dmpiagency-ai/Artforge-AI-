import { z } from "zod";
import {
  IsoDateTimeSchema,
  ProviderRuntimeModeSchema,
  Sha256HashSchema
} from "../domain/enums.js";

export const UserAccessRoleSchema = z.enum([
  "INTERNAL_TESTER",
  "BETA_USER",
  "ADMIN"
]);
export type UserAccessRole = z.infer<typeof UserAccessRoleSchema>;

export const AccountStatusSchema = z.enum(["ACTIVE", "SUSPENDED"]);
export type AccountStatus = z.infer<typeof AccountStatusSchema>;

export const InternalQuotaPolicySchema = z.object({
  dailyJobLimit: z.number().int().nonnegative(),
  dailyJobsUsed: z.number().int().nonnegative(),
  dailyWindowResetAt: IsoDateTimeSchema,
  totalTestJobCap: z.number().int().nonnegative().nullable(),
  lifetimeJobsRun: z.number().int().nonnegative(),
  concurrencyLimit: z.number().int().positive(),
  activeJobCount: z.number().int().nonnegative(),
  liveProvidersAuthorized: z.boolean()
});
export type InternalQuotaPolicy = z.infer<typeof InternalQuotaPolicySchema>;

export const UserQuotaDocumentSchema = z.object({
  userId: z.string().min(1),
  email: z.string().min(1).max(320),
  displayName: z.string().min(1).max(120),
  accessRole: UserAccessRoleSchema,
  accountStatus: AccountStatusSchema,
  quotaPolicy: InternalQuotaPolicySchema,
  createdAt: IsoDateTimeSchema,
  updatedAt: IsoDateTimeSchema
});
export type UserQuotaDocument = z.infer<typeof UserQuotaDocumentSchema>;

export const QuotaOperationSchema = z.enum([
  "JOB_CREATE",
  "ASSET_UPLOAD_SESSION",
  "ASSET_FINALIZE",
  "ASSET_INTAKE",
  "CATALOG_READ"
]);
export type QuotaOperation = z.infer<typeof QuotaOperationSchema>;

export const PlatformOperationStatusSchema = z.enum([
  "SUCCEEDED",
  "REJECTED",
  "FAILED"
]);
export type PlatformOperationStatus = z.infer<
  typeof PlatformOperationStatusSchema
>;

export const TelemetryPrimitiveSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null()
]);
export type TelemetryPrimitive = z.infer<typeof TelemetryPrimitiveSchema>;

export const PlatformUsageEventSchema = z
  .object({
    eventId: z.string().min(1),
    eventKind: z.literal("PLATFORM_OPERATION"),
    ownerUserId: z.string().min(1),
    operation: QuotaOperationSchema,
    status: PlatformOperationStatusSchema,
    runtimeMode: ProviderRuntimeModeSchema,
    isSyntheticTestFixture: z.boolean(),
    resourceId: z.string().min(1).optional(),
    errorCode: z.string().min(1).max(80).optional(),
    latencyMs: z.number().int().nonnegative(),
    metadata: z.record(z.string(), TelemetryPrimitiveSchema),
    createdAt: IsoDateTimeSchema
  })
  .superRefine((evt, ctx) => {
    if (evt.runtimeMode === "live" && evt.isSyntheticTestFixture) {
      ctx.addIssue({
        code: "custom",
        path: ["isSyntheticTestFixture"],
        message:
          "Live PlatformUsageEvent forbids isSyntheticTestFixture: true"
      });
    }
    if (
      evt.runtimeMode === "offline_deterministic" &&
      !evt.isSyntheticTestFixture
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["isSyntheticTestFixture"],
        message:
          "Offline deterministic PlatformUsageEvent requires isSyntheticTestFixture: true"
      });
    }
  });
export type PlatformUsageEvent = z.infer<typeof PlatformUsageEventSchema>;

export const AssetIntakeKindSchema = z.enum(["SOURCE_IMAGE", "BRAND_LOGO_SVG"]);
export type AssetIntakeKind = z.infer<typeof AssetIntakeKindSchema>;

export const VerifiedIntakeMimeTypeSchema = z.enum([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml"
]);
export type VerifiedIntakeMimeType = z.infer<
  typeof VerifiedIntakeMimeTypeSchema
>;

export const MalwareScanStatusSchema = z.literal("NOT_CONFIGURED");
export type MalwareScanStatus = z.infer<typeof MalwareScanStatusSchema>;

export const QuarantinedAssetStatusSchema = z.enum([
  "QUARANTINED",
  "VERIFIED",
  "REJECTED"
]);
export type QuarantinedAssetStatus = z.infer<
  typeof QuarantinedAssetStatusSchema
>;

export const QuarantinedAssetMetadataSchema = z.object({
  assetId: z.string().min(1),
  projectId: z.string().min(1),
  ownerUserId: z.string().min(1),
  assetKind: AssetIntakeKindSchema,
  originalExtension: z.string().min(1).max(16),
  detectedMimeType: VerifiedIntakeMimeTypeSchema,
  byteSize: z.number().int().positive(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  hasAlphaChannel: z.boolean().optional(),
  sha256Hash: Sha256HashSchema,
  quarantineStoragePath: z.string().min(1),
  verifiedStoragePath: z.string().min(1),
  status: QuarantinedAssetStatusSchema,
  malwareScanStatus: MalwareScanStatusSchema,
  rejectionReason: z.string().min(1).max(300).optional(),
  createdAt: IsoDateTimeSchema,
  verifiedAt: IsoDateTimeSchema.optional()
});
export type QuarantinedAssetMetadata = z.infer<
  typeof QuarantinedAssetMetadataSchema
>;
