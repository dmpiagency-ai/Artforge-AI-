import { useMemo, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View
} from "react-native";
import {
  type BackendHealthResponse,
  type CreativeDirectionCardDTO,
  DIRECTION_VISUAL_THEMES,
  type LocalSelectedAsset,
  type SimpleRevisionPreset,
  STUDIO_INSPIRATION_PRESETS,
  STUDIO_TOKENS,
  type StudioBriefDraft,
  type StudioInspirationPreset,
  type StudioProjectDraft,
  resolveAutomaticCreativePlan,
  validateStudioCreationForm
} from "@artforge/shared";
import {
  MOBILE_STUDIO_IMAGES,
  getMobileDirectionImage
} from "../assets/mobileImages";
import type { MobileEnv } from "../config/mobile-env";
import { mobileStyles } from "../styles/theme";

export interface StudioRefineScreenProps {
  readonly asset: LocalSelectedAsset | null;
  readonly referenceAsset: LocalSelectedAsset | null;
  readonly direction: CreativeDirectionCardDTO | null;
  readonly draft: StudioBriefDraft;
  readonly onChangeDraft: (next: StudioBriefDraft) => void;
  readonly onSaveSessionDraft: () => void;
  readonly savedMessage: string | null;
  readonly onBackToHome: () => void;
}

const MOBILE_REVISIONS: ReadonlyArray<{
  readonly id: SimpleRevisionPreset;
  readonly label: string;
}> = [
  { id: "BALANCED", label: "Equilibrado" },
  { id: "MORE_PRODUCT_FOCUS", label: "Mais foco" },
  { id: "HIGH_CONTRAST", label: "Mais impacto" },
  { id: "CLEAN_MINIMAL", label: "Mais limpo" }
];

export function StudioRefineScreen(props: StudioRefineScreenProps) {
  const [attemptedSave, setAttemptedSave] = useState(false);
  const [variationIdx, setVariationIdx] = useState(0);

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

  const activeVariation =
    plan.variations[variationIdx] ?? plan.variations[0]!;
  const revision = props.draft.revisionPreset ?? "BALANCED";

  const readiness = validateStudioCreationForm({
    asset: props.asset,
    direction: props.direction,
    draft: props.draft
  });

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={mobileStyles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View>
          <Text style={mobileStyles.welcomeTitle}>{plan.objective.label}</Text>
        </View>

        {props.savedMessage && (
          <View style={mobileStyles.okBanner}>
            <Text
              style={{
                color: STUDIO_TOKENS.colors.accentLime,
                fontWeight: "700",
                fontSize: 13
              }}
            >
              {props.savedMessage}
            </Text>
          </View>
        )}

        {plan.objective.isMotionOrVideo ? (
          <View style={mobileStyles.card}>
            <Text
              style={{
                color: "#DDD6FE",
                fontSize: 13.5,
                fontWeight: "700"
              }}
            >
              Em breve
            </Text>
            <Text style={mobileStyles.uploadHintText}>
              Vídeo e animação chegam na próxima actualização.
            </Text>

            {plan.motionStoryboardBeats.map((beat) => (
              <View
                key={beat.step}
                style={{
                  borderRadius: 12,
                  padding: 12,
                  backgroundColor: STUDIO_TOKENS.colors.bgCard,
                  borderWidth: 1,
                  borderColor: STUDIO_TOKENS.colors.borderSubtle,
                  gap: 4
                }}
              >
                <Text
                  style={{
                    color: STUDIO_TOKENS.colors.inkPrimary,
                    fontSize: 13,
                    fontWeight: "700"
                  }}
                >
                  Plano {beat.step} · {beat.title} ({beat.timing})
                </Text>
                <Text style={mobileStyles.uploadHintText}>{beat.action}</Text>
              </View>
            ))}
          </View>
        ) : (
          <View style={mobileStyles.card}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {plan.variations.map((v, idx) => {
                const active = idx === variationIdx;
                return (
                  <Pressable
                    key={v.id}
                    onPress={() => setVariationIdx(idx)}
                    style={{
                      minHeight: 38,
                      paddingHorizontal: 12,
                      borderRadius: 999,
                      backgroundColor: active
                        ? STUDIO_TOKENS.colors.accentLime
                        : STUDIO_TOKENS.colors.bgCard,
                      justifyContent: "center"
                    }}
                  >
                    <Text
                      style={{
                        color: active
                          ? STUDIO_TOKENS.colors.accentLimeInk
                          : STUDIO_TOKENS.colors.inkPrimary,
                        fontSize: 12,
                        fontWeight: "700"
                      }}
                    >
                      {v.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {props.direction && (
              <View
                style={{
                  borderRadius: 14,
                  overflow: "hidden",
                  height: 220,
                  backgroundColor:
                    revision === "CLEAN_MINIMAL"
                      ? "#0E1117"
                      : DIRECTION_VISUAL_THEMES[props.direction.id].primaryHex,
                  borderWidth: 1,
                  borderColor: STUDIO_TOKENS.colors.borderSubtle,
                  justifyContent: "space-between",
                  padding: 14
                }}
              >
                {revision !== "CLEAN_MINIMAL" && (
                  <Image
                    source={getMobileDirectionImage(props.direction.id)}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      opacity: props.asset ? 0.22 : 0.65
                    }}
                    resizeMode="cover"
                  />
                )}

                {props.asset && (
                  <Image
                    source={{ uri: props.asset.uri }}
                    style={{
                      position: "absolute",
                      top: revision === "MORE_PRODUCT_FOCUS" ? 12 : 22,
                      left: 24,
                      right: 24,
                      bottom: 66
                    }}
                    resizeMode="contain"
                  />
                )}

                <View
                  style={{
                    alignSelf: "flex-start",
                    backgroundColor: STUDIO_TOKENS.colors.accentLime,
                    borderRadius: 999,
                    paddingHorizontal: 10,
                    paddingVertical: 4
                  }}
                >
                  <Text
                    style={{
                      color: STUDIO_TOKENS.colors.accentLimeInk,
                      fontSize: 10.5,
                      fontWeight: "800"
                    }}
                  >
                    {activeVariation.angleTag.toUpperCase()}
                  </Text>
                </View>

                <View
                  style={{
                    backgroundColor:
                      revision === "HIGH_CONTRAST"
                        ? "rgba(6, 8, 12, 0.94)"
                        : "rgba(10, 13, 18, 0.8)",
                    borderRadius: 10,
                    padding: 10,
                    gap: 2
                  }}
                >
                  <Text
                    numberOfLines={1}
                    style={{
                      color: "#FFFFFF",
                      fontSize: 15.5,
                      fontWeight: "800"
                    }}
                  >
                    {props.draft.productOrBrandName.trim() ||
                      props.draft.userIntentPrompt?.trim() ||
                      plan.objective.label}
                  </Text>
                  <Text
                    numberOfLines={1}
                    style={{
                      color: STUDIO_TOKENS.colors.inkSecondary,
                      fontSize: 12
                    }}
                  >
                    {props.draft.offerOrHeadlineHint.trim() ||
                      plan.objective.label}
                  </Text>
                </View>
              </View>
            )}

            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {MOBILE_REVISIONS.map((rev) => {
                const active = revision === rev.id;
                return (
                  <Pressable
                    key={rev.id}
                    onPress={() =>
                      props.onChangeDraft({
                        ...props.draft,
                        revisionPreset: rev.id
                      })
                    }
                    style={{
                      minHeight: 38,
                      paddingHorizontal: 12,
                      borderRadius: 10,
                      borderWidth: 1,
                      borderColor: active
                        ? STUDIO_TOKENS.colors.accentLime
                        : STUDIO_TOKENS.colors.borderSubtle,
                      backgroundColor: STUDIO_TOKENS.colors.bgCard,
                      justifyContent: "center"
                    }}
                  >
                    <Text
                      style={{
                        color: active
                          ? STUDIO_TOKENS.colors.accentLime
                          : STUDIO_TOKENS.colors.inkSecondary,
                        fontSize: 12,
                        fontWeight: "600"
                      }}
                    >
                      {rev.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}

        <View style={mobileStyles.card}>
          <View style={{ gap: 4 }}>
            <Text style={mobileStyles.fieldLabel}>O que queres mudar?</Text>
            <TextInput
              value={props.draft.userIntentPrompt ?? ""}
              onChangeText={(t) =>
                props.onChangeDraft({
                  ...props.draft,
                  userIntentPrompt: t
                })
              }
              placeholder="Ex: Um visual mais moderno"
              placeholderTextColor={STUDIO_TOKENS.colors.inkMuted}
              style={[
                mobileStyles.fieldCard,
                { minHeight: 46, color: STUDIO_TOKENS.colors.inkPrimary }
              ]}
            />
          </View>

          <View style={{ gap: 4 }}>
            <Text style={mobileStyles.fieldLabel}>Título na imagem</Text>
            <TextInput
              value={props.draft.productOrBrandName}
              onChangeText={(t) =>
                props.onChangeDraft({
                  ...props.draft,
                  productOrBrandName: t
                })
              }
              placeholder="Ex: Café Monte Verde"
              placeholderTextColor={STUDIO_TOKENS.colors.inkMuted}
              style={[
                mobileStyles.fieldCard,
                { minHeight: 46, color: STUDIO_TOKENS.colors.inkPrimary }
              ]}
            />
          </View>

          <View style={{ gap: 4 }}>
            <Text style={mobileStyles.fieldLabel}>Oferta ou detalhe</Text>
            <TextInput
              value={props.draft.offerOrHeadlineHint}
              onChangeText={(t) =>
                props.onChangeDraft({
                  ...props.draft,
                  offerOrHeadlineHint: t
                })
              }
              placeholder="Ex: -20% hoje"
              placeholderTextColor={STUDIO_TOKENS.colors.inkMuted}
              style={[
                mobileStyles.fieldCard,
                { minHeight: 46, color: STUDIO_TOKENS.colors.inkPrimary }
              ]}
            />
          </View>

          <Pressable
            style={mobileStyles.btnSecondary}
            onPress={props.onBackToHome}
          >
            <Text style={mobileStyles.btnSecondaryText}>Trocar imagem</Text>
          </Pressable>
        </View>

        {attemptedSave && !readiness.ready && (
          <View style={mobileStyles.errorBanner}>
            {readiness.errors.map((err) => (
              <Text key={err} style={mobileStyles.errorBannerBody}>
                • {err}
              </Text>
            ))}
          </View>
        )}

        <Pressable
          style={mobileStyles.limeContinueBtn}
          onPress={() => {
            setAttemptedSave(true);
            if (readiness.ready) {
              props.onSaveSessionDraft();
            }
          }}
        >
          <Text style={mobileStyles.limeContinueText}>
            Guardar criação →
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export interface MobileProjectsScreenProps {
  readonly drafts: readonly StudioProjectDraft[];
  readonly onOpenDraft: (record: StudioProjectDraft) => void;
  readonly onDeleteDraft: (draftId: string) => void;
  readonly onApplyPreset: (preset: StudioInspirationPreset) => void;
}

export function MobileProjectsScreen(props: MobileProjectsScreenProps) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();

  const filtered = q
    ? props.drafts.filter(
        (d) =>
          d.title.toLowerCase().includes(q) ||
          d.objectiveLabel.toLowerCase().includes(q)
      )
    : props.drafts;

  return (
    <ScrollView
      contentContainerStyle={mobileStyles.scrollContent}
      keyboardShouldPersistTaps="handled"
    >
      <View>
        <Text style={mobileStyles.welcomeTitle}>Projectos</Text>
      </View>

      <View style={mobileStyles.fieldCard}>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Pesquisar projectos..."
          placeholderTextColor={STUDIO_TOKENS.colors.inkMuted}
          style={{
            flex: 1,
            color: STUDIO_TOKENS.colors.inkPrimary,
            fontSize: 14
          }}
        />
      </View>

      {filtered.length === 0 ? (
        <View style={mobileStyles.card}>
          <Text style={mobileStyles.sectionHeading}>
            {props.drafts.length === 0 ? "Sem projectos" : "Sem resultados"}
          </Text>

          {STUDIO_INSPIRATION_PRESETS.map((preset) => (
            <Pressable
              key={preset.presetId}
              style={{
                borderRadius: 14,
                overflow: "hidden",
                borderWidth: 1,
                borderColor: STUDIO_TOKENS.colors.borderSubtle,
                backgroundColor: STUDIO_TOKENS.colors.bgCard
              }}
              onPress={() => props.onApplyPreset(preset)}
            >
              <Image
                source={MOBILE_STUDIO_IMAGES[preset.imageKey]}
                style={{ width: "100%", height: 124 }}
                resizeMode="cover"
              />
              <View style={{ padding: 12, gap: 2 }}>
                <Text
                  style={{
                    color: STUDIO_TOKENS.colors.accentLime,
                    fontSize: 10.5,
                    fontWeight: "700"
                  }}
                >
                  EXEMPLO
                </Text>
                <Text
                  style={{
                    color: STUDIO_TOKENS.colors.inkPrimary,
                    fontSize: 14,
                    fontWeight: "700"
                  }}
                >
                  {preset.title}
                </Text>
                <Text style={mobileStyles.uploadHintText}>
                  {preset.subtitle}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      ) : (
        filtered.map((item) => (
          <View key={item.draftId} style={mobileStyles.card}>
            <Image
              source={
                item.asset
                  ? { uri: item.asset.uri }
                  : getMobileDirectionImage(item.directionId)
              }
              style={{ width: "100%", height: 140, borderRadius: 12 }}
              resizeMode="contain"
            />
            <Text
              style={{
                color: STUDIO_TOKENS.colors.accentLime,
                fontSize: 11,
                fontWeight: "700"
              }}
            >
              GUARDADO NESTA SESSÃO
            </Text>
            <Text style={mobileStyles.sectionHeading}>{item.title}</Text>
            <Text style={mobileStyles.uploadHintText}>
              {item.objectiveLabel}
            </Text>
            <View style={mobileStyles.buttonRow}>
              <Pressable
                style={mobileStyles.btnSecondary}
                onPress={() => props.onOpenDraft(item)}
              >
                <Text style={mobileStyles.btnSecondaryText}>Abrir</Text>
              </Pressable>
              <Pressable
                style={[
                  mobileStyles.btnSecondary,
                  { borderColor: "rgba(248,113,113,0.4)" }
                ]}
                onPress={() => props.onDeleteDraft(item.draftId)}
              >
                <Text style={{ color: "#FECACA", fontWeight: "600" }}>
                  Eliminar
                </Text>
              </Pressable>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

export interface MobileProfileScreenProps {
  readonly mobileEnv: MobileEnv;
  readonly apiBaseUrl: string;
  readonly onSaveApiBaseUrl: (nextUrl: string) => void;
  readonly health: BackendHealthResponse | null;
  readonly loading: boolean;
  readonly errorMessage: string | null;
  readonly onRefresh: () => void;
}

export function MobileProfileScreen(props: MobileProfileScreenProps) {
  const [urlDraft, setUrlDraft] = useState(props.apiBaseUrl);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={mobileStyles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View
          style={[
            mobileStyles.card,
            { flexDirection: "row", alignItems: "center", gap: 14 }
          ]}
        >
          <Image
            source={MOBILE_STUDIO_IMAGES["avatar-ana"]}
            style={{ width: 58, height: 58, borderRadius: 29 }}
          />
          <View style={{ flex: 1 }}>
            <Text style={mobileStyles.sectionHeading}>Ana Silva</Text>
            <Text style={mobileStyles.uploadHintText}>ARTFORGE AI Mobile</Text>
          </View>
        </View>

        <View style={mobileStyles.card}>
          <Text style={mobileStyles.sectionHeading}>Capacidades Actuais</Text>
          <Text style={mobileStyles.uploadHintText}>
            • Pré-visualização assistida e protecção de produto: Activa
          </Text>
          <Text style={mobileStyles.uploadHintText}>
            • Transformação generativa IA e vídeo/animação: Pendente de
            integração
          </Text>
        </View>

        <View style={mobileStyles.card}>
          <Text style={mobileStyles.sectionHeading}>Serviço Backend</Text>
          <Text style={mobileStyles.uploadHintText}>
            Estado:{" "}
            {props.loading
              ? "A verificar..."
              : props.health
                ? `Conectado (${props.health.runtimeMode})`
                : "Offline"}
          </Text>

          <TextInput
            value={urlDraft}
            onChangeText={setUrlDraft}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="http://192.168.0.101:8081"
            placeholderTextColor={STUDIO_TOKENS.colors.inkMuted}
            style={[
              mobileStyles.fieldCard,
              { minHeight: 48, color: STUDIO_TOKENS.colors.inkPrimary }
            ]}
          />

          {props.errorMessage && (
            <Text style={mobileStyles.errorBannerBody}>
              {props.errorMessage}
            </Text>
          )}

          <View style={mobileStyles.buttonRow}>
            <Pressable
              style={mobileStyles.btnSecondary}
              onPress={props.onRefresh}
            >
              <Text style={mobileStyles.btnSecondaryText}>Testar ligação</Text>
            </Pressable>
            <Pressable
              style={[
                mobileStyles.btnSecondary,
                {
                  backgroundColor: STUDIO_TOKENS.colors.accentLime,
                  borderColor: STUDIO_TOKENS.colors.accentLime
                }
              ]}
              onPress={() => {
                const cleaned = urlDraft.trim();
                if (cleaned) {
                  props.onSaveApiBaseUrl(cleaned);
                }
              }}
            >
              <Text
                style={{
                  color: STUDIO_TOKENS.colors.accentLimeInk,
                  fontWeight: "800",
                  fontSize: 13
                }}
              >
                Guardar URL
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
