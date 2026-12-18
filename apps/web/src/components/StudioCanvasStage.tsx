import { useCallback, useEffect, useRef, useState } from "react";
import {
  type AspectRatio,
  type AutomaticCreativePlan,
  type CreativeDirectionId,
  DIRECTION_VISUAL_THEMES,
  type LocalSelectedAsset,
  type SimpleRevisionPreset,
  type StudioBriefDraft,
  type StudioProductionResult
} from "@artforge/shared";
import { getDirectionCoverImage } from "../assets/visualAssets.js";
import type { OpticalVisualAnalysis } from "../utils/visualIntelligence.js";
import { IconSparkles } from "./StudioIcons.js";

export type CanvasLayoutStyle = "STUDIO" | "EDITORIAL" | "GRADIENT" | "MINIMAL";

export interface StudioOpticalAdjustments {
  readonly brightness: number;
  readonly contrast: number;
  readonly saturation: number;
  readonly glowIntensity: number;
  readonly layoutStyle: CanvasLayoutStyle;
}

export interface StudioCanvasStageProps {
  readonly asset: LocalSelectedAsset | null;
  readonly referenceAsset: LocalSelectedAsset | null;
  readonly sourceAnalysis: OpticalVisualAnalysis | null;
  readonly referenceAnalysis: OpticalVisualAnalysis | null;
  readonly plan: AutomaticCreativePlan;
  readonly directionId: CreativeDirectionId;
  readonly draft: StudioBriefDraft;
  readonly productionResult: StudioProductionResult | null;
  readonly activeVariationIndex: number;
  readonly onSelectVariationIndex: (idx: number) => void;
  readonly onChangeRevisionPreset: (preset: SimpleRevisionPreset) => void;
  readonly onSelectAccentHex: (hex: string) => void;
  readonly onSaveCreation: () => void;
  readonly savedJustNow: boolean;
}

function getCanvasDimensions(ratio: AspectRatio): {
  readonly width: number;
  readonly height: number;
} {
  switch (ratio) {
    case "16:9":
      return { width: 1280, height: 720 };
    case "9:16":
      return { width: 720, height: 1280 };
    case "4:5":
      return { width: 960, height: 1200 };
    case "2:3":
      return { width: 880, height: 1320 };
    case "1:1":
    default:
      return { width: 1080, height: 1080 };
  }
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const REVISION_ACTIONS: ReadonlyArray<{
  readonly id: SimpleRevisionPreset;
  readonly label: string;
}> = [
  { id: "BALANCED", label: "Equilibrado" },
  { id: "MORE_PRODUCT_FOCUS", label: "Mais foco" },
  { id: "HIGH_CONTRAST", label: "Mais impacto" },
  { id: "CLEAN_MINIMAL", label: "Mais limpo" }
];

const LAYOUT_STYLES: ReadonlyArray<{
  readonly id: CanvasLayoutStyle;
  readonly label: string;
}> = [
  { id: "STUDIO", label: "Estúdio" },
  { id: "EDITORIAL", label: "Editorial" },
  { id: "GRADIENT", label: "Gradiente" },
  { id: "MINIMAL", label: "Minimal" }
];

const CURATED_SWATCHES = ["#C8F94E", "#F59E0B", "#38BDF8", "#F43F5E", "#F8FAFC"];

async function drawStudioCompositionToCanvas(params: {
  readonly canvas: HTMLCanvasElement;
  readonly ratio: AspectRatio;
  readonly angleTag: string;
  readonly asset: LocalSelectedAsset | null;
  readonly directionId: CreativeDirectionId;
  readonly draft: StudioBriefDraft;
  readonly objectiveLabel: string;
  readonly basePrimary: string;
  readonly baseSecondary: string;
  readonly autoAccent: string;
  readonly revision: SimpleRevisionPreset;
  readonly adjustments: StudioOpticalAdjustments;
  readonly showOriginalOnly: boolean;
}) {
  const ctx = params.canvas.getContext("2d");
  if (!ctx) {
    return;
  }

  const { width, height } = getCanvasDimensions(params.ratio);
  params.canvas.width = width;
  params.canvas.height = height;

  if (params.showOriginalOnly && params.asset) {
    ctx.fillStyle = "#0A0C10";
    ctx.fillRect(0, 0, width, height);
    const rawImg = await loadHtmlImage(params.asset.uri);
    if (rawImg) {
      const scale = Math.min(
        (width * 0.9) / rawImg.width,
        (height * 0.9) / rawImg.height
      );
      const dw = rawImg.width * scale;
      const dh = rawImg.height * scale;
      ctx.drawImage(rawImg, (width - dw) / 2, (height - dh) / 2, dw, dh);
    }
    ctx.fillStyle = "rgba(10, 12, 16, 0.78)";
    drawRoundedRect(ctx, 28, 28, 178, 42, 21);
    ctx.fill();
    ctx.fillStyle = "#F8FAFC";
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.textBaseline = "middle";
    ctx.fillText("IMAGEM ORIGINAL", 46, 49);
    return;
  }

  const layout = params.adjustments.layoutStyle;
  const bgGrad = ctx.createLinearGradient(0, 0, width, height);
  if (layout === "MINIMAL") {
    bgGrad.addColorStop(0, "#10131A");
    bgGrad.addColorStop(1, "#090B0F");
  } else if (layout === "EDITORIAL") {
    bgGrad.addColorStop(0, "#14161D");
    bgGrad.addColorStop(0.6, params.basePrimary);
    bgGrad.addColorStop(1, "#090A0D");
  } else {
    bgGrad.addColorStop(0, params.basePrimary);
    bgGrad.addColorStop(0.58, params.baseSecondary);
    bgGrad.addColorStop(1, "#080A0E");
  }
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  if (layout !== "MINIMAL" && params.revision !== "CLEAN_MINIMAL") {
    const bgImg = await loadHtmlImage(getDirectionCoverImage(params.directionId));
    if (bgImg) {
      ctx.save();
      ctx.globalAlpha =
        layout === "GRADIENT"
          ? params.asset
            ? 0.24
            : 0.56
          : params.asset
            ? 0.14
            : 0.48;
      const scale = Math.max(width / bgImg.width, height / bgImg.height);
      const dw = bgImg.width * scale;
      const dh = bgImg.height * scale;
      ctx.drawImage(bgImg, (width - dw) / 2, (height - dh) / 2, dw, dh);
      ctx.restore();
    }
  }

  // Studio rim light glow driven by glowIntensity
  const glowHexAlpha = Math.round(
    Math.max(0, Math.min(100, params.adjustments.glowIntensity)) * 1.15
  )
    .toString(16)
    .padStart(2, "0");
  const keyGlow = ctx.createRadialGradient(
    width * 0.62,
    height * 0.36,
    20,
    width * 0.62,
    height * 0.36,
    Math.max(width, height) * 0.56
  );
  keyGlow.addColorStop(0, `${params.autoAccent}${glowHexAlpha}`);
  keyGlow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = keyGlow;
  ctx.fillRect(0, 0, width, height);

  if (layout === "EDITORIAL") {
    ctx.save();
    ctx.strokeStyle = `${params.autoAccent}44`;
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 32, width - 64, height - 64);
    ctx.restore();
  }

  if (params.asset) {
    const productImg = await loadHtmlImage(params.asset.uri);
    if (productImg) {
      const isLandscape = width > height;
      const sizeBoost =
        params.revision === "MORE_PRODUCT_FOCUS"
          ? 1.14
          : layout === "EDITORIAL"
            ? 0.96
            : 1.0;
      const boxW = (isLandscape ? width * 0.45 : width * 0.72) * sizeBoost;
      const boxH = (isLandscape ? height * 0.7 : height * 0.48) * sizeBoost;
      const centerX = isLandscape ? width * 0.7 : width * 0.5;
      const centerY = isLandscape ? height * 0.49 : height * 0.4;

      const imgScale = Math.min(
        boxW / productImg.width,
        boxH / productImg.height
      );
      const pw = productImg.width * imgScale;
      const ph = productImg.height * imgScale;
      const px = centerX - pw / 2;
      const py = centerY - ph / 2;

      ctx.save();
      const shadowGrad = ctx.createRadialGradient(
        centerX,
        py + ph + 10,
        6,
        centerX,
        py + ph + 10,
        pw * 0.55
      );
      shadowGrad.addColorStop(0, "rgba(0, 0, 0, 0.78)");
      shadowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = shadowGrad;
      ctx.fillRect(centerX - pw * 0.6, py + ph - 18, pw * 1.2, 56);
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, px, py, pw, ph, layout === "EDITORIAL" ? 10 : 20);
      ctx.shadowColor = "rgba(0, 0, 0, 0.58)";
      ctx.shadowBlur = 34;
      ctx.shadowOffsetY = 14;
      ctx.fillStyle = "rgba(14, 17, 23, 0.3)";
      ctx.fill();
      ctx.clip();
      ctx.filter = `brightness(${params.adjustments.brightness}%) contrast(${params.adjustments.contrast}%) saturate(${params.adjustments.saturation}%)`;
      ctx.drawImage(productImg, px, py, pw, ph);
      ctx.filter = "none";
      ctx.restore();

      ctx.save();
      drawRoundedRect(ctx, px, py, pw, ph, layout === "EDITORIAL" ? 10 : 20);
      ctx.strokeStyle = `${params.autoAccent}77`;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  const scrimAlpha = params.revision === "HIGH_CONTRAST" ? 0.94 : 0.85;
  const textScrim = ctx.createLinearGradient(0, height * 0.38, 0, height);
  textScrim.addColorStop(0, "rgba(7, 9, 13, 0)");
  textScrim.addColorStop(1, `rgba(7, 9, 13, ${scrimAlpha})`);
  ctx.fillStyle = textScrim;
  ctx.fillRect(0, 0, width, height);

  const pad = Math.round(Math.min(width, height) * 0.065);
  const isWide = width > height;
  const maxTextWidth = isWide ? width * 0.44 : width - pad * 2;

  const badgeText = params.angleTag.toUpperCase();
  ctx.save();
  ctx.font = `700 ${Math.round(Math.min(width, height) * 0.019)}px "Plus Jakarta Sans", sans-serif`;
  const badgeW = ctx.measureText(badgeText).width + 26;
  const badgeH = Math.round(Math.min(width, height) * 0.042);
  const badgeX = pad;
  const badgeY = isWide ? pad : height * 0.69;

  drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
  ctx.fillStyle = params.autoAccent;
  ctx.fill();
  ctx.fillStyle = "#0A0E05";
  ctx.textBaseline = "middle";
  ctx.fillText(badgeText, badgeX + 13, badgeY + badgeH / 2 + 1);
  ctx.restore();

  const headlineSource =
    params.draft.productOrBrandName.trim() ||
    params.draft.userIntentPrompt?.trim().slice(0, 42) ||
    params.objectiveLabel;
  const commercialOffer = params.draft.offerOrHeadlineHint.trim() || "";

  ctx.save();
  const titleSize = Math.round(Math.min(width, height) * 0.052);
  ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
  const words = headlineSource.split(/\s+/);
  const lines: string[] = [];
  let currentLine = "";
  for (const word of words) {
    const test = currentLine ? `${currentLine} ${word}` : word;
    if (ctx.measureText(test).width > maxTextWidth && currentLine) {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = test;
    }
  }
  if (currentLine) {
    lines.push(currentLine);
  }

  const displayLines = lines.slice(0, 2);
  const subSize = Math.round(Math.min(width, height) * 0.025);
  const bottomAnchor = height - pad;

  if (commercialOffer) {
    ctx.font = `600 ${subSize}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillStyle = "#E5EAF2";
    ctx.textBaseline = "bottom";
    ctx.fillText(commercialOffer.slice(0, 68), pad, bottomAnchor);
  }

  ctx.font = `800 ${titleSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillStyle = "#FFFFFF";
  const titleBaseline = commercialOffer
    ? bottomAnchor - subSize - 14
    : bottomAnchor;
  [...displayLines].reverse().forEach((line, idx) => {
    ctx.fillText(line, pad, titleBaseline - idx * (titleSize * 1.1));
  });
  ctx.restore();
}

export function StudioCanvasStage(props: StudioCanvasStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [packStatus, setPackStatus] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(true);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [adjustments, setAdjustments] = useState<StudioOpticalAdjustments>({
    brightness: 104,
    contrast: 108,
    saturation: 108,
    glowIntensity: 48,
    layoutStyle: "STUDIO"
  });

  useEffect(() => {
    if (props.productionResult) {
      setAdjustments(props.productionResult.recommendedEnhancement);
    }
  }, [props.productionResult]);

  const activeVariation =
    props.plan.variations[props.activeVariationIndex] ??
    props.plan.variations[0]!;
  const activeRatio: AspectRatio = activeVariation.aspectRatio;
  const theme = DIRECTION_VISUAL_THEMES[props.directionId];
  const revision: SimpleRevisionPreset =
    props.draft.revisionPreset ?? "BALANCED";

  const autoAccent =
    props.draft.paletteOverridesHex[0] ??
    props.productionResult?.recommendedPalette.accentHex ??
    props.referenceAnalysis?.accentHex ??
    props.sourceAnalysis?.accentHex ??
    "#C8F94E";

  const basePrimary =
    revision === "CLEAN_MINIMAL"
      ? "#0E1117"
      : (props.productionResult?.recommendedPalette.backgroundPrimaryHex ??
        props.referenceAnalysis?.dominantHex ??
        theme.primaryHex);
  const baseSecondary =
    revision === "HIGH_CONTRAST"
      ? "#07090C"
      : (props.productionResult?.recommendedPalette.backgroundSecondaryHex ??
        props.referenceAnalysis?.secondaryHex ??
        theme.secondaryHex);

  const availableSwatches = Array.from(
    new Set(
      [
        props.sourceAnalysis?.accentHex,
        props.referenceAnalysis?.accentHex,
        props.productionResult?.recommendedPalette.accentHex,
        ...CURATED_SWATCHES
      ].filter((v): v is string => Boolean(v && /^#[0-9A-Fa-f]{6}$/.test(v)))
    )
  ).slice(0, 6);

  useEffect(() => {
    setRevealing(true);
    setCompareOriginal(false);
    const timer = window.setTimeout(() => setRevealing(false), 320);
    return () => window.clearTimeout(timer);
  }, [props.plan.objective.id, props.asset?.uri]);

  const renderComposition = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    await drawStudioCompositionToCanvas({
      canvas,
      ratio: activeRatio,
      angleTag: activeVariation.angleTag,
      asset: props.asset,
      directionId: props.directionId,
      draft: props.draft,
      objectiveLabel: props.plan.objective.label,
      basePrimary,
      baseSecondary,
      autoAccent,
      revision,
      adjustments,
      showOriginalOnly: compareOriginal
    });
  }, [
    activeRatio,
    activeVariation.angleTag,
    adjustments,
    autoAccent,
    basePrimary,
    baseSecondary,
    compareOriginal,
    props.asset,
    props.directionId,
    props.draft,
    props.plan.objective.label,
    revision
  ]);

  useEffect(() => {
    void renderComposition();
  }, [renderComposition]);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    setExporting(true);
    setPackStatus(null);
    try {
      const dataUrl = canvas.toDataURL("image/png");
      const slug = (props.draft.productOrBrandName.trim() || "artforge")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const link = document.createElement("a");
      link.download = `${slug || "artforge"}-${activeVariation.label.toLowerCase()}.png`;
      link.href = dataUrl;
      link.click();
      setPackStatus(`Exportado: ${activeVariation.label} (${activeRatio})`);
    } finally {
      setExporting(false);
    }
  };

  const handleDownloadCampaignPack = async () => {
    setExporting(true);
    setPackStatus(null);
    try {
      const offscreen = document.createElement("canvas");
      const slug = (props.draft.productOrBrandName.trim() || "artforge")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");

      for (const variation of props.plan.variations) {
        await drawStudioCompositionToCanvas({
          canvas: offscreen,
          ratio: variation.aspectRatio,
          angleTag: variation.angleTag,
          asset: props.asset,
          directionId: props.directionId,
          draft: props.draft,
          objectiveLabel: props.plan.objective.label,
          basePrimary,
          baseSecondary,
          autoAccent,
          revision,
          adjustments,
          showOriginalOnly: false
        });
        const link = document.createElement("a");
        link.download = `${slug || "artforge"}-${variation.label.toLowerCase()}-${variation.aspectRatio.replace(":", "x")}.png`;
        link.href = offscreen.toDataURL("image/png");
        link.click();
      }
      setPackStatus(
        `Pack completo exportado (${props.plan.variations.length} formatos).`
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="composer-stage-wrap">
      <div className="result-stage-top">
        <div className="chip-row">
          {props.plan.variations.map((v, idx) => (
            <button
              key={v.id}
              type="button"
              className={`choice-chip ${
                idx === props.activeVariationIndex ? "selected" : ""
              }`}
              onClick={() => props.onSelectVariationIndex(idx)}
            >
              {v.label} ({v.aspectRatio})
            </button>
          ))}
        </div>

        <div className="chip-row">
          {REVISION_ACTIONS.map((rev) => (
            <button
              key={rev.id}
              type="button"
              className={`btn-ghost-sm ${revision === rev.id ? "selected-rev" : ""}`}
              onClick={() => props.onChangeRevisionPreset(rev.id)}
            >
              {rev.label}
            </button>
          ))}
          {props.asset && (
            <button
              type="button"
              className={`btn-ghost-sm ${compareOriginal ? "selected-rev" : ""}`}
              onClick={() => setCompareOriginal((v) => !v)}
            >
              {compareOriginal ? "Ver Resultado" : "Comparar Original"}
            </button>
          )}
        </div>
      </div>

      <div
        className={`composer-canvas-frame hero-result-frame ${
          revealing ? "is-revealing" : ""
        }`}
      >
        <canvas
          ref={canvasRef}
          data-testid="studio-static-canvas"
          className="composer-canvas hero-result-canvas"
        />
        {revealing && (
          <div className="magic-reveal-overlay" aria-hidden="true">
            <IconSparkles className="section-icon-lime" />
            <span>A preparar...</span>
          </div>
        )}
      </div>

      <div className="studio-polish-toolbar">
        <div className="polish-group">
          <span className="polish-label">Estilo</span>
          <div className="chip-row">
            {LAYOUT_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                className={`btn-ghost-xs ${
                  adjustments.layoutStyle === st.id ? "selected-rev" : ""
                }`}
                onClick={() =>
                  setAdjustments((prev) => ({ ...prev, layoutStyle: st.id }))
                }
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        <div className="polish-group">
          <span className="polish-label">Destaque</span>
          <div className="swatch-row">
            {availableSwatches.map((hex) => (
              <button
                key={hex}
                type="button"
                className={`color-swatch-btn ${
                  autoAccent.toUpperCase() === hex.toUpperCase() ? "active" : ""
                }`}
                style={{ backgroundColor: hex }}
                aria-label={`Cor de destaque ${hex}`}
                title={hex}
                onClick={() => props.onSelectAccentHex(hex)}
              />
            ))}
          </div>
        </div>

        <div className="polish-sliders-grid">
          <label className="polish-slider-item">
            <span>Luz {adjustments.brightness}%</span>
            <input
              type="range"
              min={85}
              max={125}
              value={adjustments.brightness}
              onChange={(e) =>
                setAdjustments((prev) => ({
                  ...prev,
                  brightness: Number(e.target.value)
                }))
              }
            />
          </label>
          <label className="polish-slider-item">
            <span>Contraste {adjustments.contrast}%</span>
            <input
              type="range"
              min={90}
              max={130}
              value={adjustments.contrast}
              onChange={(e) =>
                setAdjustments((prev) => ({
                  ...prev,
                  contrast: Number(e.target.value)
                }))
              }
            />
          </label>
          <label className="polish-slider-item">
            <span>Cor {adjustments.saturation}%</span>
            <input
              type="range"
              min={75}
              max={135}
              value={adjustments.saturation}
              onChange={(e) =>
                setAdjustments((prev) => ({
                  ...prev,
                  saturation: Number(e.target.value)
                }))
              }
            />
          </label>
          <label className="polish-slider-item">
            <span>Brilho {adjustments.glowIntensity}%</span>
            <input
              type="range"
              min={0}
              max={95}
              value={adjustments.glowIntensity}
              onChange={(e) =>
                setAdjustments((prev) => ({
                  ...prev,
                  glowIntensity: Number(e.target.value)
                }))
              }
            />
          </label>
        </div>
      </div>

      {packStatus && (
        <div className="inline-validation-msg" role="status">
          {packStatus}
        </div>
      )}

      <div className="result-actions-bar">
        <button
          type="button"
          className="btn-lime-cta"
          onClick={handleDownloadPng}
          disabled={exporting}
        >
          <IconSparkles className="cta-sparkle" />
          <span>{exporting ? "A exportar..." : "Descarregar PNG"}</span>
        </button>

        {props.plan.objective.producesCampaignVariations && (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void handleDownloadCampaignPack()}
            disabled={exporting}
          >
            Descarregar Pack ({props.plan.variations.length} formatos)
          </button>
        )}

        <button
          type="button"
          className="btn-secondary"
          onClick={props.onSaveCreation}
        >
          {props.savedJustNow ? "Guardado ✓" : "Guardar"}
        </button>
      </div>
    </div>
  );
}
