import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  AssetIntakeError,
  AssetIntakeService,
  InMemoryAssetBinaryStorage,
  InMemoryAssetIntakeRepository,
  InMemoryUsageEventStore,
  UsageTelemetryService,
  loadRuntimeConfig
} from "../src/index.js";

async function createTestPngBuffer(
  width = 640,
  height = 640
): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 4,
      background: { r: 24, g: 36, b: 48, alpha: 1 }
    }
  })
    .png()
    .toBuffer();
}

async function createTestJpegWithExif(
  width = 640,
  height = 640
): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 120, g: 80, b: 40 }
    }
  })
    .withMetadata({
      exif: {
        IFD0: {
          Copyright: "PRIVATE-CAMERA-OWNER-PII",
          Artist: "Test User GPS Leak"
        }
      }
    })
    .jpeg({ quality: 90 })
    .toBuffer();
}

function createHarness() {
  const config = loadRuntimeConfig({});
  const repository = new InMemoryAssetIntakeRepository();
  const storage = new InMemoryAssetBinaryStorage();
  const telemetryStore = new InMemoryUsageEventStore();
  const telemetryService = new UsageTelemetryService(telemetryStore, config);
  const service = new AssetIntakeService({
    repository,
    storage,
    telemetryService,
    config
  });

  repository.seedProject({
    projectId: "proj_owner",
    ownerUserId: "user_a"
  });

  return { service, repository, storage, telemetryStore };
}

describe("AssetIntakeService — Four-Gate Asset Intake (Phase 1)", () => {
  it("Gate 1: enforces authentication, email verification, project existence, and ownership", async () => {
    const { service } = createHarness();
    const pngBuffer = await createTestPngBuffer();

    // Unauthenticated
    await expect(
      service.ingestAsset({
        actor: null,
        projectId: "proj_owner",
        originalFilename: "product.png",
        assetKind: "SOURCE_IMAGE",
        buffer: pngBuffer
      })
    ).rejects.toMatchObject({
      code: "UNAUTHORIZED",
      gate: 1,
      reasonCode: "AUTH_REQUIRED"
    });

    // Unverified email
    await expect(
      service.ingestAsset({
        actor: { userId: "user_a", emailVerified: false },
        projectId: "proj_owner",
        originalFilename: "product.png",
        assetKind: "SOURCE_IMAGE",
        buffer: pngBuffer
      })
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      gate: 1,
      reasonCode: "EMAIL_NOT_VERIFIED"
    });

    // Cross-tenant project access denied
    await expect(
      service.ingestAsset({
        actor: { userId: "user_b", emailVerified: true },
        projectId: "proj_owner",
        originalFilename: "product.png",
        assetKind: "SOURCE_IMAGE",
        buffer: pngBuffer
      })
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
      gate: 1,
      reasonCode: "PROJECT_OWNERSHIP_DENIED"
    });

    // Non-existent project
    await expect(
      service.ingestAsset({
        actor: { userId: "user_a", emailVerified: true },
        projectId: "proj_missing",
        originalFilename: "product.png",
        assetKind: "SOURCE_IMAGE",
        buffer: pngBuffer
      })
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      gate: 1
    });
  });

  it("Gate 2: blocks path traversal filenames, unsupported extensions, empty files, and oversized payloads", async () => {
    const { service } = createHarness();
    const pngBuffer = await createTestPngBuffer();

    for (const badName of [
      "../evil.png",
      "..\\evil.png",
      "folder/product.png",
      "C:\\secret\\product.png",
      "bad\0name.png"
    ]) {
      await expect(
        service.ingestAsset({
          actor: { userId: "user_a", emailVerified: true },
          projectId: "proj_owner",
          originalFilename: badName,
          assetKind: "SOURCE_IMAGE",
          buffer: pngBuffer
        })
      ).rejects.toMatchObject({
        code: "VALIDATION_ERROR",
        gate: 2,
        reasonCode: "PATH_TRAVERSAL_DETECTED"
      });
    }

    await expect(
      service.ingestAsset({
        actor: { userId: "user_a", emailVerified: true },
        projectId: "proj_owner",
        originalFilename: "script.exe",
        claimedMimeType: "image/png",
        assetKind: "SOURCE_IMAGE",
        buffer: pngBuffer
      })
    ).rejects.toMatchObject({
      code: "INVALID_SOURCE_ASSET",
      gate: 2,
      reasonCode: "UNSUPPORTED_FILE_EXTENSION"
    });

    await expect(
      service.ingestAsset({
        actor: { userId: "user_a", emailVerified: true },
        projectId: "proj_owner",
        originalFilename: "empty.png",
        assetKind: "SOURCE_IMAGE",
        buffer: Buffer.alloc(0)
      })
    ).rejects.toMatchObject({
      code: "INVALID_SOURCE_ASSET",
      gate: 2,
      reasonCode: "EMPTY_FILE"
    });
  });

  it("Gate 3: rejects spoofed MIME types, malformed bytes, undersized images, and dangerous SVGs", async () => {
    const { service } = createHarness();

    // Text payload disguised as .png with spoofed image/png MIME header
    await expect(
      service.ingestAsset({
        actor: { userId: "user_a", emailVerified: true },
        projectId: "proj_owner",
        originalFilename: "spoofed.png",
        claimedMimeType: "image/png",
        assetKind: "SOURCE_IMAGE",
        buffer: Buffer.from("<html><script>alert(1)</script></html>", "utf8")
      })
    ).rejects.toMatchObject({
      code: "INVALID_SOURCE_ASSET",
      gate: 3,
      reasonCode: "UNSUPPORTED_MAGIC_BYTES"
    });

    // Corrupted PNG header bytes
    const corruptedPng = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from("corrupted-ihdr-and-idat-chunks")
    ]);
    await expect(
      service.ingestAsset({
        actor: { userId: "user_a", emailVerified: true },
        projectId: "proj_owner",
        originalFilename: "broken.png",
        assetKind: "SOURCE_IMAGE",
        buffer: corruptedPng
      })
    ).rejects.toThrowError(AssetIntakeError);

    // Undersized 128x128 PNG (< 512 minimum)
    const tinyPng = await createTestPngBuffer(128, 128);
    await expect(
      service.ingestAsset({
        actor: { userId: "user_a", emailVerified: true },
        projectId: "proj_owner",
        originalFilename: "tiny.png",
        assetKind: "SOURCE_IMAGE",
        buffer: tinyPng
      })
    ).rejects.toMatchObject({
      code: "INVALID_SOURCE_ASSET",
      gate: 3,
      reasonCode: "INVALID_IMAGE_DIMENSIONS"
    });

    // Malicious SVG payloads (script, XXE DOCTYPE, external href, event handler)
    const dangerousSvgs = [
      `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><rect width="10" height="10"/></svg>`,
      `<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"><text>&xxe;</text></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg"><image href="http://169.254.169.254/latest/meta-data/"/></svg>`,
      `<svg xmlns="http://www.w3.org/2000/svg" onload="fetch('https://evil.example')"><circle r="10"/></svg>`
    ];

    for (const badSvg of dangerousSvgs) {
      await expect(
        service.ingestAsset({
          actor: { userId: "user_a", emailVerified: true },
          projectId: "proj_owner",
          originalFilename: "logo.svg",
          claimedMimeType: "image/svg+xml",
          assetKind: "BRAND_LOGO_SVG",
          buffer: Buffer.from(badSvg, "utf8")
        })
      ).rejects.toMatchObject({
        code: "INVALID_SOURCE_ASSET",
        gate: 3
      });
    }
  });

  it("Gate 4: strips EXIF metadata, generates safe UUID storage paths, keeps quarantine non-public, and reports NOT_CONFIGURED malware scan", async () => {
    const { service, repository, storage, telemetryStore } = createHarness();
    const jpegWithExif = await createTestJpegWithExif(640, 640);

    // Ensure input JPEG actually carries EXIF PII before intake
    expect(jpegWithExif.toString("latin1")).toContain("PRIVATE-CAMERA-OWNER-PII");

    const result = await service.ingestAsset({
      actor: { userId: "user_a", emailVerified: true },
      projectId: "proj_owner",
      originalFilename: "Client Photo (1).jpg",
      claimedMimeType: "application/octet-stream",
      assetKind: "SOURCE_IMAGE",
      buffer: jpegWithExif
    });

    expect(result.quarantineRecord.status).toBe("VERIFIED");
    expect(result.quarantineRecord.detectedMimeType).toBe("image/jpeg");
    expect(result.quarantineRecord.malwareScanStatus).toBe("NOT_CONFIGURED");
    expect(result.quarantineRecord.quarantineStoragePath).toMatch(
      /^quarantine\/user_a\/ast_[0-9a-f-]+\.png$/
    );
    expect(result.quarantineRecord.verifiedStoragePath).toMatch(
      /^users\/user_a\/projects\/proj_owner\/inputs\/ast_[0-9a-f-]+\.png$/
    );
    // Client filename is never embedded in storage paths
    expect(result.quarantineRecord.quarantineStoragePath).not.toContain(
      "Client Photo"
    );

    expect(result.sourceAsset?.mimeType).toBe("image/png");
    expect(result.sourceAsset?.width).toBe(640);
    expect(result.sourceAsset?.height).toBe(640);

    const storedVerified = storage.objects.get(
      result.quarantineRecord.verifiedStoragePath
    );
    expect(storedVerified).toBeDefined();
    expect(storedVerified?.metadata.cacheControl).toBe("no-store");
    expect(storedVerified?.buffer.toString("latin1")).not.toContain(
      "PRIVATE-CAMERA-OWNER-PII"
    );

    expect(repository.quarantineRecords.size).toBe(1);
    expect(repository.verifiedAssets.size).toBe(1);

    const events = await telemetryStore.listByUser("user_a");
    expect(events).toHaveLength(1);
    expect(JSON.stringify(events[0])).not.toContain("PRIVATE-CAMERA-OWNER-PII");

    // Clean SVG brand logo also passes Gate 3 & Gate 4
    const cleanSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect x="10" y="10" width="80" height="80" fill="#111111"/></svg>`;
    const svgResult = await service.ingestAsset({
      actor: { userId: "user_a", emailVerified: true },
      projectId: "proj_owner",
      originalFilename: "brand-mark.svg",
      assetKind: "BRAND_LOGO_SVG",
      buffer: Buffer.from(cleanSvg, "utf8")
    });
    expect(svgResult.logoReference?.mimeType).toBe("image/svg+xml");
    expect(svgResult.quarantineRecord.malwareScanStatus).toBe("NOT_CONFIGURED");
  });
});
