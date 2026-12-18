import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import type { Firestore } from "firebase-admin/firestore";
import { fileTypeFromBuffer } from "file-type";
import sharp, { type Metadata as SharpMetadata } from "sharp";
import { optimize as optimizeSvg } from "svgo";
import {
  type ApiErrorCode,
  type AssetIntakeKind,
  type QuarantinedAssetMetadata,
  QuarantinedAssetMetadataSchema,
  type SourceAsset,
  SourceAssetSchema
} from "@artforge/shared";
import type { RuntimeConfig } from "../config/runtime-config.js";
import type { AdminStorageBucket } from "../persistence/firebase-admin.js";
import { stripUndefinedDeep } from "../persistence/firestore-serialize.js";
import type { UsageTelemetryService } from "./usage-telemetry.service.js";

export interface AuthenticatedActor {
  readonly userId: string;
  readonly emailVerified: boolean;
}

export interface ProjectOwnershipRecord {
  readonly projectId: string;
  readonly ownerUserId: string;
}

export interface AssetIntakeInput {
  readonly actor: AuthenticatedActor | null | undefined;
  readonly projectId: string;
  readonly originalFilename: string;
  readonly claimedMimeType?: string;
  readonly assetKind: AssetIntakeKind;
  readonly buffer: Buffer;
}

export interface AssetIntakeLimits {
  readonly maxRasterBytes: number;
  readonly maxSvgBytes: number;
  readonly minRasterDimensionPx: number;
  readonly maxRasterDimensionPx: number;
  readonly maxInputPixels: number;
}

export const DEFAULT_ASSET_INTAKE_LIMITS: AssetIntakeLimits = {
  maxRasterBytes: 25 * 1024 * 1024,
  maxSvgBytes: 2 * 1024 * 1024,
  minRasterDimensionPx: 512,
  maxRasterDimensionPx: 8192,
  maxInputPixels: 67_108_864
};

export type AssetIntakeGate = 1 | 2 | 3 | 4;

export class AssetIntakeError extends Error {
  public readonly code: ApiErrorCode;
  public readonly gate: AssetIntakeGate;
  public readonly httpStatus: number;
  public readonly reasonCode: string;

  constructor(params: {
    code: ApiErrorCode;
    gate: AssetIntakeGate;
    httpStatus: number;
    reasonCode: string;
    message: string;
  }) {
    super(params.message);
    this.name = "AssetIntakeError";
    this.code = params.code;
    this.gate = params.gate;
    this.httpStatus = params.httpStatus;
    this.reasonCode = params.reasonCode;
  }
}

export interface AssetIntakeRepository {
  getProject(projectId: string): Promise<ProjectOwnershipRecord | null>;
  saveQuarantineRecord(record: QuarantinedAssetMetadata): Promise<void>;
  saveVerifiedSourceAsset(asset: SourceAsset): Promise<void>;
  saveVerifiedLogoReference(record: {
    referenceId: string;
    projectId: string;
    ownerUserId: string;
    role: "BRAND_LOGO";
    storagePath: string;
    sha256Hash: string;
    mimeType: "image/svg+xml";
    byteSize: number;
    status: "VERIFIED";
    createdAt: string;
  }): Promise<void>;
}

export interface StoredObjectMetadata {
  readonly path: string;
  readonly contentType: string;
  readonly cacheControl: string;
  readonly byteSize: number;
  readonly customMetadata: Readonly<Record<string, string>>;
}

export interface AssetBinaryStorage {
  putPrivateObject(params: {
    objectPath: string;
    buffer: Buffer;
    contentType: string;
    customMetadata: Readonly<Record<string, string>>;
  }): Promise<StoredObjectMetadata>;
}

export class FirestoreAssetIntakeRepository implements AssetIntakeRepository {
  private readonly firestore: Firestore;

  constructor(firestore: Firestore) {
    this.firestore = firestore;
  }

  public async getProject(
    projectId: string
  ): Promise<ProjectOwnershipRecord | null> {
    const snap = await this.firestore.collection("projects").doc(projectId).get();
    if (!snap.exists) {
      return null;
    }
    const data = snap.data() as { projectId?: string; ownerUserId?: string };
    if (typeof data.ownerUserId !== "string" || data.ownerUserId.length === 0) {
      return null;
    }
    return {
      projectId: data.projectId ?? projectId,
      ownerUserId: data.ownerUserId
    };
  }

  public async saveQuarantineRecord(
    record: QuarantinedAssetMetadata
  ): Promise<void> {
    const validated = QuarantinedAssetMetadataSchema.parse(record);
    await this.firestore
      .collection("assetQuarantineSessions")
      .doc(validated.assetId)
      .set(stripUndefinedDeep(validated));
  }

  public async saveVerifiedSourceAsset(asset: SourceAsset): Promise<void> {
    const validated = SourceAssetSchema.parse(asset);
    await this.firestore
      .collection("projects")
      .doc(validated.projectId)
      .collection("assets")
      .doc(validated.assetId)
      .set(stripUndefinedDeep(validated));
  }

  public async saveVerifiedLogoReference(record: {
    referenceId: string;
    projectId: string;
    ownerUserId: string;
    role: "BRAND_LOGO";
    storagePath: string;
    sha256Hash: string;
    mimeType: "image/svg+xml";
    byteSize: number;
    status: "VERIFIED";
    createdAt: string;
  }): Promise<void> {
    await this.firestore
      .collection("projects")
      .doc(record.projectId)
      .collection("references")
      .doc(record.referenceId)
      .set(stripUndefinedDeep(record));
  }
}

export class FirebaseAdminAssetBinaryStorage implements AssetBinaryStorage {
  private readonly bucket: AdminStorageBucket;

  constructor(bucket: AdminStorageBucket) {
    this.bucket = bucket;
  }

  public async putPrivateObject(params: {
    objectPath: string;
    buffer: Buffer;
    contentType: string;
    customMetadata: Readonly<Record<string, string>>;
  }): Promise<StoredObjectMetadata> {
    const file = this.bucket.file(params.objectPath);
    await file.save(params.buffer, {
      resumable: false,
      contentType: params.contentType,
      metadata: {
        cacheControl: "no-store",
        metadata: { ...params.customMetadata }
      }
    });

    return {
      path: params.objectPath,
      contentType: params.contentType,
      cacheControl: "no-store",
      byteSize: params.buffer.byteLength,
      customMetadata: { ...params.customMetadata }
    };
  }
}

export class InMemoryAssetIntakeRepository implements AssetIntakeRepository {
  public readonly projects = new Map<string, ProjectOwnershipRecord>();
  public readonly quarantineRecords = new Map<
    string,
    QuarantinedAssetMetadata
  >();
  public readonly verifiedAssets = new Map<string, SourceAsset>();
  public readonly verifiedReferences = new Map<
    string,
    Record<string, unknown>
  >();

  public seedProject(record: ProjectOwnershipRecord): void {
    this.projects.set(record.projectId, record);
  }

  public async getProject(
    projectId: string
  ): Promise<ProjectOwnershipRecord | null> {
    return this.projects.get(projectId) ?? null;
  }

  public async saveQuarantineRecord(
    record: QuarantinedAssetMetadata
  ): Promise<void> {
    this.quarantineRecords.set(
      record.assetId,
      QuarantinedAssetMetadataSchema.parse(record)
    );
  }

  public async saveVerifiedSourceAsset(asset: SourceAsset): Promise<void> {
    this.verifiedAssets.set(asset.assetId, SourceAssetSchema.parse(asset));
  }

  public async saveVerifiedLogoReference(record: {
    referenceId: string;
    projectId: string;
    ownerUserId: string;
    role: "BRAND_LOGO";
    storagePath: string;
    sha256Hash: string;
    mimeType: "image/svg+xml";
    byteSize: number;
    status: "VERIFIED";
    createdAt: string;
  }): Promise<void> {
    this.verifiedReferences.set(record.referenceId, record);
  }
}

export class InMemoryAssetBinaryStorage implements AssetBinaryStorage {
  public readonly objects = new Map<
    string,
    { buffer: Buffer; metadata: StoredObjectMetadata }
  >();

  public async putPrivateObject(params: {
    objectPath: string;
    buffer: Buffer;
    contentType: string;
    customMetadata: Readonly<Record<string, string>>;
  }): Promise<StoredObjectMetadata> {
    const metadata: StoredObjectMetadata = {
      path: params.objectPath,
      contentType: params.contentType,
      cacheControl: "no-store",
      byteSize: params.buffer.byteLength,
      customMetadata: { ...params.customMetadata }
    };
    this.objects.set(params.objectPath, {
      buffer: Buffer.from(params.buffer),
      metadata
    });
    return metadata;
  }
}

const SAFE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const ALLOWED_RASTER_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp"]);
const ALLOWED_RASTER_MAGIC_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp"
]);

const FORBIDDEN_SVG_PATTERNS: ReadonlyArray<{
  readonly reason: string;
  readonly pattern: RegExp;
}> = [
  { reason: "SVG_DTD_FORBIDDEN", pattern: /<!DOCTYPE|<!ENTITY/i },
  { reason: "SVG_XML_STYLESHEET_FORBIDDEN", pattern: /<\?xml-stylesheet/i },
  { reason: "SVG_SCRIPT_FORBIDDEN", pattern: /<\s*script\b/i },
  { reason: "SVG_FOREIGN_OBJECT_FORBIDDEN", pattern: /<\s*foreignObject\b/i },
  {
    reason: "SVG_EMBEDDED_ACTIVE_TAG_FORBIDDEN",
    pattern: /<\s*(iframe|object|embed|audio|video|applet)\b/i
  },
  {
    reason: "SVG_EVENT_HANDLER_FORBIDDEN",
    pattern: /<[a-zA-Z0-9:_-]+[^>]*\bon[a-zA-Z]+\s*=/i
  },
  {
    reason: "SVG_UNSAFE_URI_SCHEME_FORBIDDEN",
    pattern: /(javascript|vbscript):|data\s*:\s*text\/html/i
  },
  { reason: "SVG_CSS_IMPORT_FORBIDDEN", pattern: /@import\b/i },
  {
    reason: "SVG_EXTERNAL_REFERENCE_FORBIDDEN",
    pattern:
      /(?:href|xlink:href|src)\s*=\s*["']\s*(?:https?:|file:|ftp:|\/\/)/i
  },
  {
    reason: "SVG_CSS_EXTERNAL_URL_FORBIDDEN",
    pattern: /url\(\s*["']?\s*(?:https?:|file:|ftp:|\/\/)/i
  }
];

function assertSafeIdentifier(
  value: string,
  fieldName: string,
  gate: AssetIntakeGate
): void {
  if (!SAFE_ID_PATTERN.test(value)) {
    throw new AssetIntakeError({
      code: "VALIDATION_ERROR",
      gate,
      httpStatus: 400,
      reasonCode: `INVALID_${fieldName.toUpperCase()}`,
      message: `${fieldName} contains disallowed characters or length.`
    });
  }
}

function validateSafeFilenameAndExtension(
  originalFilename: string,
  assetKind: AssetIntakeKind
): string {
  const trimmed = originalFilename.trim();
  if (trimmed.length === 0 || trimmed.length > 255) {
    throw new AssetIntakeError({
      code: "VALIDATION_ERROR",
      gate: 2,
      httpStatus: 400,
      reasonCode: "INVALID_FILENAME",
      message: "Filename must be between 1 and 255 characters."
    });
  }

  if (
    trimmed.includes("\0") ||
    trimmed.includes("/") ||
    trimmed.includes("\\") ||
    trimmed.includes("..") ||
    trimmed.includes(":")
  ) {
    throw new AssetIntakeError({
      code: "VALIDATION_ERROR",
      gate: 2,
      httpStatus: 400,
      reasonCode: "PATH_TRAVERSAL_DETECTED",
      message: "Filename contains illegal path or traversal characters."
    });
  }

  const ext = path.posix.extname(trimmed).toLowerCase();
  if (assetKind === "SOURCE_IMAGE") {
    if (!ALLOWED_RASTER_EXTENSIONS.has(ext)) {
      throw new AssetIntakeError({
        code: "INVALID_SOURCE_ASSET",
        gate: 2,
        httpStatus: 400,
        reasonCode: "UNSUPPORTED_FILE_EXTENSION",
        message: `Unsupported source image extension "${ext || "(none)"}". Allowed: .png, .jpg, .jpeg, .webp.`
      });
    }
    return ext;
  }

  if (ext !== ".svg") {
    throw new AssetIntakeError({
      code: "INVALID_SOURCE_ASSET",
      gate: 2,
      httpStatus: 400,
      reasonCode: "UNSUPPORTED_FILE_EXTENSION",
      message: `Unsupported brand logo extension "${ext || "(none)"}". Allowed: .svg.`
    });
  }
  return ext;
}

function validateAndSanitizeSvg(buffer: Buffer): {
  sanitizedBuffer: Buffer;
  sha256Hash: string;
} {
  if (buffer.includes(0)) {
    throw new AssetIntakeError({
      code: "INVALID_SOURCE_ASSET",
      gate: 3,
      httpStatus: 400,
      reasonCode: "SVG_NULL_BYTE_DETECTED",
      message: "SVG payload contains null bytes."
    });
  }

  let rawSvg: string;
  try {
    rawSvg = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new AssetIntakeError({
      code: "INVALID_SOURCE_ASSET",
      gate: 3,
      httpStatus: 400,
      reasonCode: "SVG_INVALID_UTF8",
      message: "SVG payload is not valid UTF-8 text."
    });
  }

  if (!/<\s*svg\b/i.test(rawSvg)) {
    throw new AssetIntakeError({
      code: "INVALID_SOURCE_ASSET",
      gate: 3,
      httpStatus: 400,
      reasonCode: "SVG_MISSING_ROOT",
      message: "File content does not contain a root <svg> element."
    });
  }

  for (const rule of FORBIDDEN_SVG_PATTERNS) {
    if (rule.pattern.test(rawSvg)) {
      throw new AssetIntakeError({
        code: "INVALID_SOURCE_ASSET",
        gate: 3,
        httpStatus: 400,
        reasonCode: rule.reason,
        message: `SVG rejected by security policy (${rule.reason}).`
      });
    }
  }

  let optimizedData: string;
  try {
    const result = optimizeSvg(rawSvg, {
      multipass: true,
      plugins: ["preset-default", "removeScripts"]
    });
    optimizedData = result.data;
  } catch {
    throw new AssetIntakeError({
      code: "INVALID_SOURCE_ASSET",
      gate: 3,
      httpStatus: 400,
      reasonCode: "SVG_PARSE_FAILED",
      message: "Malformed SVG XML could not be parsed safely."
    });
  }

  if (!/<\s*svg\b/i.test(optimizedData)) {
    throw new AssetIntakeError({
      code: "INVALID_SOURCE_ASSET",
      gate: 3,
      httpStatus: 400,
      reasonCode: "SVG_INVALID_AFTER_SANITIZATION",
      message: "Sanitized SVG produced no valid <svg> root element."
    });
  }

  for (const rule of FORBIDDEN_SVG_PATTERNS) {
    if (rule.pattern.test(optimizedData)) {
      throw new AssetIntakeError({
        code: "INVALID_SOURCE_ASSET",
        gate: 3,
        httpStatus: 400,
        reasonCode: rule.reason,
        message: `Sanitized SVG still violated security policy (${rule.reason}).`
      });
    }
  }

  const sanitizedBuffer = Buffer.from(optimizedData, "utf8");
  const sha256Hash = createHash("sha256")
    .update(sanitizedBuffer)
    .digest("hex");

  return { sanitizedBuffer, sha256Hash };
}

export interface AssetIntakeServiceDependencies {
  readonly repository: AssetIntakeRepository;
  readonly storage: AssetBinaryStorage;
  readonly telemetryService: UsageTelemetryService;
  readonly config: Pick<RuntimeConfig, "firebase">;
  readonly limits?: Partial<AssetIntakeLimits>;
}

/**
 * Implements the Phase 1 Four-Gate Asset Intake pipeline:
 * 1. Authentication & project ownership
 * 2. File type, extension & size validation (ignoring untrusted client MIME types)
 * 3. Actual content inspection (magic bytes / SVG AST), safe image decoding & sanitization
 * 4. Non-public quarantine storage & metadata persistence
 */
export class AssetIntakeService {
  private readonly repository: AssetIntakeRepository;
  private readonly storage: AssetBinaryStorage;
  private readonly telemetryService: UsageTelemetryService;
  private readonly firebaseStorageBucket: string;
  private readonly limits: AssetIntakeLimits;

  constructor(deps: AssetIntakeServiceDependencies) {
    this.repository = deps.repository;
    this.storage = deps.storage;
    this.telemetryService = deps.telemetryService;
    this.firebaseStorageBucket = deps.config.firebase.storageBucket;
    this.limits = {
      ...DEFAULT_ASSET_INTAKE_LIMITS,
      ...deps.limits
    };
  }

  public async ingestAsset(input: AssetIntakeInput): Promise<{
    quarantineRecord: QuarantinedAssetMetadata;
    sourceAsset?: SourceAsset;
    logoReference?: {
      referenceId: string;
      projectId: string;
      ownerUserId: string;
      role: "BRAND_LOGO";
      storagePath: string;
      sha256Hash: string;
      mimeType: "image/svg+xml";
      byteSize: number;
      status: "VERIFIED";
      createdAt: string;
    };
  }> {
    const startMs = Date.now();
    const actorUserId = input.actor?.userId?.trim() || "anonymous";

    try {
      // =======================================================================
      // GATE 1: Authentication & Project Ownership
      // =======================================================================
      if (!input.actor || !input.actor.userId.trim()) {
        throw new AssetIntakeError({
          code: "UNAUTHORIZED",
          gate: 1,
          httpStatus: 401,
          reasonCode: "AUTH_REQUIRED",
          message: "Authentication is required before uploading assets."
        });
      }

      if (!input.actor.emailVerified) {
        throw new AssetIntakeError({
          code: "FORBIDDEN",
          gate: 1,
          httpStatus: 403,
          reasonCode: "EMAIL_NOT_VERIFIED",
          message: "Verified email address is required to upload assets."
        });
      }

      assertSafeIdentifier(input.actor.userId, "userId", 1);
      assertSafeIdentifier(input.projectId, "projectId", 1);

      const project = await this.repository.getProject(input.projectId);
      if (!project) {
        throw new AssetIntakeError({
          code: "NOT_FOUND",
          gate: 1,
          httpStatus: 404,
          reasonCode: "PROJECT_NOT_FOUND",
          message: `Project "${input.projectId}" does not exist.`
        });
      }

      if (project.ownerUserId !== input.actor.userId) {
        throw new AssetIntakeError({
          code: "FORBIDDEN",
          gate: 1,
          httpStatus: 403,
          reasonCode: "PROJECT_OWNERSHIP_DENIED",
          message: "Authenticated user does not own the target project."
        });
      }

      // =======================================================================
      // GATE 2: File Type, Extension & Size Validation (Untrusted MIME Ignored)
      // =======================================================================
      const originalExtension = validateSafeFilenameAndExtension(
        input.originalFilename,
        input.assetKind
      );

      if (!Buffer.isBuffer(input.buffer) || input.buffer.byteLength === 0) {
        throw new AssetIntakeError({
          code: "INVALID_SOURCE_ASSET",
          gate: 2,
          httpStatus: 400,
          reasonCode: "EMPTY_FILE",
          message: "Uploaded file payload is empty."
        });
      }

      const maxBytes =
        input.assetKind === "SOURCE_IMAGE"
          ? this.limits.maxRasterBytes
          : this.limits.maxSvgBytes;

      if (input.buffer.byteLength > maxBytes) {
        throw new AssetIntakeError({
          code: "INVALID_SOURCE_ASSET",
          gate: 2,
          httpStatus: 400,
          reasonCode: "FILE_SIZE_EXCEEDED",
          message: `File size ${input.buffer.byteLength} bytes exceeds maximum allowed ${maxBytes} bytes.`
        });
      }

      // =======================================================================
      // GATE 3: Actual Content Inspection, Safe Decoding & Sanitization
      // =======================================================================
      const nowIso = new Date().toISOString();
      const assetId = `ast_${randomUUID()}`;
      const ownerUserId = input.actor.userId;

      if (input.assetKind === "SOURCE_IMAGE") {
        const detectedMagic = await fileTypeFromBuffer(input.buffer);
        if (
          !detectedMagic ||
          !ALLOWED_RASTER_MAGIC_MIMES.has(detectedMagic.mime)
        ) {
          throw new AssetIntakeError({
            code: "INVALID_SOURCE_ASSET",
            gate: 3,
            httpStatus: 400,
            reasonCode: "UNSUPPORTED_MAGIC_BYTES",
            message: `Actual file bytes (${detectedMagic?.mime ?? "unknown"}) do not match a supported PNG, JPEG, or WebP image.`
          });
        }

        const detectedMimeType = detectedMagic.mime as
          | "image/png"
          | "image/jpeg"
          | "image/webp";

        let rawMetadata: SharpMetadata;
        try {
          rawMetadata = await sharp(input.buffer, {
            limitInputPixels: this.limits.maxInputPixels,
            failOn: "error"
          }).metadata();
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Malformed image payload";
          throw new AssetIntakeError({
            code: "INVALID_SOURCE_ASSET",
            gate: 3,
            httpStatus: 400,
            reasonCode: "MALFORMED_IMAGE_DECODE",
            message: `Image failed safe decoding: ${message}`
          });
        }

        const rawWidth = rawMetadata.width ?? 0;
        const rawHeight = rawMetadata.height ?? 0;
        if (
          rawWidth < this.limits.minRasterDimensionPx ||
          rawHeight < this.limits.minRasterDimensionPx ||
          rawWidth > this.limits.maxRasterDimensionPx ||
          rawHeight > this.limits.maxRasterDimensionPx ||
          rawWidth * rawHeight > this.limits.maxInputPixels
        ) {
          throw new AssetIntakeError({
            code: "INVALID_SOURCE_ASSET",
            gate: 3,
            httpStatus: 400,
            reasonCode: "INVALID_IMAGE_DIMENSIONS",
            message: `Image dimensions (${rawWidth}x${rawHeight}) violate allowed bounds (${this.limits.minRasterDimensionPx}..${this.limits.maxRasterDimensionPx} px, max ${this.limits.maxInputPixels} pixels).`
          });
        }

        // Re-encode cleanly to lossless sRGB PNG without metadata (strips EXIF GPS/PII & polyglot payloads)
        let sanitizedBuffer: Buffer;
        let sanitizedMeta: SharpMetadata;
        try {
          sanitizedBuffer = await sharp(input.buffer, {
            limitInputPixels: this.limits.maxInputPixels,
            failOn: "error"
          })
            .rotate()
            .toColorspace("srgb")
            .png({ compressionLevel: 9 })
            .toBuffer();

          sanitizedMeta = await sharp(sanitizedBuffer, {
            limitInputPixels: this.limits.maxInputPixels,
            failOn: "error"
          }).metadata();
        } catch (err) {
          const message =
            err instanceof Error ? err.message : "Image sanitization failed";
          throw new AssetIntakeError({
            code: "INVALID_SOURCE_ASSET",
            gate: 3,
            httpStatus: 400,
            reasonCode: "MALFORMED_IMAGE_REENCODE",
            message: `Image failed safe re-encoding: ${message}`
          });
        }

        const finalWidth = sanitizedMeta.width ?? rawWidth;
        const finalHeight = sanitizedMeta.height ?? rawHeight;
        const hasAlphaChannel = Boolean(sanitizedMeta.hasAlpha);
        const sha256Hash = createHash("sha256")
          .update(sanitizedBuffer)
          .digest("hex");

        // =====================================================================
        // GATE 4: Secure Non-Public Quarantine Storage & Metadata Persistence
        // =====================================================================
        const quarantinePath = `quarantine/${ownerUserId}/${assetId}.png`;
        const verifiedObjectPath = `users/${ownerUserId}/projects/${input.projectId}/inputs/${assetId}.png`;
        const verifiedGsUri = `gs://${this.firebaseStorageBucket}/${verifiedObjectPath}`;

        await this.storage.putPrivateObject({
          objectPath: quarantinePath,
          buffer: sanitizedBuffer,
          contentType: "image/png",
          customMetadata: {
            ownerUserId,
            projectId: input.projectId,
            assetId,
            stage: "quarantine",
            sha256Hash
          }
        });

        await this.storage.putPrivateObject({
          objectPath: verifiedObjectPath,
          buffer: sanitizedBuffer,
          contentType: "image/png",
          customMetadata: {
            ownerUserId,
            projectId: input.projectId,
            assetId,
            stage: "verified",
            sha256Hash
          }
        });

        const quarantineRecord = QuarantinedAssetMetadataSchema.parse({
          assetId,
          projectId: input.projectId,
          ownerUserId,
          assetKind: input.assetKind,
          originalExtension,
          detectedMimeType,
          byteSize: sanitizedBuffer.byteLength,
          width: finalWidth,
          height: finalHeight,
          hasAlphaChannel,
          sha256Hash,
          quarantineStoragePath: quarantinePath,
          verifiedStoragePath: verifiedObjectPath,
          status: "VERIFIED",
          malwareScanStatus: "NOT_CONFIGURED",
          createdAt: nowIso,
          verifiedAt: nowIso
        });

        const sourceAsset = SourceAssetSchema.parse({
          assetId,
          projectId: input.projectId,
          ownerUserId,
          storagePath: verifiedGsUri,
          sha256Hash,
          mimeType: "image/png",
          width: finalWidth,
          height: finalHeight,
          hasAlphaChannel,
          status: "VERIFIED",
          createdAt: nowIso
        });

        await this.repository.saveQuarantineRecord(quarantineRecord);
        await this.repository.saveVerifiedSourceAsset(sourceAsset);

        await this.telemetryService.recordPlatformOperationEvent({
          ownerUserId,
          operation: "ASSET_INTAKE",
          status: "SUCCEEDED",
          resourceId: assetId,
          latencyMs: Date.now() - startMs,
          metadata: {
            assetKind: input.assetKind,
            detectedMimeType,
            byteSize: sanitizedBuffer.byteLength,
            width: finalWidth,
            height: finalHeight,
            malwareScanStatus: "NOT_CONFIGURED"
          }
        });

        return { quarantineRecord, sourceAsset };
      }

      // BRAND_LOGO_SVG flow (Gates 3 & 4)
      const { sanitizedBuffer, sha256Hash } = validateAndSanitizeSvg(
        input.buffer
      );

      const quarantinePath = `quarantine/${ownerUserId}/${assetId}.svg`;
      const verifiedObjectPath = `users/${ownerUserId}/projects/${input.projectId}/inputs/${assetId}.svg`;
      const verifiedGsUri = `gs://${this.firebaseStorageBucket}/${verifiedObjectPath}`;

      await this.storage.putPrivateObject({
        objectPath: quarantinePath,
        buffer: sanitizedBuffer,
        contentType: "image/svg+xml",
        customMetadata: {
          ownerUserId,
          projectId: input.projectId,
          assetId,
          stage: "quarantine",
          sha256Hash
        }
      });

      await this.storage.putPrivateObject({
        objectPath: verifiedObjectPath,
        buffer: sanitizedBuffer,
        contentType: "image/svg+xml",
        customMetadata: {
          ownerUserId,
          projectId: input.projectId,
          assetId,
          stage: "verified",
          sha256Hash
        }
      });

      const quarantineRecord = QuarantinedAssetMetadataSchema.parse({
        assetId,
        projectId: input.projectId,
        ownerUserId,
        assetKind: input.assetKind,
        originalExtension,
        detectedMimeType: "image/svg+xml",
        byteSize: sanitizedBuffer.byteLength,
        sha256Hash,
        quarantineStoragePath: quarantinePath,
        verifiedStoragePath: verifiedObjectPath,
        status: "VERIFIED",
        malwareScanStatus: "NOT_CONFIGURED",
        createdAt: nowIso,
        verifiedAt: nowIso
      });

      const logoReference = {
        referenceId: assetId,
        projectId: input.projectId,
        ownerUserId,
        role: "BRAND_LOGO" as const,
        storagePath: verifiedGsUri,
        sha256Hash,
        mimeType: "image/svg+xml" as const,
        byteSize: sanitizedBuffer.byteLength,
        status: "VERIFIED" as const,
        createdAt: nowIso
      };

      await this.repository.saveQuarantineRecord(quarantineRecord);
      await this.repository.saveVerifiedLogoReference(logoReference);

      await this.telemetryService.recordPlatformOperationEvent({
        ownerUserId,
        operation: "ASSET_INTAKE",
        status: "SUCCEEDED",
        resourceId: assetId,
        latencyMs: Date.now() - startMs,
        metadata: {
          assetKind: input.assetKind,
          detectedMimeType: "image/svg+xml",
          byteSize: sanitizedBuffer.byteLength,
          malwareScanStatus: "NOT_CONFIGURED"
        }
      });

      return { quarantineRecord, logoReference };
    } catch (err) {
      const errorCode =
        err instanceof AssetIntakeError ? err.reasonCode : "INTERNAL_ERROR";
      await this.telemetryService
        .recordPlatformOperationEvent({
          ownerUserId: SAFE_ID_PATTERN.test(actorUserId)
            ? actorUserId
            : "anonymous",
          operation: "ASSET_INTAKE",
          status: "REJECTED",
          errorCode,
          latencyMs: Date.now() - startMs,
          metadata: {
            assetKind: input.assetKind,
            gate: err instanceof AssetIntakeError ? err.gate : 0
          }
        })
        .catch(() => undefined);
      throw err;
    }
  }
}
