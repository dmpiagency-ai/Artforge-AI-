import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CREATION_OBJECTIVES,
  type CreationObjectiveOption,
  type CreativeDirectionCardDTO,
  type LocalSelectedAsset,
  STUDIO_TARGET_AUDIENCES,
  type StudioAssetOpticalHints,
  type StudioBriefDraft,
  type StudioCopySuggestion,
  type StudioProductionResult,
  USER_MATERIAL_KINDS,
  type UserMaterialKind,
  resolveAutomaticCreativePlan,
  validateStudioCreationForm
} from "@artforge/shared";
import { StudioCanvasStage } from "../components/StudioCanvasStage.js";
import {
  IconCheck,
  IconChevronDown,
  IconImageFrame,
  IconSparkles
} from "../components/StudioIcons.js";
import { StudioMotionStage } from "../components/StudioMotionStage.js";
import { readBrowserImageFile } from "../utils/fileImageReader.js";
import {
  type OpticalVisualAnalysis,
  inspectVisualMaterial
} from "../utils/visualIntelligence.js";

export interface StudioWorkspaceViewProps {
  readonly asset: LocalSelectedAsset | null;
  readonly onSelectAsset: (asset: LocalSelectedAsset | null) => void;
  readonly referenceAsset: LocalSelectedAsset | null;
  readonly onSelectReferenceAsset: (asset: LocalSelectedAsset | null) => void;
  readonly directions: readonly CreativeDirectionCardDTO[];
  readonly selectedDirection: CreativeDirectionCardDTO | null;
  readonly onSelectObjective: (objective: CreationObjectiveOption) => void;
  readonly draft: StudioBriefDraft;
  readonly onChangeDraft: (next: StudioBriefDraft) => void;
  readonly activeDraftId: string | null;
  readonly onSaveLocalDraft: () => void;
  readonly onResetNewProject: () => void;
  readonly statusBanner: string | null;
  readonly onOpenProjects: () => void;
  readonly productionResult: StudioProductionResult | null;
  readonly producing: boolean;
  readonly productionError: string | null;
  readonly onRunProduction: (opticalHints?: StudioAssetOpticalHints) => void;
  readonly onApplyCopySuggestion: (suggestion: StudioCopySuggestion) => void;
}

export function StudioWorkspaceView(props: StudioWorkspaceViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const refInputRef = useRef<HTMLInputElement | null>(null);
  const [showMissingHint, setShowMissingHint] = useState(false);
  const [activeVariationIdx, setActiveVariationIdx] = useState(0);
  const [sourceAnalysis, setSourceAnalysis] =
    useState<OpticalVisualAnalysis | null>(null);
  const [referenceAnalysis, setReferenceAnalysis] =
    useState<OpticalVisualAnalysis | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!props.asset) {
      setSourceAnalysis(null);
      return;
    }
    void inspectVisualMaterial(props.asset.uri).then((res) => {
      if (!cancelled) {
        setSourceAnalysis(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [props.asset]);

  useEffect(() => {
    let cancelled = false;
    if (!props.referenceAsset) {
      setReferenceAnalysis(null);
      return;
    }
    void inspectVisualMaterial(props.referenceAsset.uri).then((res) => {
      if (!cancelled) {
        setReferenceAnalysis(res);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [props.referenceAsset]);

  const plan = useMemo(
    () =>
      resolveAutomaticCreativePlan({
        objectiveId: props.draft.objectiveId,
        userIntentPrompt: props.draft.userIntentPrompt,
        materialKind: props.draft.materialKind,
        hasReferenceAsset: Boolean(props.referenceAsset)
      }),
    [
      props.draft.materialKind,
      props.draft.objectiveId,
      props.draft.userIntentPrompt,
      props.referenceAsset
    ]
  );

  useEffect(() => {
    setActiveVariationIdx(0);
  }, [plan.objective.id]);

  const activeDirection =
    props.directions.find((d) => d.id === plan.recommendedDirectionId) ??
    props.selectedDirection ??
    props.directions[0] ??
    null;

  const formReadiness = validateStudioCreationForm({
    asset: props.asset,
    direction: activeDirection,
    draft: props.draft
  });

  const buildOpticalHints = useCallback(():
    | StudioAssetOpticalHints
    | undefined => {
    if (!sourceAnalysis) {
      return props.asset
        ? {
            fileName: props.asset.fileName,
            mimeType: props.asset.mimeType,
            width: props.asset.width,
            height: props.asset.height
          }
        : undefined;
    }
    return {
      fileName: props.asset?.fileName,
      mimeType: props.asset?.mimeType,
      width: sourceAnalysis.width || props.asset?.width,
      height: sourceAnalysis.height || props.asset?.height,
      meanLuminance: sourceAnalysis.meanLuminance,
      contrastSpread: sourceAnalysis.contrastSpread,
      dominantHex: sourceAnalysis.dominantHex,
      secondaryHex: sourceAnalysis.secondaryHex,
      accentHex: sourceAnalysis.accentHex
    };
  }, [
    props.asset,
    sourceAnalysis
  ]);

  const handleFileChange = async (
    files: FileList | null,
    isReference = false
  ) => {
    const file = files?.[0];
    if (!file) {
      return;
    }
    const read = await readBrowserImageFile(file);
    if (isReference) {
      props.onSelectReferenceAsset(read);
    } else {
      props.onSelectAsset(read);
      setShowMissingHint(false);
    }
  };

  const triggerSave = () => {
    if (!formReadiness.ready) {
      setShowMissingHint(true);
      return;
    }
    setShowMissingHint(false);
    props.onSaveLocalDraft();
  };

  const handleSelectAccentHex = (hex: string) => {
    props.onChangeDraft({
      ...props.draft,
      paletteOverridesHex: [hex]
    });
  };

  const result = props.productionResult;

  return (
    <div className="subview-stack">
      <div className="subview-header">
        <div className="section-heading-row">
          <IconSparkles className="section-icon-lime" />
          <h1 className="subview-title">{plan.objective.label}</h1>
        </div>
        <div className="btn-row">
          {props.statusBanner && (
            <button
              type="button"
              className="pill-badge-lime clickable-pill"
              onClick={props.onOpenProjects}
            >
              Guardado · Ver projectos
            </button>
          )}
          <button
            type="button"
            className="btn-ghost-sm"
            onClick={() => {
              setShowMissingHint(false);
              props.onResetNewProject();
            }}
          >
            Começar de novo
          </button>
        </div>
      </div>

      <div className="studio-result-layout">
        <div className="studio-stage-column">
          <div className="studio-card result-hero-card">
            {plan.objective.isMotionOrVideo
              ? activeDirection && (
                  <StudioMotionStage
                    asset={props.asset}
                    sourceAnalysis={sourceAnalysis}
                    referenceAnalysis={referenceAnalysis}
                    plan={plan}
                    directionId={activeDirection.id}
                    draft={props.draft}
                    productionResult={result}
                    onSaveCreation={triggerSave}
                    savedJustNow={Boolean(props.statusBanner)}
                  />
                )
              : activeDirection && (
                  <StudioCanvasStage
                    asset={props.asset}
                    referenceAsset={props.referenceAsset}
                    sourceAnalysis={sourceAnalysis}
                    referenceAnalysis={referenceAnalysis}
                    plan={plan}
                    directionId={activeDirection.id}
                    draft={props.draft}
                    productionResult={result}
                    activeVariationIndex={activeVariationIdx}
                    onSelectVariationIndex={setActiveVariationIdx}
                    onChangeRevisionPreset={(preset) =>
                      props.onChangeDraft({
                        ...props.draft,
                        revisionPreset: preset
                      })
                    }
                    onSelectAccentHex={handleSelectAccentHex}
                    onSaveCreation={triggerSave}
                    savedJustNow={Boolean(props.statusBanner)}
                  />
                )}
          </div>

          {result && (
            <section
              className="studio-card production-report-panel"
              aria-labelledby="production-report-heading"
            >
              <div className="production-report-head">
                <div>
                  <h2
                    id="production-report-heading"
                    className="card-section-title"
                  >
                    {result.creativeConceptTitle}
                  </h2>
                  <p className="production-thesis-text">
                    {result.visualThesisPt}
                  </p>
                </div>
                <span className="production-engine-meta">
                  {result.engineSource === "GEMINI_LIVE_API"
                    ? "Gemini Live"
                    : "Motor Studio"}
                </span>
              </div>

              <div className="pipeline-stages-row">
                {result.stages.map((st) => (
                  <div key={st.stageId} className="pipeline-stage-item">
                    <span className="stage-check-icon" aria-hidden="true">
                      <IconCheck className="check-icon-xs" />
                    </span>
                    <div className="stage-copy">
                      <strong>{st.labelPt}</strong>
                      <span>{st.summaryPt}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="production-notes-strip">
                <span>
                  <strong>Direcção:</strong> {result.directionTitlePt}
                </span>
                <span>
                  <strong>Iluminação:</strong> {result.lightingNotePt}
                </span>
              </div>

              <div className="production-subblock">
                <h3 className="production-subhead">
                  Sugestões de Texto (clica para aplicar na imagem)
                </h3>
                <div className="copy-suggestions-grid">
                  {result.copySuggestions.map((item) => (
                    <div key={item.id} className="copy-suggestion-card">
                      <span className="copy-tone-label">{item.angleLabel}</span>
                      <strong className="copy-headline">{item.headline}</strong>
                      <span className="copy-subheadline">
                        {item.offerLine} · {item.ctaLabel}
                      </span>
                      <button
                        type="button"
                        className="btn-ghost-sm"
                        onClick={() => props.onApplyCopySuggestion(item)}
                      >
                        Aplicar
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="production-subblock">
                <h3 className="production-subhead">Controlo de Qualidade</h3>
                <div className="quality-checks-grid">
                  {result.qualityChecks.map((qc) => (
                    <div key={qc.id} className="quality-check-row">
                      <span
                        className={`qc-marker ${qc.passed ? "passed" : "warn"}`}
                        aria-hidden="true"
                      >
                        {qc.passed ? "✓" : "!"}
                      </span>
                      <div className="qc-copy">
                        <strong>{qc.labelPt}</strong>
                        <span>{qc.notePt}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>

        <div className="studio-card controls-slim-card">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            className="sr-only"
            onChange={(e) => {
              void handleFileChange(e.target.files, false);
              e.target.value = "";
            }}
          />

          <input
            ref={refInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            className="sr-only"
            onChange={(e) => {
              void handleFileChange(e.target.files, true);
              e.target.value = "";
            }}
          />

          {props.asset ? (
            <div className="studio-asset-bar">
              <img
                src={props.asset.uri}
                alt={props.asset.fileName}
                className="mini-asset-thumb"
              />
              <div className="studio-asset-bar-meta">
                <strong className="spec-val">{props.asset.fileName}</strong>
              </div>
              <div className="btn-row">
                <button
                  type="button"
                  className="btn-ghost-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Trocar
                </button>
                <button
                  type="button"
                  className="btn-ghost-sm danger-text"
                  onClick={() => props.onSelectAsset(null)}
                >
                  Remover
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              className="studio-empty-upload compact"
              onClick={() => fileInputRef.current?.click()}
            >
              <IconImageFrame className="upload-frame-svg" />
              <strong>Adicionar imagem</strong>
            </button>
          )}

          {props.referenceAsset ? (
            <div className="ref-mini-pill">
              <span className="truncate-name">
                Referência: {props.referenceAsset.fileName}
              </span>
              <button
                type="button"
                className="ref-remove-btn"
                onClick={() => props.onSelectReferenceAsset(null)}
              >
                Remover
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="ref-attach-link"
              onClick={() => refInputRef.current?.click()}
            >
              + Referência de estilo
            </button>
          )}

          <div className="studio-divider" />

          <div className="chip-row">
            {CREATION_OBJECTIVES.map((obj) => (
              <button
                key={obj.id}
                type="button"
                className={`choice-chip ${
                  plan.objective.id === obj.id ? "selected" : ""
                }`}
                onClick={() => props.onSelectObjective(obj)}
              >
                {obj.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn-lime-cta full-width"
            disabled={props.producing}
            onClick={() => props.onRunProduction(buildOpticalHints())}
          >
            <IconSparkles className="cta-sparkle" />
            <span>
              {props.producing ? "A produzir..." : "Gerar Produção"}
            </span>
          </button>

          {props.productionError && (
            <div className="inline-validation-msg error" role="alert">
              {props.productionError}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="studio-intent" className="form-label">
              Briefing criativo
            </label>
            <textarea
              id="studio-intent"
              rows={2}
              className="studio-textarea"
              placeholder="Ex: Um anúncio moderno e limpo para Instagram"
              value={props.draft.userIntentPrompt ?? ""}
              maxLength={280}
              onChange={(e) =>
                props.onChangeDraft({
                  ...props.draft,
                  userIntentPrompt: e.target.value
                })
              }
            />
          </div>

          <div className="form-group">
            <label htmlFor="studio-brand" className="form-label">
              Título na imagem
            </label>
            <input
              id="studio-brand"
              type="text"
              className="studio-input-boxed"
              placeholder="Ex: Café Monte Verde"
              value={props.draft.productOrBrandName}
              maxLength={120}
              onChange={(e) =>
                props.onChangeDraft({
                  ...props.draft,
                  productOrBrandName: e.target.value
                })
              }
            />
          </div>

          <div className="form-group">
            <label htmlFor="studio-offer" className="form-label">
              Oferta ou detalhe (opcional)
            </label>
            <input
              id="studio-offer"
              type="text"
              className="studio-input-boxed"
              placeholder="Ex: 20% desconto · Entrega grátis"
              value={props.draft.offerOrHeadlineHint}
              maxLength={140}
              onChange={(e) =>
                props.onChangeDraft({
                  ...props.draft,
                  offerOrHeadlineHint: e.target.value
                })
              }
            />
          </div>

          <div className="form-two-col">
            <div className="form-group">
              <label htmlFor="studio-material" className="form-label">
                Material
              </label>
              <div className="select-wrapper boxed">
                <select
                  id="studio-material"
                  className="studio-select"
                  value={props.draft.materialKind ?? "PRODUCT_PHOTO"}
                  onChange={(e) =>
                    props.onChangeDraft({
                      ...props.draft,
                      materialKind: e.target.value as UserMaterialKind
                    })
                  }
                >
                  {USER_MATERIAL_KINDS.map((kind) => (
                    <option key={kind.id} value={kind.id}>
                      {kind.label}
                    </option>
                  ))}
                </select>
                <IconChevronDown className="select-chevron" />
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="studio-audience" className="form-label">
                Público-alvo
              </label>
              <div className="select-wrapper boxed">
                <select
                  id="studio-audience"
                  className="studio-select"
                  value={props.draft.targetAudienceId ?? "BROAD_LIFESTYLE"}
                  onChange={(e) =>
                    props.onChangeDraft({
                      ...props.draft,
                      targetAudienceId: e.target.value
                    })
                  }
                >
                  {STUDIO_TARGET_AUDIENCES.map((aud) => (
                    <option key={aud.id} value={aud.id}>
                      {aud.label}
                    </option>
                  ))}
                </select>
                <IconChevronDown className="select-chevron" />
              </div>
            </div>
          </div>

          {showMissingHint && (
            <div className="inline-validation-msg error" role="alert">
              Adiciona uma imagem e escreve um título ou pedido para guardar.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
