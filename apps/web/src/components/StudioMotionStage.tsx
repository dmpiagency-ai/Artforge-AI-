import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type AspectRatio,
  type AutomaticCreativePlan,
  type CreativeDirectionId,
  DIRECTION_VISUAL_THEMES,
  type LocalSelectedAsset,
  type StudioBriefDraft,
  type StudioMotionScenePlan,
  type StudioProductionResult
} from "@artforge/shared";
import { getDirectionCoverImage } from "../assets/visualAssets.js";
import type { OpticalVisualAnalysis } from "../utils/visualIntelligence.js";
import { IconSparkles } from "./StudioIcons.js";

export type MotionStylePreset = "CINEMATIC_ZOOM" | "STUDIO_LIGHT" | "DYNAMIC_PULSE";

export interface StudioMotionStageProps {
  readonly asset: LocalSelectedAsset | null;
  readonly sourceAnalysis: OpticalVisualAnalysis | null;
  readonly referenceAnalysis: OpticalVisualAnalysis | null;
  readonly plan: AutomaticCreativePlan;
  readonly directionId: CreativeDirectionId;
  readonly draft: StudioBriefDraft;
  readonly productionResult: StudioProductionResult | null;
  readonly onSaveCreation: () => void;
  readonly savedJustNow: boolean;
}

const MOTION_FORMATS: ReadonlyArray<{
  readonly ratio: AspectRatio;
  readonly label: string;
  readonly width: number;
  readonly height: number;
}> = [
  { ratio: "9:16", label: "Reels 9:16", width: 540, height: 960 },
  { ratio: "16:9", label: "Cinema 16:9", width: 960, height: 540 },
  { ratio: "1:1", label: "Feed 1:1", width: 720, height: 720 }
];

const MOTION_STYLES: ReadonlyArray<{
  readonly id: MotionStylePreset;
  readonly label: string;
}> = [
  { id: "CINEMATIC_ZOOM", label: "Zoom Cinemático" },
  { id: "STUDIO_LIGHT", label: "Luz de Estúdio" },
  { id: "DYNAMIC_PULSE", label: "Pulso Dinâmico" }
];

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

function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function buildFallbackScenes(
  plan: AutomaticCreativePlan,
  draft: StudioBriefDraft
): StudioMotionScenePlan[] {
  const brand = draft.productOrBrandName.trim() || plan.objective.label;
  const offer =
    draft.offerOrHeadlineHint.trim() || "Apresentação visual pronta a publicar";
  const moves: ReadonlyArray<StudioMotionScenePlan["cameraMove"]> = [
    "LIGHT_SWEEP",
    "ZOOM_IN",
    "PAN_RIGHT",
    "HERO_LOCK"
  ];
  return plan.motionStoryboardBeats.map((beat, idx) => ({
    step: beat.step,
    title: beat.title,
    timing: beat.timing,
    durationSeconds: 2.5,
    cameraMove: moves[idx % moves.length]!,
    action: beat.action,
    captionText: idx === 0 ? brand : idx === 2 ? offer : beat.title
  }));
}

export function StudioMotionStage(props: StudioMotionStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedProductRef = useRef<HTMLImageElement | null>(null);
  const loadedBgRef = useRef<HTMLImageElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameTsRef = useRef<number>(0);

  const [formatRatio, setFormatRatio] = useState<AspectRatio>(
    props.plan.objective.id === "CREATE_VIDEO" ? "16:9" : "9:16"
  );
  const [motionStyle, setMotionStyle] =
    useState<MotionStylePreset>("CINEMATIC_ZOOM");
  const [isPlaying, setIsPlaying] = useState<boolean>(() => {
    if (typeof window === "undefined") {
      return false;
    }
    return !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  });
  const [elapsedSec, setElapsedSec] = useState(0);
  const [recording, setRecording] = useState(false);
  const [exportNote, setExportNote] = useState<string | null>(null);

  const baseScenes = useMemo<StudioMotionScenePlan[]>(() => {
    if (
      props.productionResult &&
      props.productionResult.motionScenes.length > 0
    ) {
      return props.productionResult.motionScenes;
    }
    return buildFallbackScenes(props.plan, props.draft);
  }, [props.draft, props.plan, props.productionResult]);

  const [scenes, setScenes] = useState<StudioMotionScenePlan[]>(baseScenes);

  useEffect(() => {
    setScenes(baseScenes);
    setElapsedSec(0);
  }, [baseScenes]);

  const totalDuration = useMemo(
    () =>
      Math.max(
        2,
        scenes.reduce((acc, s) => acc + s.durationSeconds, 0)
      ),
    [scenes]
  );

  const activeFormat =
    MOTION_FORMATS.find((f) => f.ratio === formatRatio) ?? MOTION_FORMATS[0]!;
  const theme = DIRECTION_VISUAL_THEMES[props.directionId];

  const primaryHex =
    props.productionResult?.recommendedPalette.backgroundPrimaryHex ??
    props.referenceAnalysis?.dominantHex ??
    theme.primaryHex;
  const secondaryHex =
    props.productionResult?.recommendedPalette.backgroundSecondaryHex ??
    props.referenceAnalysis?.secondaryHex ??
    theme.secondaryHex;
  const accentHex =
    props.draft.paletteOverridesHex[0] ??
    props.productionResult?.recommendedPalette.accentHex ??
    props.referenceAnalysis?.accentHex ??
    props.sourceAnalysis?.accentHex ??
    "#C8F94E";

  useEffect(() => {
    let cancelled = false;
    if (!props.asset) {
      loadedProductRef.current = null;
      return;
    }
    void loadHtmlImage(props.asset.uri).then((img) => {
      if (!cancelled) {
        loadedProductRef.current = img;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [props.asset]);

  useEffect(() => {
    let cancelled = false;
    void loadHtmlImage(getDirectionCoverImage(props.directionId)).then(
      (img) => {
        if (!cancelled) {
          loadedBgRef.current = img;
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [props.directionId]);

  const activeSceneInfo = useMemo(() => {
    let cursor = 0;
    for (let i = 0; i < scenes.length; i++) {
      const s = scenes[i]!;
      const end = cursor + s.durationSeconds;
      if (elapsedSec <= end || i === scenes.length - 1) {
        const localProgress =
          s.durationSeconds > 0
            ? Math.max(0, Math.min(1, (elapsedSec - cursor) / s.durationSeconds))
            : 0;
        return { scene: s, index: i, localProgress, sceneStart: cursor };
      }
      cursor = end;
    }
    const fallback = scenes[0];
    return {
      scene: fallback,
      index: 0,
      localProgress: 0,
      sceneStart: 0
    };
  }, [elapsedSec, scenes]);

  const drawFrame = useCallback(
    (timeSec: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        return;
      }
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        return;
      }

      const { width, height } = activeFormat;
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }

      const normT = (timeSec % totalDuration) / totalDuration;
      let cursor = 0;
      let curScene = scenes[0];
      let sceneProgress = 0;
      let sceneIndex = 0;
      for (let i = 0; i < scenes.length; i++) {
        const s = scenes[i]!;
        const end = cursor + s.durationSeconds;
        if (timeSec <= end || i === scenes.length - 1) {
          curScene = s;
          sceneIndex = i;
          sceneProgress =
            s.durationSeconds > 0
              ? Math.max(0, Math.min(1, (timeSec - cursor) / s.durationSeconds))
              : 0;
          break;
        }
        cursor = end;
      }

      const bgGrad = ctx.createLinearGradient(0, 0, width, height);
      bgGrad.addColorStop(0, primaryHex);
      bgGrad.addColorStop(0.55, secondaryHex);
      bgGrad.addColorStop(1, "#06080B");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      const bgImg = loadedBgRef.current;
      if (bgImg) {
        ctx.save();
        ctx.globalAlpha = props.asset ? 0.18 : 0.48;
        const bgZoom = 1.04 + 0.06 * Math.sin(normT * Math.PI * 2);
        const scale =
          Math.max(width / bgImg.width, height / bgImg.height) * bgZoom;
        const dw = bgImg.width * scale;
        const dh = bgImg.height * scale;
        ctx.drawImage(bgImg, (width - dw) / 2, (height - dh) / 2, dw, dh);
        ctx.restore();
      }

      // Dynamic studio light sweep
      const sweepX =
        motionStyle === "STUDIO_LIGHT"
          ? width * (0.15 + 0.7 * Math.sin(normT * Math.PI))
          : width * (0.55 + 0.2 * Math.cos(normT * Math.PI * 2));
      const sweepY = height * (0.34 + 0.1 * Math.sin(normT * Math.PI * 2));
      const glow = ctx.createRadialGradient(
        sweepX,
        sweepY,
        16,
        sweepX,
        sweepY,
        Math.max(width, height) * 0.62
      );
      glow.addColorStop(0, `${accentHex}58`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Animated Product / Artwork Frame
      const prodImg = loadedProductRef.current;
      const isWide = width > height;
      const move = curScene?.cameraMove ?? "ZOOM_IN";
      let zoomFactor = 1.0;
      let offsetX = 0;
      let offsetY = 0;

      if (motionStyle === "DYNAMIC_PULSE") {
        zoomFactor = 1.0 + 0.065 * Math.sin(normT * Math.PI * 4);
        offsetY = Math.sin(normT * Math.PI * 4) * -10;
      } else if (move === "ZOOM_IN") {
        zoomFactor = 0.96 + 0.12 * easeOutCubic(sceneProgress);
      } else if (move === "PAN_RIGHT") {
        zoomFactor = 1.04;
        offsetX = (sceneProgress - 0.5) * 32;
      } else if (move === "LIGHT_SWEEP") {
        zoomFactor = 0.98 + 0.05 * easeOutCubic(sceneProgress);
        offsetY = (1 - easeOutCubic(sceneProgress)) * 16;
      } else {
        zoomFactor = 1.03;
      }

      if (prodImg) {
        const boxW = (isWide ? width * 0.44 : width * 0.72) * zoomFactor;
        const boxH = (isWide ? height * 0.68 : height * 0.46) * zoomFactor;
        const centerX = (isWide ? width * 0.69 : width * 0.5) + offsetX;
        const centerY = (isWide ? height * 0.48 : height * 0.39) + offsetY;
        const imgScale = Math.min(boxW / prodImg.width, boxH / prodImg.height);
        const pw = prodImg.width * imgScale;
        const ph = prodImg.height * imgScale;
        const px = centerX - pw / 2;
        const py = centerY - ph / 2;

        ctx.save();
        drawRoundedRect(ctx, px, py, pw, ph, 18);
        ctx.shadowColor = "rgba(0,0,0,0.62)";
        ctx.shadowBlur = 32;
        ctx.shadowOffsetY = 14;
        ctx.fillStyle = "rgba(12, 15, 22, 0.35)";
        ctx.fill();
        ctx.clip();
        ctx.drawImage(prodImg, px, py, pw, ph);

        // Moving specular sheen across the artwork
        const sheenPos = -pw + (pw * 2.4) * ((timeSec * 0.45) % 1);
        const sheen = ctx.createLinearGradient(
          px + sheenPos,
          py,
          px + sheenPos + pw * 0.35,
          py + ph
        );
        sheen.addColorStop(0, "rgba(255,255,255,0)");
        sheen.addColorStop(0.5, "rgba(255,255,255,0.16)");
        sheen.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = sheen;
        ctx.fillRect(px, py, pw, ph);
        ctx.restore();

        ctx.save();
        drawRoundedRect(ctx, px, py, pw, ph, 18);
        ctx.strokeStyle = `${accentHex}88`;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      // Contrast scrim for legible typography
      const scrim = ctx.createLinearGradient(0, height * 0.45, 0, height);
      scrim.addColorStop(0, "rgba(6, 8, 12, 0)");
      scrim.addColorStop(1, "rgba(6, 8, 12, 0.92)");
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, width, height);

      // Animated Typography Reveal
      const pad = Math.round(Math.min(width, height) * 0.065);
      const enter = easeOutCubic(Math.min(1, sceneProgress * 2.4));
      const slideY = (1 - enter) * 18;

      ctx.save();
      ctx.globalAlpha = enter;

      const badgeLabel = `${String(sceneIndex + 1).padStart(2, "0")} · ${(curScene?.title ?? "Cena").toUpperCase()}`;
      const badgeFontSize = Math.round(Math.min(width, height) * 0.024);
      ctx.font = `700 ${badgeFontSize}px "Plus Jakarta Sans", sans-serif`;
      const badgeW = ctx.measureText(badgeLabel).width + 24;
      const badgeH = Math.round(Math.min(width, height) * 0.048);
      const badgeY = (isWide ? pad : height * 0.67) + slideY;

      drawRoundedRect(ctx, pad, badgeY, badgeW, badgeH, badgeH / 2);
      ctx.fillStyle = accentHex;
      ctx.fill();
      ctx.fillStyle = "#0A0E05";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeLabel, pad + 12, badgeY + badgeH / 2 + 1);

      const brandTitle =
        props.draft.productOrBrandName.trim() || props.plan.objective.label;
      const rawCaption = curScene?.captionText?.trim() || "";
      const captionCandidate =
        rawCaption &&
        rawCaption.toLowerCase() !== brandTitle.toLowerCase()
          ? rawCaption
          : props.draft.offerOrHeadlineHint.trim() ||
            curScene?.action ||
            "";
      const captionLine =
        captionCandidate.length <= 62
          ? captionCandidate
          : captionCandidate.slice(0, 62).replace(/\s+\S*$/, "");

      const headlineSize = Math.round(Math.min(width, height) * 0.058);
      const subSize = Math.round(Math.min(width, height) * 0.028);
      const bottomY = height - pad - 12 + slideY;

      ctx.font = `600 ${subSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = "#E2E8F0";
      ctx.textBaseline = "bottom";
      ctx.fillText(captionLine, pad, bottomY);

      ctx.font = `800 ${headlineSize}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(brandTitle.slice(0, 34), pad, bottomY - subSize - 12);
      ctx.restore();

      // Subtle timeline progress bar along bottom edge
      ctx.fillStyle = "rgba(255,255,255,0.14)";
      ctx.fillRect(0, height - 4, width, 4);
      ctx.fillStyle = accentHex;
      ctx.fillRect(0, height - 4, width * normT, 4);
    },
    [
      accentHex,
      activeFormat,
      motionStyle,
      primaryHex,
      props.asset,
      props.draft.offerOrHeadlineHint,
      props.draft.productOrBrandName,
      props.plan.objective.label,
      scenes,
      secondaryHex,
      totalDuration
    ]
  );

  useEffect(() => {
    drawFrame(elapsedSec);
  }, [drawFrame, elapsedSec]);

  useEffect(() => {
    if (!isPlaying) {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return;
    }

    lastFrameTsRef.current = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - lastFrameTsRef.current) / 1000);
      lastFrameTsRef.current = now;
      setElapsedSec((prev) => {
        const next = prev + dt;
        return next >= totalDuration ? next % totalDuration : next;
      });
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPlaying, totalDuration]);

  const handleDownloadKeyframe = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const slug = (props.draft.productOrBrandName.trim() || "artforge-motion")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    const link = document.createElement("a");
    link.download = `${slug || "artforge"}-cena-${activeSceneInfo.index + 1}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
    setExportNote("Fotograma PNG exportado.");
  };

  const handleExportVideo = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const supportsRecorder =
      typeof window !== "undefined" &&
      typeof MediaRecorder !== "undefined" &&
      typeof canvas.captureStream === "function";

    if (!supportsRecorder) {
      handleDownloadKeyframe();
      setExportNote(
        "Gravação WebM indisponível neste navegador — fotograma PNG exportado."
      );
      return;
    }

    setExportNote("A gravar sequência de vídeo...");
    setRecording(true);
    setElapsedSec(0);
    setIsPlaying(true);

    try {
      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : "video/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      const chunks: BlobPart[] = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) {
          chunks.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        const slug = (props.draft.productOrBrandName.trim() || "artforge-video")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "");
        const link = document.createElement("a");
        link.download = `${slug || "artforge"}-${formatRatio.replace(":", "x")}.webm`;
        link.href = url;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 4000);
        setRecording(false);
        setExportNote("Vídeo WebM exportado com sucesso.");
      };

      recorder.start();
      const recordMs = Math.min(Math.round(totalDuration * 1000), 11000);
      window.setTimeout(() => {
        if (recorder.state !== "inactive") {
          recorder.stop();
        }
      }, recordMs);
    } catch {
      setRecording(false);
      handleDownloadKeyframe();
      setExportNote("Fotograma PNG exportado.");
    }
  };

  const handleUpdateScene = (
    idx: number,
    patch: Partial<Pick<StudioMotionScenePlan, "title" | "captionText">>
  ) => {
    setScenes((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    );
  };

  const jumpToScene = (idx: number) => {
    let start = 0;
    for (let i = 0; i < idx; i++) {
      start += scenes[i]?.durationSeconds ?? 2.5;
    }
    setElapsedSec(start + 0.05);
  };

  return (
    <div className="composer-stage-wrap">
      <div className="result-stage-top">
        <div className="chip-row">
          {MOTION_FORMATS.map((fmt) => (
            <button
              key={fmt.ratio}
              type="button"
              className={`choice-chip ${formatRatio === fmt.ratio ? "selected" : ""}`}
              onClick={() => setFormatRatio(fmt.ratio)}
            >
              {fmt.label}
            </button>
          ))}
        </div>

        <div className="chip-row">
          {MOTION_STYLES.map((st) => (
            <button
              key={st.id}
              type="button"
              className={`btn-ghost-sm ${motionStyle === st.id ? "selected-rev" : ""}`}
              onClick={() => setMotionStyle(st.id)}
            >
              {st.label}
            </button>
          ))}
        </div>
      </div>

      <div className="composer-canvas-frame hero-result-frame">
        <canvas
          ref={canvasRef}
          data-testid="studio-motion-canvas"
          className="composer-canvas hero-result-canvas"
        />
      </div>

      <div className="motion-transport-bar">
        <div className="btn-row">
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setIsPlaying((v) => !v)}
          >
            {isPlaying ? "Pausar" : "Reproduzir"}
          </button>
          <button
            type="button"
            className="btn-ghost-sm"
            onClick={() => {
              setElapsedSec(0);
              setIsPlaying(true);
            }}
          >
            Reiniciar
          </button>
        </div>

        <label className="motion-scrubber-wrap">
          <span className="sr-only">Linha temporal do vídeo</span>
          <input
            type="range"
            min={0}
            max={totalDuration}
            step={0.05}
            value={Math.min(elapsedSec, totalDuration)}
            onChange={(e) => {
              setIsPlaying(false);
              setElapsedSec(Number(e.target.value));
            }}
            className="motion-scrubber"
          />
          <span className="motion-time-readout">
            {elapsedSec.toFixed(1)}s / {totalDuration.toFixed(1)}s
          </span>
        </label>
      </div>

      <div className="storyboard-mini-grid">
        {scenes.map((scene, idx) => {
          const active = activeSceneInfo.index === idx;
          return (
            <div
              key={`${scene.step}-${idx}`}
              className={`storyboard-beat-card editable-beat ${active ? "active-beat" : ""}`}
            >
              <div className="beat-head">
                <button
                  type="button"
                  className="beat-jump-btn"
                  onClick={() => jumpToScene(idx)}
                >
                  {scene.step}. {scene.title}
                </button>
                <span className="beat-timing-text">{scene.timing}</span>
              </div>
              <input
                type="text"
                className="beat-inline-input"
                aria-label={`Legenda da cena ${scene.step}`}
                value={scene.captionText}
                maxLength={110}
                onChange={(e) =>
                  handleUpdateScene(idx, { captionText: e.target.value })
                }
                placeholder="Texto exibido nesta cena"
              />
              <p>{scene.action}</p>
            </div>
          );
        })}
      </div>

      {exportNote && (
        <div className="inline-validation-msg" role="status">
          {exportNote}
        </div>
      )}

      <div className="result-actions-bar">
        <button
          type="button"
          className="btn-lime-cta"
          onClick={handleExportVideo}
          disabled={recording}
        >
          <IconSparkles className="cta-sparkle" />
          <span>{recording ? "A gravar WebM..." : "Exportar Vídeo (WebM)"}</span>
        </button>

        <button
          type="button"
          className="btn-secondary"
          onClick={handleDownloadKeyframe}
        >
          Exportar Fotograma PNG
        </button>

        <button
          type="button"
          className="btn-ghost-sm"
          onClick={props.onSaveCreation}
        >
          {props.savedJustNow ? "Guardado ✓" : "Guardar"}
        </button>
      </div>
    </div>
  );
}
