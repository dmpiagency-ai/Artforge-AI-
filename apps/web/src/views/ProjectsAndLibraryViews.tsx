import { useRef, useState } from "react";
import {
  CREATION_OBJECTIVES,
  type CreationObjectiveId,
  type CreationObjectiveOption,
  type LocalSelectedAsset,
  STUDIO_INSPIRATION_PRESETS,
  type StudioInspirationPreset,
  type StudioProjectDraft
} from "@artforge/shared";
import {
  WEB_STUDIO_IMAGES,
  getDirectionCoverImage
} from "../assets/visualAssets.js";
import {
  IconArrowRight,
  IconFolder,
  IconImageFrame,
  IconSparkles
} from "../components/StudioIcons.js";
import type { StudioBackendState } from "../hooks/useStudioBackend.js";
import { readBrowserImageFile } from "../utils/fileImageReader.js";

function getObjectiveImage(id: CreationObjectiveId): string {
  switch (id) {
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

export interface ProjectsViewProps {
  readonly drafts: readonly StudioProjectDraft[];
  readonly searchQuery: string;
  readonly onOpenDraft: (draft: StudioProjectDraft) => void;
  readonly onDuplicateDraft: (draftId: string) => void;
  readonly onDeleteDraft: (draftId: string) => void;
  readonly onApplyPreset: (preset: StudioInspirationPreset) => void;
  readonly onCreateNew: () => void;
}

export function ProjectsView(props: ProjectsViewProps) {
  const [objectiveFilter, setObjectiveFilter] = useState<string>("ALL");

  const q = props.searchQuery.trim().toLowerCase();
  const filtered = props.drafts.filter((d) => {
    if (objectiveFilter !== "ALL" && d.objectiveId !== objectiveFilter) {
      return false;
    }
    if (!q) {
      return true;
    }
    return (
      d.title.toLowerCase().includes(q) ||
      d.objectiveLabel.toLowerCase().includes(q)
    );
  });

  return (
    <div className="subview-stack">
      <div className="subview-header">
        <h1 className="subview-title">Projectos</h1>
        <button
          type="button"
          className="btn-lime-cta"
          onClick={props.onCreateNew}
        >
          <IconSparkles className="cta-sparkle" />
          <span>Nova produção</span>
        </button>
      </div>

      <div className="chip-row">
        <button
          type="button"
          className={`choice-chip ${objectiveFilter === "ALL" ? "selected" : ""}`}
          onClick={() => setObjectiveFilter("ALL")}
        >
          Todos ({props.drafts.length})
        </button>
        {CREATION_OBJECTIVES.map((obj) => (
          <button
            key={obj.id}
            type="button"
            className={`choice-chip ${
              objectiveFilter === obj.id ? "selected" : ""
            }`}
            onClick={() => setObjectiveFilter(obj.id)}
          >
            {obj.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state-panel">
          <IconFolder className="empty-state-icon" />
          <h2>
            {props.drafts.length === 0 ? "Sem projectos" : "Sem resultados"}
          </h2>
          <p>
            Escolhe um dos exemplos abaixo para abrir imediatamente o motor de
            produção no Studio.
          </p>
          <div
            className="recent-projects-grid"
            style={{ width: "100%", marginTop: 12 }}
          >
            {STUDIO_INSPIRATION_PRESETS.map((preset) => (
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
        </div>
      ) : (
        <div className="projects-cards-grid">
          {filtered.map((item) => (
            <article key={item.draftId} className="project-detail-card">
              <div className="project-detail-media">
                <img
                  src={
                    item.asset?.uri ?? getDirectionCoverImage(item.directionId)
                  }
                  alt={item.title}
                  className="project-detail-img"
                />
                <span className="recent-badge local">
                  {item.generationStatus === "PRODUCED"
                    ? "Produzido"
                    : "Guardado"}
                </span>
              </div>
              <div className="project-detail-body">
                <h3>{item.title}</h3>
                <p className="project-meta-line">
                  <strong>{item.objectiveLabel}</strong> ·{" "}
                  {item.targetAspectRatios.join(", ")} ·{" "}
                  {item.targetAudienceLabel}
                </p>
                {item.offerOrHeadlineHint && (
                  <p className="project-meta-sub">{item.offerOrHeadlineHint}</p>
                )}
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => props.onOpenDraft(item)}
                  >
                    Abrir no Studio
                  </button>
                  <button
                    type="button"
                    className="btn-ghost-sm"
                    onClick={() => props.onDuplicateDraft(item.draftId)}
                  >
                    Duplicar
                  </button>
                  <button
                    type="button"
                    className="btn-ghost-sm danger-text"
                    onClick={() => props.onDeleteDraft(item.draftId)}
                  >
                    Eliminar
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export interface LibraryViewProps {
  readonly currentAsset: LocalSelectedAsset | null;
  readonly referenceAsset: LocalSelectedAsset | null;
  readonly drafts: readonly StudioProjectDraft[];
  readonly onSelectAssetAndEdit: (asset: LocalSelectedAsset) => void;
  readonly onSelectReferenceAsset: (asset: LocalSelectedAsset) => void;
}

export function LibraryView(props: LibraryViewProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);

  const collectedAssets: LocalSelectedAsset[] = [];
  const seenNames = new Set<string>();

  if (props.currentAsset) {
    collectedAssets.push(props.currentAsset);
    seenNames.add(props.currentAsset.fileName);
  }
  if (props.referenceAsset && !seenNames.has(props.referenceAsset.fileName)) {
    collectedAssets.push(props.referenceAsset);
    seenNames.add(props.referenceAsset.fileName);
  }
  for (const d of props.drafts) {
    if (d.asset && !seenNames.has(d.asset.fileName)) {
      collectedAssets.push(d.asset);
      seenNames.add(d.asset.fileName);
    }
  }

  return (
    <div className="subview-stack">
      <div className="subview-header">
        <h1 className="subview-title">Biblioteca</h1>
        <div>
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                void readBrowserImageFile(file).then(
                  props.onSelectAssetAndEdit
                );
              }
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className="btn-lime-cta"
            onClick={() => fileRef.current?.click()}
          >
            <IconImageFrame className="cta-sparkle" />
            <span>Adicionar imagem</span>
          </button>
        </div>
      </div>

      {collectedAssets.length === 0 ? (
        <div className="empty-state-panel">
          <IconImageFrame className="empty-state-icon" />
          <h2>Biblioteca vazia</h2>
          <p>
            Carrega fotos de produto, anúncios actuais ou logótipos para
            reutilizar como imagem principal ou referência de estilo.
          </p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => fileRef.current?.click()}
          >
            Adicionar imagem, anúncio ou logótipo
          </button>
        </div>
      ) : (
        <div className="projects-cards-grid">
          {collectedAssets.map((item) => (
            <article key={item.fileName} className="project-detail-card">
              <div className="project-detail-media">
                <img
                  src={item.uri}
                  alt={item.fileName}
                  className="project-detail-img"
                />
                <span className="recent-badge local">Imagem</span>
              </div>
              <div className="project-detail-body">
                <h3>{item.fileName}</h3>
                <p className="project-meta-line">
                  {item.width && item.height
                    ? `${item.width} × ${item.height} px`
                    : "Resolução verificada no Studio"}
                </p>
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => props.onSelectAssetAndEdit(item)}
                  >
                    Usar como principal
                  </button>
                  <button
                    type="button"
                    className="btn-ghost-sm"
                    onClick={() => props.onSelectReferenceAsset(item)}
                  >
                    Usar como referência
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export interface ModelsCatalogViewProps {
  readonly selectedObjectiveId: string;
  readonly searchQuery: string;
  readonly onChooseObjectiveForStudio: (obj: CreationObjectiveOption) => void;
}

export function ModelsCatalogView(props: ModelsCatalogViewProps) {
  const q = props.searchQuery.trim().toLowerCase();
  const filtered = q
    ? CREATION_OBJECTIVES.filter(
        (obj) =>
          obj.label.toLowerCase().includes(q) ||
          obj.description.toLowerCase().includes(q)
      )
    : CREATION_OBJECTIVES;

  return (
    <div className="subview-stack">
      <div className="subview-header">
        <div>
          <h1 className="subview-title">Modelos Criativos</h1>
          <p className="subview-subtitle">
            Todos os 6 motores de produção estão activos para retoque,
            publicidade, redesenho, campanhas multi-formato, animação e vídeo.
          </p>
        </div>
      </div>

      <div className="models-catalog-grid">
        {filtered.map((obj) => {
          const isSelected = props.selectedObjectiveId === obj.id;
          return (
            <article
              key={obj.id}
              className={`model-catalog-card ${isSelected ? "selected" : ""}`}
            >
              <div className="model-catalog-media">
                <img
                  src={getObjectiveImage(obj.id)}
                  alt={obj.label}
                  className="model-catalog-img"
                />
              </div>
              <div className="model-catalog-body">
                <h2>{obj.label}</h2>
                <p className="model-desc">{obj.description}</p>
                <p className="project-status-note">{obj.statusNote}</p>
                <button
                  type="button"
                  className="btn-lime-cta"
                  onClick={() => props.onChooseObjectiveForStudio(obj)}
                >
                  <span>Abrir no Studio</span>
                  <IconArrowRight className="cta-arrow" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export interface SettingsViewProps {
  readonly backend: StudioBackendState;
  readonly draftCount: number;
  readonly onClearDrafts: () => void;
}

export function SettingsView(props: SettingsViewProps) {
  const { backend } = props;
  const caps = backend.health?.capabilities;
  return (
    <div className="subview-stack">
      <div className="subview-header">
        <h1 className="subview-title">Definições</h1>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => void backend.refresh()}
        >
          Testar ligação
        </button>
      </div>

      <div className="studio-two-col">
        <div className="studio-card">
          <h2 className="card-section-title">Estado do Serviço</h2>
          <div className="settings-kv-list">
            <div className="kv-row">
              <span>Estado da API</span>
              <strong
                className={
                  backend.health
                    ? "status-text-ok"
                    : backend.loading
                      ? ""
                      : "status-text-err"
                }
              >
                {backend.loading
                  ? "A verificar..."
                  : backend.health
                    ? "Activa"
                    : "Sem ligação"}
              </strong>
            </div>
            <div className="kv-row">
              <span>Motor IA activo</span>
              <strong className="status-text-ok">
                {caps?.geminiLiveEnabled
                  ? "Gemini Live (Servidor)"
                  : "Motor Determinístico Integrado"}
              </strong>
            </div>
            <div className="kv-row">
              <span>Endpoint</span>
              <code>{backend.resolvedApiBaseUrl}</code>
            </div>
            <div className="kv-row">
              <span>Direcções sincronizadas</span>
              <strong>{backend.directions.length} / 5</strong>
            </div>
          </div>

          {backend.errorMessage && (
            <div className="inline-validation-msg error">
              {backend.errorMessage}
            </div>
          )}
        </div>

        <div className="studio-card">
          <h2 className="card-section-title">Capacidades &amp; Projectos</h2>
          <div className="settings-kv-list">
            <div className="kv-row">
              <span>Pipeline de produção criativa</span>
              <strong className="status-text-ok">
                {caps?.productionPipeline ? "Activa" : "A aguardar API"}
              </strong>
            </div>
            <div className="kv-row">
              <span>Estúdio de animação &amp; vídeo WebM</span>
              <strong className="status-text-ok">
                {caps?.motionStudio ? "Activo" : "A aguardar API"}
              </strong>
            </div>
            <div className="kv-row">
              <span>Exportação multi-formato de campanha</span>
              <strong className="status-text-ok">
                {caps?.campaignPackExport ? "Activa" : "A aguardar API"}
              </strong>
            </div>
            <div className="kv-row">
              <span>Produções executadas nesta sessão</span>
              <strong>{backend.recentJobs.length}</strong>
            </div>
            <div className="kv-row">
              <span>Projectos locais guardados</span>
              <strong>{props.draftCount}</strong>
            </div>
          </div>
          <div className="btn-row">
            <button
              type="button"
              className="btn-secondary danger"
              disabled={props.draftCount === 0}
              onClick={props.onClearDrafts}
            >
              Eliminar todos os projectos
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
