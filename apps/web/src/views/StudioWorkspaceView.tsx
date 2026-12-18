import { useEffect, useMemo, useRef, useState } from "react";
import {
  CREATION_OBJECTIVES,
  type CreationObjectiveOption,
  type CreativeDirectionCardDTO,
  type LocalSelectedAsset,
  type StudioBriefDraft,
  resolveAutomaticCreativePlan,
  validateStudioCreationForm
} from "@artforge/shared";
import { StudioCanvasStage } from "../components/StudioCanvasStage.js";
import { IconImageFrame, IconSparkles } from "../components/StudioIcons.js";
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
        <div className="studio-card result-hero-card">
          {plan.objective.isMotionOrVideo ? (
            <div className="motion-plan-stack">
              <div className="alert-banner alert-pending" role="status">
                <div className="alert-copy">
                  <strong>Em breve</strong>
                  <span>Vídeo e animação chegam na próxima actualização.</span>
                </div>
              </div>

              {props.asset && (
                <div className="studio-large-preview">
                  <img
                    src={props.asset.uri}
                    alt={props.asset.fileName}
                    className="studio-large-img"
                  />
                </div>
              )}

              <div className="storyboard-mini-grid">
                {plan.motionStoryboardBeats.map((beat) => (
                  <div key={beat.step} className="storyboard-beat-card">
                    <div className="beat-head">
                      <strong>
                        {beat.step}. {beat.title}
                      </strong>
                      <span className="meta-tag">{beat.timing}</span>
                    </div>
                    <p>{beat.action}</p>
                  </div>
                ))}
              </div>

              <div className="result-actions-bar">
                <button
                  type="button"
                  className="btn-lime-cta"
                  onClick={triggerSave}
                >
                  <IconSparkles className="cta-sparkle" />
                  <span>Guardar ideia</span>
                </button>
              </div>
            </div>
          ) : (
            activeDirection && (
              <StudioCanvasStage
                asset={props.asset}
                referenceAsset={props.referenceAsset}
                sourceAnalysis={sourceAnalysis}
                referenceAnalysis={referenceAnalysis}
                plan={plan}
                directionId={activeDirection.id}
                draft={props.draft}
                activeVariationIndex={activeVariationIdx}
                onSelectVariationIndex={setActiveVariationIdx}
                onChangeRevisionPreset={(preset) =>
                  props.onChangeDraft({
                    ...props.draft,
                    revisionPreset: preset
                  })
                }
                onSaveCreation={triggerSave}
                savedJustNow={Boolean(props.statusBanner)}
              />
            )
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

          <div className="form-group">
            <label htmlFor="studio-intent" className="form-label">
              O que queres criar?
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
