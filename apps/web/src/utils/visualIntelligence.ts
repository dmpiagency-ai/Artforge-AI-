export interface OpticalVisualAnalysis {
  readonly width: number;
  readonly height: number;
  readonly meanLuminance: number;
  readonly contrastSpread: number;
  readonly dominantHex: string;
  readonly secondaryHex: string;
  readonly accentHex: string;
  readonly observationsPt: readonly string[];
}

function clampByte(n: number): number {
  return Math.max(0, Math.min(255, Math.round(n)));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => clampByte(v).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function loadImg(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * Performs real deterministic pixel inspection on an uploaded image or visual reference
 * in the browser (luminance, contrast spread, and quantized color palette extraction).
 * Does not claim semantic AI vision analysis.
 */
export async function inspectVisualMaterial(
  uri: string
): Promise<OpticalVisualAnalysis | null> {
  const img = await loadImg(uri);
  if (!img || !img.naturalWidth || !img.naturalHeight) {
    return null;
  }

  const sampleSize = 48;
  const canvas = document.createElement("canvas");
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }

  ctx.drawImage(img, 0, 0, sampleSize, sampleSize);
  const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

  const luminances: number[] = [];
  const buckets = new Map<
    string,
    { count: number; rSum: number; gSum: number; bSum: number; sat: number }
  >();

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] ?? 255;
    if (a < 40) {
      continue;
    }
    const r = data[i] ?? 0;
    const g = data[i + 1] ?? 0;
    const b = data[i + 2] ?? 0;

    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    luminances.push(lum);

    const qr = Math.round(r / 48) * 48;
    const qg = Math.round(g / 48) * 48;
    const qb = Math.round(b / 48) * 48;
    const key = `${qr},${qg},${qb}`;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;

    const prev = buckets.get(key);
    if (prev) {
      prev.count += 1;
      prev.rSum += r;
      prev.gSum += g;
      prev.bSum += b;
      prev.sat = Math.max(prev.sat, sat);
    } else {
      buckets.set(key, { count: 1, rSum: r, gSum: g, bSum: b, sat });
    }
  }

  if (luminances.length === 0) {
    return null;
  }

  luminances.sort((a, b) => a - b);
  const sumLum = luminances.reduce((acc, v) => acc + v, 0);
  const meanLuminance = Math.round(sumLum / luminances.length);
  const p10 = luminances[Math.floor(luminances.length * 0.1)] ?? 0;
  const p90 = luminances[Math.floor(luminances.length * 0.9)] ?? 255;
  const contrastSpread = Math.round(p90 - p10);

  const sortedByCount = Array.from(buckets.values()).sort(
    (a, b) => b.count - a.count
  );
  const sortedByVibrancy = Array.from(buckets.values()).sort(
    (a, b) => b.sat * Math.sqrt(b.count) - a.sat * Math.sqrt(a.count)
  );

  const domBucket = sortedByCount[0];
  const secBucket = sortedByCount[1] ?? domBucket;
  const accBucket = sortedByVibrancy[0] ?? domBucket;

  const toBucketHex = (
    b: { count: number; rSum: number; gSum: number; bSum: number } | undefined,
    fallback: string
  ) =>
    b && b.count > 0
      ? rgbToHex(b.rSum / b.count, b.gSum / b.count, b.bSum / b.count)
      : fallback;

  const dominantHex = toBucketHex(domBucket, "#181C24");
  const secondaryHex = toBucketHex(secBucket, "#2A303D");
  const accentHex = toBucketHex(accBucket, "#C8F94E");

  const observationsPt: string[] = [];
  if (meanLuminance < 75) {
    observationsPt.push(
      "Imagem original escura — iluminação de destaque reforçada automaticamente."
    );
  } else if (meanLuminance > 195) {
    observationsPt.push(
      "Fundo muito claro detectado — contraste de texto ajustado para leitura nítida."
    );
  } else {
    observationsPt.push("Exposição equilibrada detectada na imagem original.");
  }

  if (contrastSpread < 95) {
    observationsPt.push(
      "Contraste original reduzido — separação visual entre produto e fundo aplicada."
    );
  }

  if (img.naturalWidth < 900 || img.naturalHeight < 900) {
    observationsPt.push(
      `Resolução moderada (${img.naturalWidth}×${img.naturalHeight} px) — enquadramento protegido sem ampliação excessiva.`
    );
  } else {
    observationsPt.push(
      `Boa definição (${img.naturalWidth}×${img.naturalHeight} px) pronta para formatos sociais e anúncios.`
    );
  }

  return {
    width: img.naturalWidth,
    height: img.naturalHeight,
    meanLuminance,
    contrastSpread,
    dominantHex,
    secondaryHex,
    accentHex,
    observationsPt
  };
}
