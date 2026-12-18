import React, { useCallback, useState } from "react";
import {
  FlatList,
  Image,
  type ImageSourcePropType,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type ListRenderItemInfo
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import {
  CREATION_OBJECTIVES,
  type CreationObjectiveId,
  type CreationObjectiveOption,
  type LocalSelectedAsset,
  STUDIO_TOKENS,
  type StudioBriefDraft,
  validateLocalAssetPreview
} from "@artforge/shared";
import { MOBILE_STUDIO_IMAGES } from "../assets/mobileImages";
import { mobileStyles } from "../styles/theme";

function getMobileObjectiveImage(
  objectiveId: CreationObjectiveId
): ImageSourcePropType {
  switch (objectiveId) {
    case "IMPROVE_IMAGE":
      return MOBILE_STUDIO_IMAGES["dir-graphic-design"];
    case "CREATE_ADVERTISEMENT":
      return MOBILE_STUDIO_IMAGES["dir-corporate-ads"];
    case "TRANSFORM_DESIGN":
      return MOBILE_STUDIO_IMAGES["preset-serum"];
    case "CREATE_CAMPAIGN":
      return MOBILE_STUDIO_IMAGES["dir-performance-marketing"];
    case "ANIMATE_ART":
      return MOBILE_STUDIO_IMAGES["dir-micro-drama"];
    case "CREATE_VIDEO":
      return MOBILE_STUDIO_IMAGES["dir-cinematic-film"];
  }
}

export interface HomeCreateScreenProps {
  readonly asset: LocalSelectedAsset | null;
  readonly onSelectAsset: (asset: LocalSelectedAsset | null) => void;
  readonly referenceAsset: LocalSelectedAsset | null;
  readonly onSelectReferenceAsset: (asset: LocalSelectedAsset | null) => void;
  readonly draft: StudioBriefDraft;
  readonly onChangeDraft: (next: StudioBriefDraft) => void;
  readonly onSelectObjective: (objective: CreationObjectiveOption) => void;
  readonly errorMessage: string | null;
  readonly onRetryBackend: () => void;
  readonly onOpenEndpointSettings: () => void;
  readonly onContinue: () => void;
  readonly startErrors: readonly string[];
}

interface ObjectiveThumbProps {
  readonly item: CreationObjectiveOption;
  readonly selected: boolean;
  readonly onPress: (obj: CreationObjectiveOption) => void;
}

const ObjectiveThumbCard = React.memo(function ObjectiveThumbCard({
  item,
  selected,
  onPress
}: ObjectiveThumbProps) {
  return (
    <Pressable
      style={mobileStyles.directionThumbItem}
      onPress={() => onPress(item)}
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityState={{ selected }}
    >
      <View
        style={[
          mobileStyles.directionThumbFrame,
          selected && mobileStyles.directionThumbFrameActive
        ]}
      >
        <Image
          source={getMobileObjectiveImage(item.id)}
          style={mobileStyles.directionThumbImg}
          resizeMode="cover"
        />
      </View>
      <Text
        numberOfLines={2}
        style={[
          mobileStyles.directionThumbLabel,
          selected && mobileStyles.directionThumbLabelActive
        ]}
      >
        {item.label}
      </Text>
    </Pressable>
  );
});

function mapPickerAsset(
  picked: ImagePicker.ImagePickerAsset,
  source: "gallery" | "camera"
): LocalSelectedAsset {
  const fileName =
    picked.fileName ??
    picked.uri.split("/").pop() ??
    `criativo_${Date.now()}.jpg`;
  return {
    uri: picked.uri,
    fileName,
    mimeType: picked.mimeType ?? undefined,
    byteSize: picked.fileSize ?? undefined,
    width: picked.width,
    height: picked.height,
    source
  };
}

export function HomeCreateScreen(props: HomeCreateScreenProps) {
  const [imageSheetTarget, setImageSheetTarget] = useState<
    "PRIMARY" | "REFERENCE" | null
  >(null);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  const assetValidation = validateLocalAssetPreview(props.asset);

  const applyPickedAsset = (picked: LocalSelectedAsset) => {
    if (imageSheetTarget === "REFERENCE") {
      props.onSelectReferenceAsset(picked);
    } else {
      props.onSelectAsset(picked);
    }
  };

  const pickFromGallery = async () => {
    const target = imageSheetTarget;
    setImageSheetTarget(null);
    setPermissionError(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setPermissionError(
        "Permissão de galeria recusada. Activa o acesso às fotografias nas definições do telemóvel."
      );
      return;
    }
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 1
    });
    if (!res.canceled && res.assets[0]) {
      const mapped = mapPickerAsset(res.assets[0], "gallery");
      if (target === "REFERENCE") {
        props.onSelectReferenceAsset(mapped);
      } else {
        applyPickedAsset(mapped);
      }
    }
  };

  const captureWithCamera = async () => {
    const target = imageSheetTarget;
    setImageSheetTarget(null);
    setPermissionError(null);
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      setPermissionError(
        "Permissão de câmara recusada. Activa o acesso à câmara nas definições do telemóvel."
      );
      return;
    }
    const res = await ImagePicker.launchCameraAsync({
      mediaTypes: ["images"],
      allowsEditing: false,
      quality: 1
    });
    if (!res.canceled && res.assets[0]) {
      const mapped = mapPickerAsset(res.assets[0], "camera");
      if (target === "REFERENCE") {
        props.onSelectReferenceAsset(mapped);
      } else {
        applyPickedAsset(mapped);
      }
    }
  };

  const activeObjective =
    CREATION_OBJECTIVES.find((o) => o.id === props.draft.objectiveId) ??
    CREATION_OBJECTIVES[1]!;

  const onSelectObjective = props.onSelectObjective;
  const activeObjId = activeObjective.id;

  const renderObjectiveItem = useCallback(
    ({ item }: ListRenderItemInfo<CreationObjectiveOption>) => (
      <ObjectiveThumbCard
        item={item}
        selected={item.id === activeObjId}
        onPress={onSelectObjective}
      />
    ),
    [activeObjId, onSelectObjective]
  );

  const keyExtractor = useCallback(
    (item: CreationObjectiveOption) => item.id,
    []
  );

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
          <Text style={mobileStyles.welcomeTitle}>O que queres criar?</Text>
          <Text style={mobileStyles.welcomeSubtitle}>
            Envia uma imagem, diz o que queres e vê o resultado.
          </Text>
        </View>

        {props.errorMessage && (
          <View style={mobileStyles.errorBanner}>
            <Text style={mobileStyles.errorBannerTitle}>Backend offline</Text>
            <Text style={mobileStyles.errorBannerBody}>
              {props.errorMessage}
            </Text>
            <View style={mobileStyles.buttonRow}>
              <Pressable
                style={mobileStyles.btnSecondary}
                onPress={props.onRetryBackend}
              >
                <Text style={mobileStyles.btnSecondaryText}>
                  Tentar novamente
                </Text>
              </Pressable>
              <Pressable
                style={mobileStyles.btnSecondary}
                onPress={props.onOpenEndpointSettings}
              >
                <Text style={mobileStyles.btnSecondaryText}>
                  IP do servidor
                </Text>
              </Pressable>
            </View>
          </View>
        )}

        {props.asset ? (
          <View
            style={[
              mobileStyles.uploadDashedBox,
              {
                borderStyle: "solid",
                borderColor: "rgba(200, 249, 78, 0.5)",
                padding: 10,
                gap: 10
              }
            ]}
          >
            <Image
              source={{ uri: props.asset.uri }}
              style={{ width: "100%", height: 152, borderRadius: 10 }}
              resizeMode="contain"
            />
            <View
              style={{
                width: "100%",
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 8
              }}
            >
              <Text
                numberOfLines={1}
                style={{
                  flex: 1,
                  color: STUDIO_TOKENS.colors.inkSecondary,
                  fontSize: 12
                }}
              >
                {props.asset.fileName}
              </Text>
              <View style={{ flexDirection: "row", gap: 8 }}>
                <Pressable
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 12,
                    borderRadius: 10,
                    backgroundColor: STUDIO_TOKENS.colors.bgCard,
                    justifyContent: "center"
                  }}
                  onPress={() => setImageSheetTarget("PRIMARY")}
                >
                  <Text
                    style={{
                      color: STUDIO_TOKENS.colors.inkPrimary,
                      fontSize: 12,
                      fontWeight: "600"
                    }}
                  >
                    Substituir
                  </Text>
                </Pressable>
                <Pressable
                  style={{
                    minHeight: 44,
                    paddingHorizontal: 12,
                    borderRadius: 10,
                    backgroundColor: "rgba(127,29,29,0.35)",
                    justifyContent: "center"
                  }}
                  onPress={() => props.onSelectAsset(null)}
                >
                  <Text
                    style={{
                      color: "#FECACA",
                      fontSize: 12,
                      fontWeight: "600"
                    }}
                  >
                    Remover
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : (
          <Pressable
            style={mobileStyles.uploadDashedBox}
            onPress={() => setImageSheetTarget("PRIMARY")}
            accessibilityRole="button"
            accessibilityLabel="Adicionar imagem ou produto"
          >
            <View style={mobileStyles.uploadEmptyInner}>
              <View style={mobileStyles.uploadIconFrame}>
                <View style={mobileStyles.uploadIconInnerDot} />
                <View style={mobileStyles.uploadIconMountain} />
              </View>
              <Text style={mobileStyles.uploadTitleText}>
                Adicionar imagem
              </Text>
              <Text style={mobileStyles.uploadHintText}>
                Foto, anúncio ou logótipo
              </Text>
            </View>
          </Pressable>
        )}

        {props.referenceAsset ? (
          <View
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 10,
              backgroundColor: "rgba(200,249,78,0.08)",
              borderWidth: 1,
              borderColor: "rgba(200,249,78,0.35)"
            }}
          >
            <Text
              numberOfLines={1}
              style={{
                flex: 1,
                color: STUDIO_TOKENS.colors.inkPrimary,
                fontSize: 12
              }}
            >
              Referência: {props.referenceAsset.fileName}
            </Text>
            <Pressable
              onPress={() => props.onSelectReferenceAsset(null)}
              style={{ minHeight: 36, justifyContent: "center", paddingLeft: 10 }}
            >
              <Text
                style={{
                  color: STUDIO_TOKENS.colors.accentLime,
                  fontSize: 12,
                  fontWeight: "700"
                }}
              >
                Remover
              </Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => setImageSheetTarget("REFERENCE")}
            style={{ minHeight: 38, justifyContent: "center" }}
          >
            <Text
              style={{
                color: STUDIO_TOKENS.colors.inkSecondary,
                fontSize: 12,
                fontWeight: "600"
              }}
            >
              + Referência de estilo
            </Text>
          </Pressable>
        )}

        {(permissionError ||
          (props.asset && !assetValidation.readyForIntake)) && (
          <View style={mobileStyles.errorBanner}>
            <Text style={mobileStyles.errorBannerBody}>
              {permissionError ?? assetValidation.errors.join(" ")}
            </Text>
          </View>
        )}

        <View style={{ gap: 10 }}>
          <View style={mobileStyles.sectionRow}>
            <Text style={mobileStyles.sparkleMark}>✦</Text>
            <Text style={mobileStyles.sectionHeading}>
              Escolhe o que queres fazer
            </Text>
          </View>

          <FlatList
            data={CREATION_OBJECTIVES}
            horizontal
            showsHorizontalScrollIndicator={false}
            keyExtractor={keyExtractor}
            renderItem={renderObjectiveItem}
          />
        </View>

        <View style={mobileStyles.formStack}>
          <View style={mobileStyles.fieldCard}>
            <View style={mobileStyles.fieldBadgeIcon}>
              <Text style={mobileStyles.fieldBadgeGlyph}>✦</Text>
            </View>
            <View style={mobileStyles.fieldBody}>
              <Text style={mobileStyles.fieldLabel}>Diz o que queres</Text>
              <TextInput
                value={props.draft.userIntentPrompt ?? ""}
                onChangeText={(text) =>
                  props.onChangeDraft({
                    ...props.draft,
                    userIntentPrompt: text
                  })
                }
                placeholder="Ex: Deixa esta foto com aspecto de anúncio de luxo"
                placeholderTextColor={STUDIO_TOKENS.colors.inkMuted}
                maxLength={220}
                style={mobileStyles.fieldTextInput}
              />
            </View>
          </View>

          <View style={mobileStyles.fieldCard}>
            <View style={mobileStyles.fieldBadgeIcon}>
              <Text style={mobileStyles.fieldBadgeGlyph}>◈</Text>
            </View>
            <View style={mobileStyles.fieldBody}>
              <Text style={mobileStyles.fieldLabel}>
                Texto ou oferta (opcional)
              </Text>
              <TextInput
                value={props.draft.productOrBrandName}
                onChangeText={(text) =>
                  props.onChangeDraft({
                    ...props.draft,
                    productOrBrandName: text
                  })
                }
                placeholder="Ex: Café Monte Verde · -20% hoje"
                placeholderTextColor={STUDIO_TOKENS.colors.inkMuted}
                maxLength={120}
                style={mobileStyles.fieldTextInput}
              />
            </View>
          </View>
        </View>

        <Pressable
          style={mobileStyles.limeContinueBtn}
          onPress={props.onContinue}
          accessibilityRole="button"
          accessibilityLabel="Criar agora"
        >
          <Text style={mobileStyles.limeContinueText}>Criar agora →</Text>
        </Pressable>
      </ScrollView>

      <Modal
        visible={imageSheetTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setImageSheetTarget(null)}
      >
        <Pressable
          style={mobileStyles.sheetBackdrop}
          onPress={() => setImageSheetTarget(null)}
        >
          <View style={mobileStyles.sheetContainer}>
            <Text style={mobileStyles.sheetTitle}>
              {imageSheetTarget === "REFERENCE"
                ? "Adicionar referência visual ou logótipo"
                : "Adicionar imagem ou produto"}
            </Text>
            <Pressable
              style={mobileStyles.sheetOptionBtn}
              onPress={() => void pickFromGallery()}
            >
              <Text style={mobileStyles.sheetOptionTitle}>
                Escolher da Galeria
              </Text>
              <Text style={mobileStyles.sheetOptionHint}>
                Foto, imagem de IA, anúncio existente ou logótipo
              </Text>
            </Pressable>
            <Pressable
              style={mobileStyles.sheetOptionBtn}
              onPress={() => void captureWithCamera()}
            >
              <Text style={mobileStyles.sheetOptionTitle}>
                Fotografar com Câmara
              </Text>
              <Text style={mobileStyles.sheetOptionHint}>
                Capturar produto directamente com o telemóvel
              </Text>
            </Pressable>
            <Pressable
              style={mobileStyles.btnSecondary}
              onPress={() => setImageSheetTarget(null)}
            >
              <Text style={mobileStyles.btnSecondaryText}>Cancelar</Text>
            </Pressable>
          </View>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}
