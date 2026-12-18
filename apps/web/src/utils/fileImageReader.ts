import type { LocalSelectedAsset } from "@artforge/shared";

const PREVIEW_MAX_EDGE_PX = 1280;
const PREVIEW_JPEG_QUALITY = 0.85;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Não foi possível ler a imagem."));
      }
    };
    reader.onerror = () => reject(new Error("Não foi possível ler a imagem."));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Ficheiro de imagem inválido."));
    img.src = src;
  });
}

/**
 * Reads a local image, validates it decodes, and returns a bounded-size preview URI
 * (so persisted projects stay within browser storage quota) while preserving the
 * original pixel dimensions and byte size for validation.
 */
export async function readBrowserImageFile(
  file: File
): Promise<LocalSelectedAsset> {
  const originalUrl = await readFileAsDataUrl(file);
  const img = await loadImage(originalUrl);
  const width = img.naturalWidth;
  const height = img.naturalHeight;

  let previewUri = originalUrl;
  const longestEdge = Math.max(width, height);
  if (longestEdge > PREVIEW_MAX_EDGE_PX || file.size > 600 * 1024) {
    const scale = Math.min(1, PREVIEW_MAX_EDGE_PX / longestEdge);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      previewUri = canvas.toDataURL("image/jpeg", PREVIEW_JPEG_QUALITY);
    }
  }

  return {
    uri: previewUri,
    fileName: file.name,
    mimeType: file.type || undefined,
    byteSize: file.size,
    width,
    height,
    source: "file-picker"
  };
}
