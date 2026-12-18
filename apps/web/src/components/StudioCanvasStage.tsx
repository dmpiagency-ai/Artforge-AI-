import { useCallback, useEffect, useRef, useState } from "react";
import {
  type AspectRatio,
  type AutomaticCreativePlan,
  type CreativeDirectionId,
  DIRECTION_VISUAL_THEMES,
  type LocalSelectedAsset,
  type SimpleRevisionPreset,
  type StudioBriefDraft
} from "@artforge/shared";
import { getDirectionCoverImage } from "../assets/visualAssets.js";
import type { OpticalVisualAnalysis } from "../utils/visualIntelligence.js";
import { IconSparkles } from "./StudioIcons.js";

export interface StudioCanvasStageProps {
  readonly asset: LocalSelectedAsset | null;
  readonly referenceAsset: LocalSelectedAsset | null;
  readonly sourceAnalysis: OpticalVisualAnalysis | null;
  readonly referenceAnalysis: OpticalVisualAnalysis | null;
  readonly plan: AutomaticCreativePlan;
  readonly directionId: CreativeDirectionId;
  readonly draft: StudioBriefDraft;
  readonly activeVariationIndex: number;
  readonly onSelectVariationIndex: (idx: number) => void;
  readonly onChangeRevisionPreset: (preset: SimpleRevisionPreset) => void;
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

export function StudioCanvasStage(props: StudioCanvasStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [revealing, setRevealing] = useState(true);

  const activeVariation =
    props.plan.variations[props.activeVariationIndex] ??
    props.plan.variations[0]!;
  const activeRatio: AspectRatio = activeVariation.aspectRatio;
  const theme = DIRECTION_VISUAL_THEMES[props.directionId];
  const revision: SimpleRevisionPreset =
    props.draft.revisionPreset ?? "BALANCED";

  const autoAccent =
    props.draft.paletteOverridesHex[0] ??
    props.referenceAnalysis?.accentHex ??
    props.sourceAnalysis?.accentHex ??
    "#C8F94E";

  const basePrimary =
    revision === "CLEAN_MINIMAL"
      ? "#0E1117"
      : (props.referenceAnalysis?.dominantHex ?? theme.primaryHex);
  const baseSecondary =
    revision === "HIGH_CONTRAST"
      ? "#07090C"
      : (props.referenceAnalysis?.secondaryHex ?? theme.secondaryHex);

  // Brief subtle reveal transition when objective or main image changes
  useEffect(() => {
    setRevealing(true);
    const timer = window.setTimeout(() => setRevealing(false), 380);
    return () => window.clearTimeout(timer);
  }, [props.plan.objective.id, props.asset?.uri]);

  const renderComposition = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const { width, height } = getCanvasDimensions(activeRatio);
    canvas.width = width;
    canvas.height = height;

    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, basePrimary);
    bgGrad.addColorStop(0.58, baseSecondary);
    bgGrad.addColorStop(1, "#080A0E");
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    if (revision !== "CLEAN_MINIMAL") {
      const bgImg = await loadHtmlImage(
        getDirectionCoverImage(props.directionId)
      );
      if (bgImg) {
        ctx.save();
        ctx.globalAlpha = props.asset ? 0.16 : 0.52;
        const scale = Math.max(width / bgImg.width, height / bgImg.height);
        const dw = bgImg.width * scale;
        const dh = bgImg.height * scale;
        ctx.drawImage(bgImg, (width - dw) / 2, (height - dh) / 2, dw, dh);
        ctx.restore();
      }
    }

    const glowIntensity = revision === "HIGH_CONTRAST" ? "55" : "3A";
    const keyGlow = ctx.createRadialGradient(
      width * 0.62,
      height * 0.36,
      20,
      width * 0.62,
      height * 0.36,
      Math.max(width, height) * 0.56
    );
    keyGlow.addColorStop(0, `${autoAccent}${glowIntensity}`);
    keyGlow.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = keyGlow;
    ctx.fillRect(0, 0, width, height);

    if (props.asset) {
      const productImg = await loadHtmlImage(props.asset.uri);
      if (productImg) {
        const isLandscape = width > height;
        const sizeBoost = revision === "MORE_PRODUCT_FOCUS" ? 1.14 : 1.0;
        const boxW = (isLandscape ? width * 0.45 : width * 0.7) * sizeBoost;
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
        shadowGrad.addColorStop(0, "rgba(0, 0, 0, 0.76)");
        shadowGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = shadowGrad;
        ctx.fillRect(centerX - pw * 0.6, py + ph - 18, pw * 1.2, 56);
        ctx.restore();

        ctx.save();
        drawRoundedRect(ctx, px, py, pw, ph, 20);
        ctx.shadowColor = "rgba(0, 0, 0, 0.58)";
        ctx.shadowBlur = 34;
        ctx.shadowOffsetY = 14;
        ctx.fillStyle = "rgba(14, 17, 23, 0.3)";
        ctx.fill();
        ctx.clip();
        ctx.drawImage(productImg, px, py, pw, ph);
        ctx.restore();

        ctx.save();
        drawRoundedRect(ctx, px, py, pw, ph, 20);
        ctx.strokeStyle = `${autoAccent}77`;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }

    const scrimAlpha = revision === "HIGH_CONTRAST" ? 0.94 : 0.85;
    const textScrim = ctx.createLinearGradient(0, height * 0.38, 0, height);
    textScrim.addColorStop(0, "rgba(7, 9, 13, 0)");
    textScrim.addColorStop(1, `rgba(7, 9, 13, ${scrimAlpha})`);
    ctx.fillStyle = textScrim;
    ctx.fillRect(0, 0, width, height);

    const pad = Math.round(Math.min(width, height) * 0.065);
    const isWide = width > height;
    const maxTextWidth = isWide ? width * 0.44 : width - pad * 2;

    const badgeText = activeVariation.angleTag.toUpperCase();
    ctx.save();
    ctx.font = `700 ${Math.round(Math.min(width, height) * 0.019)}px "Plus Jakarta Sans", sans-serif`;
    const badgeW = ctx.measureText(badgeText).width + 26;
    const badgeH = Math.round(Math.min(width, height) * 0.042);
    const badgeX = pad;
    const badgeY = isWide ? pad : height * 0.69;

    drawRoundedRect(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2);
    ctx.fillStyle = "#C8F94E";
    ctx.fill();
    ctx.fillStyle = "#0A0E05";
    ctx.textBaseline = "middle";
    ctx.fillText(badgeText, badgeX + 13, badgeY + badgeH / 2 + 1);
    ctx.restore();

    const headlineSource =
      props.draft.productOrBrandName.trim() ||
      props.draft.userIntentPrompt?.trim().slice(0, 42) ||
      props.plan.objective.label;
    const commercialOffer =
      props.draft.offerOrHeadlineHint.trim() || "";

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
    displayLines.reverse().forEach((line, idx) => {
      ctx.fillText(line, pad, titleBaseline - idx * (titleSize * 1.1));
    });
    ctx.restore();
  }, [
    activeRatio,
    activeVariation.angleTag,
    autoAccent,
    basePrimary,
    baseSecondary,
    props.asset,
    props.directionId,
    props.draft.offerOrHeadlineHint,
    props.draft.productOrBrandName,
    props.draft.userIntentPrompt,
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
    try {
      const dataUrl = canvas.toDataURL("image/png");
      const slug = (
        props.draft.productOrBrandName.trim() || "artforge"
      )
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
      const link = document.createElement("a");
      link.download = `${slug || "artforge"}-${activeVariation.label.toLowerCase()}.png`;
      link.href = dataUrl;
      link.click();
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
              {v.label}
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
        </div>
      </div>

      <div className={`composer-canvas-frame hero-result-frame ${revealing ? "is-revealing" : ""}`}>
        <canvas ref={canvasRef} className="composer-canvas hero-result-canvas" />
        {revealing && (
          <div className="magic-reveal-overlay" aria-hidden="true">
            <IconSparkles className="section-icon-lime" />
            <span>A preparar...</span>
          </div>
        )}
      </div>

      <div className="result-actions-bar">
        <button
          type="button"
          className="btn-lime-cta"
          onClick={handleDownloadPng}
          disabled={exporting}
        >
          <IconSparkles className="cta-sparkle" />
          <span>{exporting ? "A transferir..." : "Descarregar imagem"}</span>
        </button>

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
