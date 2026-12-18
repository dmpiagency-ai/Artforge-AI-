import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BackHandler,
  Image,
  NativeModules,
  Pressable,
  Text,
  View
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import {
  type BackendHealthResponse,
  CREATION_OBJECTIVES,
  type CreationObjectiveOption,
  type CreativeDirectionCardDTO,
  DIRECTION_VISUAL_THEMES,
  type LocalSelectedAsset,
  STUDIO_TARGET_AUDIENCES,
  STUDIO_TOKENS,
  type StudioBriefDraft,
  type StudioInspirationPreset,
  type StudioProjectDraft,
  StudioProjectDraftSchema,
  StudioApiClientError,
  createInitialBriefDraft,
  createStudioApiClient,
  resolveAutomaticCreativePlan,
  validateStudioCreationForm
} from "@artforge/shared";
import { MOBILE_STUDIO_IMAGES } from "./assets/mobileImages";
import { loadMobileEnv } from "./config/mobile-env";
import { HomeCreateScreen } from "./screens/HomeCreateScreen";
import {
  MobileProfileScreen,
  MobileProjectsScreen,
  StudioRefineScreen
} from "./screens/SecondaryScreens";
import { mobileStyles } from "./styles/theme";

export type MobileTabId = "HOME" | "CREATE" | "PROJECTS" | "PROFILE";

const MOBILE_TABS: ReadonlyArray<{
  readonly id: MobileTabId;
  readonly label: string;
  readonly glyph: string;
}> = [
  { id: "HOME", label: "Início", glyph: "⌂" },
  { id: "CREATE", label: "Criar", glyph: "✦" },
  { id: "PROJECTS", label: "Projectos", glyph: "❐" },
  { id: "PROFILE", label: "Perfil", glyph: "◯" }
];

function readExpoPublicEnv(): Record<string, string | undefined> {
  if (typeof process !== "undefined" && process.env) {
    return process.env;
  }
  return {};
}

function inferLanApiBaseUrl(
  fallbackUrl: string,
  rawEnv: Record<string, string | undefined>
): string {
  if (rawEnv.EXPO_PUBLIC_API_BASE_URL?.trim()) {
    return fallbackUrl;
  }
  const sourceCodeModule = NativeModules?.SourceCode as
    | { scriptURL?: string; getConstants?: () => { scriptURL?: string } }
    | undefined;
  const scriptUrl =
    sourceCodeModule?.getConstants?.()?.scriptURL ?? sourceCodeModule?.scriptURL;
  if (typeof scriptUrl === "string") {
    const match = /^https?:\/\/([0-9]{1,3}(?:\.[0-9]{1,3}){3})(?::\d+)?\//.exec(
      scriptUrl
    );
    const host = match?.[1];
    if (host && host !== "127.0.0.1" && host !== "10.0.2.2") {
      return `http://${host}:8081`;
    }
  }
  return fallbackUrl;
}

export function App() {
  const rawPublicEnv = useMemo(() => readExpoPublicEnv(), []);
  const mobileEnv = useMemo(() => loadMobileEnv(rawPublicEnv), [rawPublicEnv]);
  const initialApiUrl = useMemo(
    () => inferLanApiBaseUrl(mobileEnv.apiBaseUrl, rawPublicEnv),
    [mobileEnv.apiBaseUrl, rawPublicEnv]
  );

  const [apiBaseUrl, setApiBaseUrl] = useState(initialApiUrl);
  const [activeTab, setActiveTab] = useState<MobileTabId>("HOME");

  const apiClient = useMemo(
    () => createStudioApiClient({ baseUrl: apiBaseUrl }),
    [apiBaseUrl]
  );

  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<BackendHealthResponse | null>(null);
  const [directions, setDirections] = useState<
    readonly CreativeDirectionCardDTO[]
  >([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [asset, setAsset] = useState<LocalSelectedAsset | null>(null);
  const [referenceAsset, setReferenceAsset] =
    useState<LocalSelectedAsset | null>(null);
  const [selectedDirection, setSelectedDirection] =
    useState<CreativeDirectionCardDTO | null>(null);
  const [briefDraft, setBriefDraft] = useState<StudioBriefDraft>(() =>
    createInitialBriefDraft(null)
  );
  const [sessionDrafts, setSessionDrafts] = useState<
    readonly StudioProjectDraft[]
  >([]);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [startErrors, setStartErrors] = useState<readonly string[]>([]);

  useEffect(() => {
    setStartErrors([]);
  }, [asset, referenceAsset, selectedDirection, briefDraft]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const [healthRes, catalogRes] = await Promise.all([
        apiClient.getHealth(),
        apiClient.listCreativeDirections()
      ]);
      setHealth(healthRes);
      setDirections(catalogRes.directions);
    } catch (err) {
      setHealth(null);
      setDirections([]);
      if (err instanceof StudioApiClientError) {
        setErrorMessage(
          `${err.message} Confirma que o serviço está ativo na porta 8081 ou ajusta o IP no separador Perfil.`
        );
      } else {
        setErrorMessage(
          err instanceof Error
            ? err.message
            : "Não foi possível ligar ao backend ARTFORGE AI."
        );
      }
    } finally {
      setLoading(false);
    }
  }, [apiClient]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (directions.length === 0) {
      return;
    }
    const plan = resolveAutomaticCreativePlan({
      objectiveId: briefDraft.objectiveId,
      userIntentPrompt: briefDraft.userIntentPrompt,
      materialKind: briefDraft.materialKind,
      hasReferenceAsset: Boolean(referenceAsset)
    });
    const matched =
      directions.find((d) => d.id === plan.recommendedDirectionId) ??
      directions[0];
    if (matched && matched.id !== selectedDirection?.id) {
      setSelectedDirection(matched);
      setBriefDraft((prev) => ({
        ...prev,
        targetAspectRatios: [matched.defaultAspectRatio]
      }));
    }
  }, [
    briefDraft.materialKind,
    briefDraft.objectiveId,
    briefDraft.userIntentPrompt,
    directions,
    referenceAsset,
    selectedDirection?.id
  ]);

  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (activeTab !== "HOME") {
        setActiveTab("HOME");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [activeTab]);

  const handleSelectObjective = useCallback(
    (obj: CreationObjectiveOption) => {
      const matched = directions.find((d) => d.id === obj.mappedDirectionId);
      if (matched) {
        setSelectedDirection(matched);
      }
      setBriefDraft((prev) => ({
        ...prev,
        objectiveId: obj.id,
        targetAspectRatios: matched
          ? [matched.defaultAspectRatio]
          : prev.targetAspectRatios
      }));
    },
    [directions]
  );

  const handleSaveSessionDraft = () => {
    if (!selectedDirection) {
      return;
    }
    const nowIso = new Date().toISOString();
    const theme = DIRECTION_VISUAL_THEMES[selectedDirection.id];
    const obj = CREATION_OBJECTIVES.find(
      (o) => o.id === briefDraft.objectiveId
    );
    const aud = STUDIO_TARGET_AUDIENCES.find(
      (a) => a.id === briefDraft.targetAudienceId
    );
    const draftId = activeDraftId ?? `mob_${Date.now().toString(36)}`;
    const existing = sessionDrafts.find((d) => d.draftId === draftId);
    const fallbackTitle =
      briefDraft.userIntentPrompt?.trim().slice(0, 60) ||
      obj?.label ||
      "Criação Mobile";
    const record = StudioProjectDraftSchema.parse({
      draftId,
      title: briefDraft.productOrBrandName.trim() || fallbackTitle,
      directionId: selectedDirection.id,
      directionTitlePt: obj?.label ?? theme.ptTitle,
      objectiveId: obj?.id ?? "CREATE_ADVERTISEMENT",
      objectiveLabel: obj?.label ?? "Criar publicidade",
      targetAudienceId: aud?.id ?? "BROAD_LIFESTYLE",
      targetAudienceLabel: aud?.label ?? "Público Geral & Lifestyle",
      userIntentPrompt: briefDraft.userIntentPrompt?.trim() ?? "",
      materialKind: briefDraft.materialKind ?? "PRODUCT_PHOTO",
      referenceAsset,
      targetAspectRatios:
        briefDraft.targetAspectRatios.length > 0
          ? [...briefDraft.targetAspectRatios]
          : [selectedDirection.defaultAspectRatio],
      qualityTier: briefDraft.qualityTier,
      offerOrHeadlineHint: briefDraft.offerOrHeadlineHint.trim(),
      storyPremiseHint: briefDraft.storyPremiseHint.trim(),
      asset,
      persistenceScope: "LOCAL_ONLY",
      generationStatus: "AWAITING_PHASE_INTEGRATION",
      createdAtIso: existing?.createdAtIso ?? nowIso,
      updatedAtIso: nowIso
    });
    setActiveDraftId(draftId);
    setSessionDrafts((prev) =>
      existing
        ? prev.map((d) => (d.draftId === draftId ? record : d))
        : [record, ...prev]
    );
    setSavedMessage(`${record.title} guardado`);
  };

  const handleContinueFromHome = () => {
    setSavedMessage(null);
    const normalized: StudioBriefDraft = {
      ...briefDraft,
      objectiveId: briefDraft.objectiveId || "CREATE_ADVERTISEMENT",
      targetAudienceId: briefDraft.targetAudienceId || "BROAD_LIFESTYLE"
    };
    setBriefDraft(normalized);
    const check = validateStudioCreationForm({
      asset,
      direction: selectedDirection,
      draft: normalized
    });
    if (check.ready) {
      setStartErrors([]);
    }
    setActiveTab("CREATE");
  };

  const handleOpenDraft = (record: StudioProjectDraft) => {
    const matched =
      directions.find((d) => d.id === record.directionId) ?? selectedDirection;
    if (matched) {
      setSelectedDirection(matched);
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
    setSavedMessage(null);
    setActiveTab("CREATE");
  };

  const handleApplyPreset = (preset: StudioInspirationPreset) => {
    const matched =
      directions.find((d) => d.id === preset.directionId) ?? selectedDirection;
    if (matched) {
      setSelectedDirection(matched);
    }
    const resolvedSource = Image.resolveAssetSource(
      MOBILE_STUDIO_IMAGES[preset.imageKey]
    );
    if (resolvedSource?.uri) {
      setAsset({
        uri: resolvedSource.uri,
        fileName: `${preset.presetId}.jpg`,
        mimeType: "image/jpeg",
        width: resolvedSource.width || 960,
        height: resolvedSource.height || 540,
        source: "gallery"
      });
    }
    setReferenceAsset(null);
    setBriefDraft({
      productOrBrandName: preset.productOrBrandName,
      objectiveId: preset.objectiveId,
      targetAudienceId: preset.targetAudienceId,
      userIntentPrompt: preset.storyPremiseHint,
      materialKind: "PRODUCT_PHOTO",
      revisionPreset: "BALANCED",
      targetAspectRatios: matched ? [matched.defaultAspectRatio] : ["1:1"],
      qualityTier: "STANDARD",
      offerOrHeadlineHint: preset.offerOrHeadlineHint,
      storyPremiseHint: preset.storyPremiseHint,
      paletteOverridesHex: []
    });
    setActiveDraftId(null);
    setSavedMessage(null);
    setActiveTab("CREATE");
  };

  const statusColor = loading
    ? STUDIO_TOKENS.colors.statusWarn
    : health
      ? STUDIO_TOKENS.colors.statusOk
      : STUDIO_TOKENS.colors.statusError;

  const statusText = loading
    ? "A ligar..."
    : health
      ? health.runtimeMode === "live"
        ? "Modo Live"
        : "Modo Offline"
      : "API Offline";

  return (
    <SafeAreaProvider>
      <SafeAreaView style={mobileStyles.safeRoot} edges={["top", "bottom"]}>
        <StatusBar style="light" />
        <View style={mobileStyles.ambientGlowTop} pointerEvents="none" />

        <View style={mobileStyles.header}>
          <View style={mobileStyles.brandRow}>
            <View style={mobileStyles.logoTriangleWrap}>
              <View style={mobileStyles.logoApex} />
              <View style={mobileStyles.logoLegsRow}>
                <View style={mobileStyles.logoLegLeft} />
                <View style={mobileStyles.logoLegRight} />
              </View>
            </View>
            <Text style={mobileStyles.brandTitle}>ARTFORGE AI</Text>
          </View>

          <View style={mobileStyles.headerRightRow}>
            <Pressable
              style={mobileStyles.healthDotBtn}
              onPress={() => setActiveTab("PROFILE")}
              accessibilityRole="button"
              accessibilityLabel={`Estado do backend: ${statusText}`}
            >
              <View
                style={[
                  mobileStyles.statusDot,
                  { backgroundColor: statusColor }
                ]}
              />
              <Text style={mobileStyles.statusMiniText}>{statusText}</Text>
            </Pressable>

            <Pressable
              style={mobileStyles.avatarBtn}
              onPress={() => setActiveTab("PROFILE")}
              accessibilityRole="button"
              accessibilityLabel="Abrir perfil Ana Silva"
            >
              <Image
                source={MOBILE_STUDIO_IMAGES["avatar-ana"]}
                style={mobileStyles.avatarImg}
              />
            </Pressable>
          </View>
        </View>

        <View style={{ flex: 1 }}>
          {activeTab === "HOME" && (
            <HomeCreateScreen
              asset={asset}
              onSelectAsset={setAsset}
              referenceAsset={referenceAsset}
              onSelectReferenceAsset={setReferenceAsset}
              draft={briefDraft}
              onChangeDraft={setBriefDraft}
              onSelectObjective={handleSelectObjective}
              errorMessage={errorMessage}
              onRetryBackend={() => void refresh()}
              onOpenEndpointSettings={() => setActiveTab("PROFILE")}
              startErrors={startErrors}
              onContinue={handleContinueFromHome}
            />
          )}

          {activeTab === "CREATE" && (
            <StudioRefineScreen
              asset={asset}
              referenceAsset={referenceAsset}
              direction={selectedDirection}
              draft={briefDraft}
              onChangeDraft={setBriefDraft}
              onSaveSessionDraft={handleSaveSessionDraft}
              savedMessage={savedMessage}
              onBackToHome={() => setActiveTab("HOME")}
            />
          )}

          {activeTab === "PROJECTS" && (
            <MobileProjectsScreen
              drafts={sessionDrafts}
              onOpenDraft={handleOpenDraft}
              onDeleteDraft={(id) =>
                setSessionDrafts((prev) => prev.filter((d) => d.draftId !== id))
              }
              onApplyPreset={handleApplyPreset}
            />
          )}

          {activeTab === "PROFILE" && (
            <MobileProfileScreen
              mobileEnv={mobileEnv}
              apiBaseUrl={apiBaseUrl}
              onSaveApiBaseUrl={(nextUrl) => setApiBaseUrl(nextUrl)}
              health={health}
              loading={loading}
              errorMessage={errorMessage}
              onRefresh={() => void refresh()}
            />
          )}
        </View>

        <View style={mobileStyles.bottomTabBar}>
          {MOBILE_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                style={mobileStyles.tabItem}
                onPress={() => setActiveTab(tab.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={tab.label}
              >
                <Text
                  style={[
                    mobileStyles.tabGlyph,
                    active && mobileStyles.tabGlyphActive
                  ]}
                >
                  {tab.glyph}
                </Text>
                <Text
                  style={[
                    mobileStyles.tabLabel,
                    active && mobileStyles.tabLabelActive
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
