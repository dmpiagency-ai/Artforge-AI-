import { useRef, useState, type DragEvent } from "react";
import {
  CREATION_OBJECTIVES,
  type CreationObjectiveId,
  type CreationObjectiveOption,
  type LocalSelectedAsset,
  STUDIO_INSPIRATION_PRESETS,
  STUDIO_TARGET_AUDIENCES,
  type StudioBriefDraft,
  type StudioInspirationPreset,
  type StudioProjectDraft,
  USER_MATERIAL_KINDS,
  type UserMaterialKind,
  validateLocalAssetPreview
} from "@artforge/shared";
import {
  WEB_STUDIO_IMAGES,
  getDirectionCoverImage
} from "../assets/visualAssets.js";
import {
  IconArrowRight,
  IconCheck,
  IconChevronDown,
  IconClock,
  IconGrid,
  IconImageFrame,
  IconSparkles,
  IconTag
} from "../components/StudioIcons.js";
import { readBrowserImageFile } from "../utils/fileImageReader.js";

function getObjectiveCardImage(objectiveId: CreationObjectiveId): string {
  switch (objectiveId) {
    case "IMPROVE_IMAGE":
      return WEB_STUDIO_IMAGES["dir-graphic-design"];
    case "CREATE_ADVERTISEMENT":
      return WEB_STUDIO_IMAGES["dir-corporate-ads"];
    case "TRANSFORM_DESIGN":
      return WEB_STUDIO_IMAGES["preset-serum"];
    case "CREATE_CAMPAIGN":
      return WEB_STUDIO_IMAGES["dir-performance-marketing"];
    case "ANIMATE_ART":
      return WEB_STUDIO_IMAGES["dir-micro-drama"];
    case "CREATE_VIDEO":
      return WEB_STUDIO_IMAGES["dir-cinematic-film"];
  }
}

export interface DashboardViewProps {
  readonly asset: LocalSelectedAsset | null;
  readonly onSelectAsset: (asset: LocalSelectedAsset | null) => void;
  readonly referenceAsset: LocalSelectedAsset | null;
  readonly onSelectReferenceAsset: (asset: LocalSelectedAsset | null) => void;
  readonly draft: StudioBriefDraft;
  readonly onChangeDraft: (next: StudioBriefDraft) => void;
  readonly onSelectObjective: (objective: CreationObjectiveOption) => void;
  readonly backendLoading: boolean;
  readonly backendError: string | null;
  readonly onRetryBackend: () => void;
  readonly searchQuery: string;
  readonly savedDrafts: readonly StudioProjectDraft[];
  readonly onStartCreation: () => void;
  readonly startErrors: readonly string[];
  readonly onOpenDraft: (draft: StudioProjectDraft) => void;
  readonly onApplyPreset: (preset: StudioInspirationPreset) => void;
  readonly onViewAllProjects: () => void;
}

export function DashboardView(props: DashboardViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const refFileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const assetValidation = validateLocalAssetPreview(props.asset);

  const handleFiles = async (
    fileList: FileList | null,
    isReference = false
  ) => {
    const file = fileList?.[0];
    if (!file) {
      return;
    }
    setUploadError(null);
    try {
      const nextAsset = await readBrowserImageFile(file);
      if (isReference) {
        props.onSelectReferenceAsset(nextAsset);
      } else {
        props.onSelectAsset(nextAsset);
      }
    } catch {
      setUploadError("Não foi possível abrir essa imagem.");
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    void handleFiles(e.dataTransfer.files, false);
  };

  const normalizedQuery = props.searchQuery.trim().toLowerCase();

  const visibleObjectives = normalizedQuery
    ? CREATION_OBJECTIVES.filter(
        (obj) =>
          obj.label.toLowerCase().includes(normalizedQuery) ||
          obj.description.toLowerCase().includes(normalizedQuery)
      )
    : CREATION_OBJECTIVES;

  const matchingDrafts = normalizedQuery
    ? props.savedDrafts.filter(
        (d) =>
          d.title.toLowerCase().includes(normalizedQuery) ||
          d.objectiveLabel.toLowerCase().includes(normalizedQuery)
      )
    : props.savedDrafts;

  const matchingPresets = normalizedQuery
    ? STUDIO_INSPIRATION_PRESETS.filter(
        (p) =>
          p.title.toLowerCase().includes(normalizedQuery) ||
          p.subtitle.toLowerCase().includes(normalizedQuery)
      )
    : STUDIO_INSPIRATION_PRESETS;

  const selectedObjective =
    CREATION_OBJECTIVES.find((o) => o.id === props.draft.objectiveId) ??
    CREATION_OBJECTIVES[1]!;

  return (
    <div className="dashboard-stack">
      <section className="hero-banner" aria-label="ARTFORGE AI">
        <div className="hero-visual-layer" aria-hidden="true">
          <img
            src={WEB_STUDIO_IMAGES["hero-camera"]}
            alt=""
            className="hero-camera-img"
          />
          <div className="hero-gradient-mask" />
        </div>

        <div className="hero-copy">
          <h1 className="hero-headline">
            Bom dia. Vamos produzir
            <br />
            algo <span className="hero-lime">extraordinário.</span>
          </h1>
          <p className="hero-subtitle">
            Carrega uma imagem, escolhe o objectivo e gera anúncios, campanhas
            ou vídeos prontos a publicar.
          </p>
        </div>
      </section>

      {props.backendError && (
        <div className="alert-banner alert-error" role="alert">
          <div className="alert-copy">
            <strong>Serviço sem ligação</strong>
          </div>
          <button
            type="button"
            className="btn-ghost-sm"
            onClick={props.onRetryBackend}
          >
            Tentar novamente
          </button>
        </div>
      )}

      <section
        className="creation-panel"
        aria-labelledby="creation-panel-heading"
      >
        <div className="creation-panel-top">
          <div className="section-heading-row">
            <IconSparkles className="section-icon-lime" />
            <h2 id="creation-panel-heading" className="panel-heading">
              O que queres produzir hoje?
            </h2>
          </div>
          <span className="selected-objective-chip">
            {selectedObjective.label}
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          className="sr-only"
          onChange={(e) => {
            void handleFiles(e.target.files, false);
            e.target.value = "";
          }}
        />

        <input
          ref={refFileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
          className="sr-only"
          onChange={(e) => {
            void handleFiles(e.target.files, true);
            e.target.value = "";
          }}
        />

        <div className="creation-grid">
          <div className="upload-col-stack">
            <div
              className={`upload-dropzone ${dragOver ? "drag-over" : ""} ${
                props.asset ? "has-asset" : ""
              }`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => {
                if (!props.asset) {
                  fileInputRef.current?.click();
                }
              }}
              role={props.asset ? undefined : "button"}
              tabIndex={props.asset ? undefined : 0}
              onKeyDown={(e) => {
                if (!props.asset && (e.key === "Enter" || e.key === " ")) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
            >
              {props.asset ? (
                <div className="upload-preview-wrap">
                  <img
                    src={props.asset.uri}
                    alt={props.asset.fileName}
                    className="upload-preview-img"
                  />
                  <div className="upload-preview-overlay">
                    <div className="upload-meta-pill">
                      <span className="truncate-name">
                        {props.asset.fileName}
                      </span>
                    </div>
                    <div className="upload-actions-row">
                      <button
                        type="button"
                        className="upload-mini-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          fileInputRef.current?.click();
                        }}
                      >
                        Trocar
                      </button>
                      <button
                        type="button"
                        className="upload-mini-btn danger"
                        onClick={(e) => {
                          e.stopPropagation();
                          props.onSelectAsset(null);
                        }}
                      >
                        Remover
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="upload-empty-inner">
                  <div className="upload-icon-box">
                    <IconImageFrame className="upload-frame-svg" />
                  </div>
                  <span className="upload-title">Adicionar imagem</span>
                  <span className="upload-formats">
                    Foto de produto, anúncio ou logótipo
                  </span>
                </div>
              )}
            </div>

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
                  ×
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="ref-attach-link"
                onClick={() => refFileInputRef.current?.click()}
              >
                + Referência de estilo
              </button>
            )}
          </div>

          <div className="brief-fields-stack">
            <div className="brief-field-row">
              <IconSparkles className="field-row-icon" />
              <div className="field-control-col">
                <label htmlFor="dash-intent-input" className="field-mini-label">
                  Briefing criativo
                </label>
                <textarea
                  id="dash-intent-input"
                  rows={2}
                  className="studio-prompt-area"
                  placeholder="Ex: Um anúncio moderno e luxuoso para lançamento no Instagram"
                  value={props.draft.userIntentPrompt ?? ""}
                  maxLength={220}
                  onChange={(e) =>
                    props.onChangeDraft({
                      ...props.draft,
                      userIntentPrompt: e.target.value
                    })
                  }
                />
              </div>
            </div>

            <div className="brief-field-row">
              <IconTag className="field-row-icon" />
              <div className="field-control-col">
                <label htmlFor="dash-brand-input" className="field-mini-label">
                  Marca, título ou oferta (opcional)
                </label>
                <input
                  id="dash-brand-input"
                  type="text"
                  className="studio-input"
                  placeholder="Ex: Café Monte Verde · -20% hoje"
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
            </div>

            <div className="brief-quick-selects">
              <div className="field-control-col">
                <label htmlFor="dash-material-select" className="field-mini-label">
                  Tipo de material
                </label>
                <div className="select-wrapper boxed">
                  <select
                    id="dash-material-select"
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

              <div className="field-control-col">
                <label htmlFor="dash-audience-select" className="field-mini-label">
                  Público-alvo
                </label>
                <div className="select-wrapper boxed">
                  <select
                    id="dash-audience-select"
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
          </div>

          <div className="cta-column">
            <button
              type="button"
              className="btn-lime-cta"
              onClick={props.onStartCreation}
            >
              <IconSparkles className="cta-sparkle" />
              <span>Produzir agora</span>
              <IconArrowRight className="cta-arrow" />
            </button>
          </div>
        </div>

        {(uploadError ||
          (props.asset && !assetValidation.readyForIntake)) && (
          <div className="inline-validation-msg error" role="status">
            {uploadError ?? "Escolhe uma imagem com boa nitidez."}
          </div>
        )}
      </section>

      <section aria-labelledby="objectives-section-heading">
        <div className="section-header-bar">
          <div className="section-heading-row">
            <IconGrid className="section-icon-lime" />
            <h2 id="objectives-section-heading" className="section-title">
              Escolhe o objectivo criativo
            </h2>
          </div>
          <span className="selected-direction-hint">
            {selectedObjective.description}
          </span>
        </div>

        {visibleObjectives.length === 0 ? (
          <div className="empty-strip-card">
            <p>Sem resultados</p>
          </div>
        ) : (
          <div className="directions-grid six-cols">
            {visibleObjectives.map((obj) => {
              const isSelected = selectedObjective.id === obj.id;
              return (
                <button
                  key={obj.id}
                  type="button"
                  className={`direction-card ${isSelected ? "selected" : ""}`}
                  onClick={() => props.onSelectObjective(obj)}
                  aria-pressed={isSelected}
                  title={obj.description}
                >
                  <img
                    src={getObjectiveCardImage(obj.id)}
                    alt={obj.label}
                    className="direction-card-img"
                  />
                  <div className="direction-card-scrim" />
                  {isSelected && (
                    <span className="direction-check-badge" aria-hidden="true">
                      <IconCheck className="check-icon-xs" />
                    </span>
                  )}
                  <div className="direction-card-caption">
                    <span className="direction-card-title">{obj.label}</span>
                    <span className="direction-card-desc">
                      {obj.statusNote}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <section aria-labelledby="recent-projects-heading">
        <div className="section-header-bar">
          <div className="section-heading-row">
            <IconClock className="section-icon-lime" />
            <h2 id="recent-projects-heading" className="section-title">
              Produções recentes
            </h2>
          </div>
          <button
            type="button"
            className="link-view-all"
            onClick={props.onViewAllProjects}
          >
            <span>Ver todos</span>
            <IconArrowRight className="view-all-arrow" />
          </button>
        </div>

        <div className="recent-projects-grid">
          {matchingDrafts.slice(0, 3).map((saved) => (
            <button
              key={saved.draftId}
              type="button"
              className="recent-card"
              onClick={() => props.onOpenDraft(saved)}
            >
              <img
                src={
                  saved.asset?.uri ??
                  getDirectionCoverImage(saved.directionId)
                }
                alt={saved.title}
                className="recent-card-img"
              />
              <div className="recent-card-overlay">
                <span className="recent-badge local">
                  {saved.generationStatus === "PRODUCED"
                    ? "Produzido"
                    : "Guardado"}
                </span>
                <div className="recent-card-info">
                  <strong>{saved.title}</strong>
                  <span>{saved.objectiveLabel}</span>
                </div>
              </div>
            </button>
          ))}

          {matchingDrafts.length < 3 &&
            matchingPresets
              .slice(0, 3 - matchingDrafts.length)
              .map((preset) => (
                <button
                  key={preset.presetId}
                  type="button"
                  className="recent-card"
                  onClick={() => props.onApplyPreset(preset)}
                >
                  <img
                    src={WEB_STUDIO_IMAGES[preset.imageKey]}
                    alt={preset.title}
                    className="recent-card-img"
                  />
                  <div className="recent-card-overlay">
                    <span className="recent-badge template">Exemplo</span>
                    <div className="recent-card-info">
                      <strong>{preset.title}</strong>
                      <span>{preset.subtitle}</span>
                    </div>
                  </div>
                </button>
              ))}
        </div>
      </section>
    </div>
  );
}
