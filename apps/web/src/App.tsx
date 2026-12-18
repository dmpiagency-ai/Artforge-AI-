import { useEffect, useState } from "react";
import {
  CREATION_OBJECTIVES,
  type CreationObjectiveOption,
  type CreativeDirectionCardDTO,
  type LocalSelectedAsset,
  type StudioBriefDraft,
  type StudioInspirationPreset,
  type StudioProjectDraft,
  createInitialBriefDraft,
  resolveAutomaticCreativePlan,
  validateStudioCreationForm
} from "@artforge/shared";
import { WEB_STUDIO_IMAGES } from "./assets/visualAssets.js";
import {
  ArtforgeLogoMark,
  IconBell,
  IconChevronDown,
  IconFolder,
  IconGrid,
  IconHome,
  IconImageFrame,
  IconSearch,
  IconSettings,
  IconSparklesOutline
} from "./components/StudioIcons.js";
import { useLocalDrafts } from "./hooks/useLocalDrafts.js";
import { useStudioBackend } from "./hooks/useStudioBackend.js";
import { DashboardView } from "./views/DashboardView.js";
import {
  LibraryView,
  ModelsCatalogView,
  ProjectsView,
  SettingsView
} from "./views/ProjectsAndLibraryViews.js";
import { StudioWorkspaceView } from "./views/StudioWorkspaceView.js";

export type WebNavSection =
  | "OVERVIEW"
  | "STUDIO"
  | "PROJECTS"
  | "LIBRARY"
  | "MODELS"
  | "SETTINGS";

export function App() {
  const backend = useStudioBackend();
  const localDrafts = useLocalDrafts();

  const [activeNav, setActiveNav] = useState<WebNavSection>("OVERVIEW");
  const [searchQuery, setSearchQuery] = useState("");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [startErrors, setStartErrors] = useState<readonly string[]>([]);

  const [asset, setAsset] = useState<LocalSelectedAsset | null>(null);
  const [referenceAsset, setReferenceAsset] =
    useState<LocalSelectedAsset | null>(null);
  const [selectedDirection, setSelectedDirection] =
    useState<CreativeDirectionCardDTO | null>(null);
  const [briefDraft, setBriefDraft] = useState<StudioBriefDraft>(() =>
    createInitialBriefDraft(null)
  );
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [studioStatusBanner, setStudioStatusBanner] = useState<string | null>(
    null
  );

  useEffect(() => {
    setStartErrors([]);
  }, [asset, referenceAsset, selectedDirection, briefDraft]);

  // Automatically sync internal backend CreativeDirectionCardDTO to the user's chosen Objective
  useEffect(() => {
    if (backend.directions.length === 0) {
      return;
    }
    const autoPlan = resolveAutomaticCreativePlan({
      objectiveId: briefDraft.objectiveId,
      userIntentPrompt: briefDraft.userIntentPrompt,
      materialKind: briefDraft.materialKind,
      hasReferenceAsset: Boolean(referenceAsset)
    });
    const matched =
      backend.directions.find(
        (d) => d.id === autoPlan.recommendedDirectionId
      ) ?? backend.directions[0];

    if (matched && matched.id !== selectedDirection?.id) {
      setSelectedDirection(matched);
      setBriefDraft((prev) => ({
        ...prev,
        targetAspectRatios: [matched.defaultAspectRatio]
      }));
    }
  }, [
    backend.directions,
    briefDraft.materialKind,
    briefDraft.objectiveId,
    briefDraft.userIntentPrompt,
    referenceAsset,
    selectedDirection?.id
  ]);

  const handleSelectObjective = (objective: CreationObjectiveOption) => {
    const matched =
      backend.directions.find((d) => d.id === objective.mappedDirectionId) ??
      selectedDirection;
    if (matched) {
      setSelectedDirection(matched);
    }
    setBriefDraft((prev) => ({
      ...prev,
      objectiveId: objective.id,
      targetAspectRatios: matched
        ? [matched.defaultAspectRatio]
        : prev.targetAspectRatios
    }));
  };

  const handleStartCreationFromOverview = () => {
    setStudioStatusBanner(null);
    const normalizedDraft: StudioBriefDraft = {
      ...briefDraft,
      objectiveId: briefDraft.objectiveId || "CREATE_ADVERTISEMENT",
      targetAudienceId: briefDraft.targetAudienceId || "BROAD_LIFESTYLE"
    };
    setBriefDraft(normalizedDraft);

    const readiness = validateStudioCreationForm({
      asset,
      direction: selectedDirection,
      draft: normalizedDraft
    });
    if (readiness.ready && selectedDirection) {
      setStartErrors([]);
      const saved = localDrafts.saveDraft({
        existingDraftId: activeDraftId,
        direction: selectedDirection,
        draft: normalizedDraft,
        asset,
        referenceAsset
      });
      setActiveDraftId(saved.draftId);
      setStudioStatusBanner(`${saved.title} guardado`);
    }
    setActiveNav("STUDIO");
  };

  const handleSaveDraftInStudio = () => {
    if (!selectedDirection) {
      return;
    }
    const normalizedDraft: StudioBriefDraft = {
      ...briefDraft,
      objectiveId: briefDraft.objectiveId || "CREATE_ADVERTISEMENT",
      targetAudienceId: briefDraft.targetAudienceId || "BROAD_LIFESTYLE"
    };
    setBriefDraft(normalizedDraft);
    const saved = localDrafts.saveDraft({
      existingDraftId: activeDraftId,
      direction: selectedDirection,
      draft: normalizedDraft,
      asset,
      referenceAsset
    });
    setActiveDraftId(saved.draftId);
    setStudioStatusBanner(`${saved.title} guardado`);
  };

  const handleResetNewProject = () => {
    setAsset(null);
    setReferenceAsset(null);
    setActiveDraftId(null);
    setStudioStatusBanner(null);
    setBriefDraft(createInitialBriefDraft(selectedDirection));
  };

  const handleOpenSavedDraft = (record: StudioProjectDraft) => {
    const matchedDir =
      backend.directions.find((d) => d.id === record.directionId) ??
      selectedDirection;
    if (matchedDir) {
      setSelectedDirection(matchedDir);
    }
    setAsset(record.asset);
    setReferenceAsset(record.referenceAsset ?? null);
    setBriefDraft({
      productOrBrandName: record.title,
      objectiveId: record.objectiveId,
      targetAudienceId: record.targetAudienceId,
      userIntentPrompt: record.userIntentPrompt ?? "",
      materialKind: record.materialKind ?? "PRODUCT_PHOTO",
      revisionPreset: "BALANCED",
      targetAspectRatios: record.targetAspectRatios,
      qualityTier: record.qualityTier,
      offerOrHeadlineHint: record.offerOrHeadlineHint,
      storyPremiseHint: record.storyPremiseHint,
      paletteOverridesHex: []
    });
    setActiveDraftId(record.draftId);
    setStudioStatusBanner(null);
    setActiveNav("STUDIO");
  };

  const handleApplyInspirationPreset = (preset: StudioInspirationPreset) => {
    const matchedDir =
      backend.directions.find((d) => d.id === preset.directionId) ??
      selectedDirection;
    if (matchedDir) {
      setSelectedDirection(matchedDir);
    }
    setAsset({
      uri: WEB_STUDIO_IMAGES[preset.imageKey],
      fileName: `${preset.presetId}.jpg`,
      mimeType: "image/jpeg",
      width: 960,
      height: 540,
      source: "file-picker"
    });
    setReferenceAsset(null);
    setBriefDraft({
      productOrBrandName: preset.productOrBrandName,
      objectiveId: preset.objectiveId,
      targetAudienceId: preset.targetAudienceId,
      userIntentPrompt: preset.storyPremiseHint,
      materialKind: "PRODUCT_PHOTO",
      revisionPreset: "BALANCED",
      targetAspectRatios: matchedDir
        ? [matchedDir.defaultAspectRatio]
        : ["1:1"],
      qualityTier: "STANDARD",
      offerOrHeadlineHint: preset.offerOrHeadlineHint,
      storyPremiseHint: preset.storyPremiseHint,
      paletteOverridesHex: []
    });
    setActiveDraftId(null);
    setStudioStatusBanner(null);
    setActiveNav("STUDIO");
  };

  const statusPillLabel =
    backend.connectionState === "CONNECTING"
      ? "A ligar..."
      : backend.connectionState === "HEALTHY_OFFLINE_DETERMINISTIC"
        ? "Modo Offline"
        : backend.connectionState === "HEALTHY_LIVE"
          ? "Modo Live"
          : "API Offline";

  const statusDotClass =
    backend.connectionState === "CONNECTING"
      ? "connecting"
      : backend.connectionState === "UNREACHABLE"
        ? "error"
        : "ok";

  const primaryNavItems: ReadonlyArray<{
    readonly id: WebNavSection;
    readonly label: string;
    readonly Icon: typeof IconHome;
  }> = [
    { id: "OVERVIEW", label: "Visão geral", Icon: IconHome },
    { id: "STUDIO", label: "Studio", Icon: IconSparklesOutline },
    { id: "PROJECTS", label: "Projectos", Icon: IconFolder },
    { id: "LIBRARY", label: "Biblioteca", Icon: IconImageFrame },
    { id: "MODELS", label: "Modelos", Icon: IconGrid }
  ];

  const activeObjLabel =
    CREATION_OBJECTIVES.find((o) => o.id === briefDraft.objectiveId)?.label ??
    "Criar publicidade";

  return (
    <div className="artforge-app">
      <aside className="af-sidebar" aria-label="Navegação principal">
        <div className="af-brand-block">
          <ArtforgeLogoMark className="af-logo-mark" />
          <span className="af-brand-name">ARTFORGE AI</span>
        </div>

        <nav className="af-primary-nav">
          {primaryNavItems.map(({ id, label, Icon }) => {
            const active = activeNav === id;
            return (
              <button
                key={id}
                type="button"
                className={`af-nav-item ${active ? "active" : ""}`}
                onClick={() => setActiveNav(id)}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="af-nav-icon" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="af-sidebar-footer">
          <button
            type="button"
            className={`af-nav-item ${activeNav === "SETTINGS" ? "active" : ""}`}
            onClick={() => setActiveNav("SETTINGS")}
          >
            <IconSettings className="af-nav-icon" />
            <span>Definições</span>
          </button>

          <button
            type="button"
            className="af-profile-row"
            onClick={() => setActiveNav("SETTINGS")}
          >
            <img
              src={WEB_STUDIO_IMAGES["avatar-ana"]}
              alt="Ana Silva"
              className="af-avatar-img"
            />
            <span className="af-profile-name">Ana Silva</span>
            <IconChevronDown className="af-profile-chevron" />
          </button>
        </div>
      </aside>

      <div className="af-main-shell">
        <div className="af-mobile-brand-bar">
          <div className="af-mobile-brand-left">
            <ArtforgeLogoMark className="af-mobile-logo" />
            <span className="af-brand-name">ARTFORGE AI</span>
          </div>
          <img
            src={WEB_STUDIO_IMAGES["avatar-ana"]}
            alt="Ana Silva"
            className="af-avatar-img"
          />
        </div>

        <header className="af-topbar">
          <div className="af-search-box">
            <IconSearch className="af-search-icon" />
            <input
              type="search"
              className="af-search-input"
              placeholder="Pesquisar no ARTFORGE AI..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Pesquisar objectivos e projectos"
            />
          </div>

          <div className="af-topbar-right">
            <button
              type="button"
              className={`af-status-pill ${statusDotClass}`}
              onClick={() => setActiveNav("SETTINGS")}
              title={
                backend.health
                  ? `Serviço activo (${backend.health.runtimeMode})`
                  : (backend.errorMessage ?? "Verificar estado do serviço")
              }
            >
              <span className={`af-status-dot ${statusDotClass}`} />
              <span>{statusPillLabel}</span>
            </button>

            <div className="af-notif-wrap">
              <button
                type="button"
                className="af-icon-btn"
                aria-label="Notificações"
                onClick={() => setNotificationsOpen((v) => !v)}
              >
                <IconBell className="af-bell-svg" />
              </button>

              {notificationsOpen && (
                <div
                  className="af-popover"
                  role="dialog"
                  aria-label="Notificações"
                >
                  <div className="af-popover-head">
                    <strong>Estado</strong>
                    <button
                      type="button"
                      className="btn-ghost-xs"
                      onClick={() => setNotificationsOpen(false)}
                    >
                      Fechar
                    </button>
                  </div>
                  <ul className="af-notif-list">
                    <li>Objectivo actual: {activeObjLabel}</li>
                    <li>
                      Serviço:{" "}
                      {backend.health ? backend.health.runtimeMode : "offline"}
                    </li>
                    <li>Projectos guardados: {localDrafts.drafts.length}</li>
                  </ul>
                </div>
              )}
            </div>
          </div>
        </header>

        <nav className="af-mobile-web-tabs" aria-label="Navegação rápida">
          {primaryNavItems.map(({ id, label, Icon }) => {
            const active = activeNav === id;
            return (
              <button
                key={id}
                type="button"
                className={`af-mobile-tab ${active ? "active" : ""}`}
                onClick={() => setActiveNav(id)}
              >
                <Icon className="af-mobile-tab-icon" />
                <span>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            className={`af-mobile-tab ${activeNav === "SETTINGS" ? "active" : ""}`}
            onClick={() => setActiveNav("SETTINGS")}
          >
            <IconSettings className="af-mobile-tab-icon" />
            <span>Definições</span>
          </button>
        </nav>

        <main className="af-content">
          {activeNav === "OVERVIEW" && (
            <DashboardView
              asset={asset}
              onSelectAsset={setAsset}
              referenceAsset={referenceAsset}
              onSelectReferenceAsset={setReferenceAsset}
              draft={briefDraft}
              onChangeDraft={setBriefDraft}
              onSelectObjective={handleSelectObjective}
              backendLoading={backend.loading}
              backendError={backend.errorMessage}
              onRetryBackend={() => void backend.refresh()}
              searchQuery={searchQuery}
              savedDrafts={localDrafts.drafts}
              onStartCreation={handleStartCreationFromOverview}
              startErrors={startErrors}
              onOpenDraft={handleOpenSavedDraft}
              onApplyPreset={handleApplyInspirationPreset}
              onViewAllProjects={() => setActiveNav("PROJECTS")}
            />
          )}

          {activeNav === "STUDIO" && (
            <StudioWorkspaceView
              asset={asset}
              onSelectAsset={setAsset}
              referenceAsset={referenceAsset}
              onSelectReferenceAsset={setReferenceAsset}
              directions={backend.directions}
              selectedDirection={selectedDirection}
              onSelectObjective={handleSelectObjective}
              draft={briefDraft}
              onChangeDraft={setBriefDraft}
              activeDraftId={activeDraftId}
              onSaveLocalDraft={handleSaveDraftInStudio}
              onResetNewProject={handleResetNewProject}
              statusBanner={studioStatusBanner}
              onOpenProjects={() => setActiveNav("PROJECTS")}
            />
          )}

          {activeNav === "PROJECTS" && (
            <ProjectsView
              drafts={localDrafts.drafts}
              searchQuery={searchQuery}
              onOpenDraft={handleOpenSavedDraft}
              onDuplicateDraft={localDrafts.duplicateDraft}
              onDeleteDraft={localDrafts.deleteDraft}
              onApplyPreset={handleApplyInspirationPreset}
              onCreateNew={() => {
                handleResetNewProject();
                setActiveNav("STUDIO");
              }}
            />
          )}

          {activeNav === "LIBRARY" && (
            <LibraryView
              currentAsset={asset}
              referenceAsset={referenceAsset}
              drafts={localDrafts.drafts}
              onSelectAssetAndEdit={(picked) => {
                setAsset(picked);
                setActiveNav("STUDIO");
              }}
            />
          )}

          {activeNav === "MODELS" && (
            <ModelsCatalogView
              selectedObjectiveId={
                briefDraft.objectiveId ?? "CREATE_ADVERTISEMENT"
              }
              searchQuery={searchQuery}
              onChooseObjectiveForStudio={(obj) => {
                handleSelectObjective(obj);
                setActiveNav("STUDIO");
              }}
            />
          )}

          {activeNav === "SETTINGS" && (
            <SettingsView
              backend={backend}
              draftCount={localDrafts.drafts.length}
              onClearDrafts={() => {
                localDrafts.clearAllDrafts();
                setActiveDraftId(null);
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
