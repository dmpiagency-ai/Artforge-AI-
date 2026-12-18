import { z } from "zod";
import type { CreativeDirectionCardDTO } from "../contracts/creative-direction-card.js";
import {
  AspectRatioSchema,
  type AspectRatio,
  CreativeDirectionIdSchema,
  type CreativeDirectionId,
  QualityTierSchema,
  type QualityTier
} from "../domain/enums.js";
import {
  type JobRequestInput,
  JobRequestInputSchema
} from "../schemas/job-quality-usage.js";

export type StudioStepId = "INTAKE" | "DIRECTIONS" | "BRIEFING" | "REVIEW";

export interface StudioStepDefinition {
  readonly id: StudioStepId;
  readonly index: number;
  readonly shortLabel: string;
  readonly title: string;
  readonly subtitle: string;
}

export const STUDIO_STEPS: readonly StudioStepDefinition[] = [
  {
    id: "INTAKE",
    index: 1,
    shortLabel: "Upload",
    title: "Source Asset",
    subtitle: "Select product photo & inspect resolution"
  },
  {
    id: "DIRECTIONS",
    index: 2,
    shortLabel: "Direction",
    title: "Creative Direction",
    subtitle: "Choose one of five studio profiles"
  },
  {
    id: "BRIEFING",
    index: 3,
    shortLabel: "Brief",
    title: "Format & Brand Brief",
    subtitle: "Aspect ratios, tier & optional brand cues"
  },
  {
    id: "REVIEW",
    index: 4,
    shortLabel: "Review",
    title: "Review & Status",
    subtitle: "Verified contract & backend readiness"
  }
];

export interface LocalSelectedAsset {
  readonly uri: string;
  readonly fileName: string;
  readonly mimeType?: string;
  readonly byteSize?: number;
  readonly width?: number;
  readonly height?: number;
  readonly source: "file-picker" | "gallery" | "camera";
}

export interface LocalAssetPreviewValidation {
  readonly hasAsset: boolean;
  readonly readyForIntake: boolean;
  readonly warnings: readonly string[];
  readonly errors: readonly string[];
}

export const MAX_CLIENT_IMAGE_BYTES = 25 * 1024 * 1024;
export const MIN_CLIENT_DIMENSION_PX = 512;
export const MAX_CLIENT_DIMENSION_PX = 8192;

const ALLOWED_CLIENT_EXTENSIONS = [".png", ".jpg", ".jpeg", ".webp"] as const;

export function validateLocalAssetPreview(
  asset: LocalSelectedAsset | null
): LocalAssetPreviewValidation {
  if (!asset) {
    return {
      hasAsset: false,
      readyForIntake: false,
      warnings: [],
      errors: ["Select a PNG, JPEG, or WebP product image to begin."]
    };
  }

  const errors: string[] = [];
  const warnings: string[] = [];

  const lowerName = asset.fileName.trim().toLowerCase();
  const hasAllowedExt = ALLOWED_CLIENT_EXTENSIONS.some((ext) =>
    lowerName.endsWith(ext)
  );
  if (!hasAllowedExt) {
    warnings.push(
      `Filename "${asset.fileName}" does not end in .png, .jpg, .jpeg, or .webp; server magic-byte inspection will determine eligibility.`
    );
  }

  if (typeof asset.byteSize === "number") {
    if (asset.byteSize <= 0) {
      errors.push("Selected file appears to be empty.");
    } else if (asset.byteSize > MAX_CLIENT_IMAGE_BYTES) {
      errors.push(
        `File size (${(asset.byteSize / (1024 * 1024)).toFixed(1)} MB) exceeds the 25 MB intake limit.`
      );
    }
  }

  if (typeof asset.width === "number" && typeof asset.height === "number") {
    if (
      asset.width < MIN_CLIENT_DIMENSION_PX ||
      asset.height < MIN_CLIENT_DIMENSION_PX
    ) {
      errors.push(
        `Image resolution (${asset.width}x${asset.height}) is below the 512x512 minimum.`
      );
    } else if (
      asset.width > MAX_CLIENT_DIMENSION_PX ||
      asset.height > MAX_CLIENT_DIMENSION_PX
    ) {
      errors.push(
        `Image resolution (${asset.width}x${asset.height}) exceeds the 8192x8192 maximum.`
      );
    }
  } else {
    warnings.push(
      "Pixel dimensions could not be read locally; backend Gate 3 will verify dimensions before processing."
    );
  }

  return {
    hasAsset: true,
    readyForIntake: errors.length === 0,
    warnings,
    errors
  };
}

export type CreationObjectiveId =
  | "IMPROVE_IMAGE"
  | "CREATE_ADVERTISEMENT"
  | "TRANSFORM_DESIGN"
  | "CREATE_CAMPAIGN"
  | "ANIMATE_ART"
  | "CREATE_VIDEO";

export const CreationObjectiveIdSchema = z.enum([
  "IMPROVE_IMAGE",
  "CREATE_ADVERTISEMENT",
  "TRANSFORM_DESIGN",
  "CREATE_CAMPAIGN",
  "ANIMATE_ART",
  "CREATE_VIDEO"
]);

export type UserMaterialKind =
  | "PRODUCT_PHOTO"
  | "EXISTING_AI_IMAGE"
  | "EXISTING_AD_OR_DESIGN"
  | "LOGO_OR_BRAND_MARK";

export const USER_MATERIAL_KINDS: ReadonlyArray<{
  readonly id: UserMaterialKind;
  readonly label: string;
}> = [
  { id: "PRODUCT_PHOTO", label: "Foto de produto" },
  { id: "EXISTING_AI_IMAGE", label: "Imagem de outra IA" },
  { id: "EXISTING_AD_OR_DESIGN", label: "Anúncio ou design actual" },
  { id: "LOGO_OR_BRAND_MARK", label: "Logótipo ou marca" }
];

export type CapabilityAvailability =
  | "LOCAL_ASSISTED_PREVIEW"
  | "ACTIVE_INTERACTIVE_ENGINE"
  | "PLANNING_ONLY_PENDING_ENGINE";

export interface CreationObjectiveOption {
  readonly id: CreationObjectiveId;
  readonly label: string;
  readonly description: string;
  readonly mappedDirectionId: CreativeDirectionId;
  readonly availability: CapabilityAvailability;
  readonly statusNote: string;
  readonly producesCampaignVariations: boolean;
  readonly isMotionOrVideo: boolean;
}

export const CREATION_OBJECTIVES: readonly CreationObjectiveOption[] = [
  {
    id: "IMPROVE_IMAGE",
    label: "Melhorar imagem",
    description:
      "Retoque de luz, cor e nitidez de estúdio mantendo o produto original intacto.",
    mappedDirectionId: "ARTISTIC_GRAPHIC_DESIGN",
    availability: "ACTIVE_INTERACTIVE_ENGINE",
    statusNote: "Motor de retoque e direcção de arte activo",
    producesCampaignVariations: false,
    isMotionOrVideo: false
  },
  {
    id: "CREATE_ADVERTISEMENT",
    label: "Criar anúncio",
    description:
      "Transforma a imagem numa peça publicitária pronta a publicar com copy e destaque.",
    mappedDirectionId: "CORPORATE_CREATIVE_ADS",
    availability: "ACTIVE_INTERACTIVE_ENGINE",
    statusNote: "Composição publicitária e copy IA activos",
    producesCampaignVariations: false,
    isMotionOrVideo: false
  },
  {
    id: "TRANSFORM_DESIGN",
    label: "Refazer design",
    description:
      "Reorganiza anúncios ou artes existentes com hierarquia editorial limpa e contraste.",
    mappedDirectionId: "ARTISTIC_GRAPHIC_DESIGN",
    availability: "ACTIVE_INTERACTIVE_ENGINE",
    statusNote: "Redesign editorial e harmonização de paleta activos",
    producesCampaignVariations: false,
    isMotionOrVideo: false
  },
  {
    id: "CREATE_CAMPAIGN",
    label: "Criar campanha",
    description:
      "Produz um pack coordenado para Feed (1:1), Anúncio (4:5) e Stories (9:16).",
    mappedDirectionId: "PERFORMANCE_MARKETING",
    availability: "ACTIVE_INTERACTIVE_ENGINE",
    statusNote: "Pack multi-formato com exportação coordenada activo",
    producesCampaignVariations: true,
    isMotionOrVideo: false
  },
  {
    id: "ANIMATE_ART",
    label: "Animar arte",
    description:
      "Dá movimento cinemático, luz dinâmica e entrada de texto a imagens e logótipos.",
    mappedDirectionId: "CORPORATE_CREATIVE_ADS",
    availability: "ACTIVE_INTERACTIVE_ENGINE",
    statusNote: "Estúdio de animação interactivo e exportação WebM activos",
    producesCampaignVariations: false,
    isMotionOrVideo: true
  },
  {
    id: "CREATE_VIDEO",
    label: "Criar vídeo",
    description:
      "Cria vídeos comerciais em 4 cenas com guião editável, câmara suave e exportação.",
    mappedDirectionId: "CINEMATIC_PRODUCT_FILM",
    availability: "ACTIVE_INTERACTIVE_ENGINE",
    statusNote: "Estúdio de vídeo comercial em 4 cenas e exportação WebM activos",
    producesCampaignVariations: false,
    isMotionOrVideo: true
  }
];

export interface StudioSelectOption {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
}

export const STUDIO_OBJECTIVES: readonly StudioSelectOption[] =
  CREATION_OBJECTIVES.map((obj) => ({
    id: obj.id,
    label: obj.label,
    hint: obj.description
  }));

export const STUDIO_TARGET_AUDIENCES: readonly StudioSelectOption[] = [
  {
    id: "PREMIUM_LUXURY",
    label: "Consumidores Premium & Luxo",
    hint: "Valorizam detalhe artesanal, sobriedade e estética editorial"
  },
  {
    id: "GENZ_MILLENNIAL",
    label: "Jovens Adultos & Criadores (18–34)",
    hint: "Dinâmica rápida, energia visual e formatos mobile-first"
  },
  {
    id: "ECOMMERCE_SHOPPERS",
    label: "Compradores Online & D2C",
    hint: "Procuram clareza de produto, proposta de valor e confiança"
  },
  {
    id: "B2B_DECISION_MAKERS",
    label: "Decisores B2B & Executivos",
    hint: "Rigor corporativo, credibilidade técnica e precisão"
  },
  {
    id: "BROAD_LIFESTYLE",
    label: "Público Geral & Lifestyle",
    hint: "Comunicação acessível, aspiracional e quotidiana"
  }
];

export type SimpleRevisionPreset =
  | "BALANCED"
  | "MORE_PRODUCT_FOCUS"
  | "HIGH_CONTRAST"
  | "CLEAN_MINIMAL";

export interface StudioBriefDraft {
  readonly targetAspectRatios: readonly AspectRatio[];
  readonly qualityTier: QualityTier;
  readonly productOrBrandName: string;
  readonly objectiveId?: string;
  readonly targetAudienceId?: string;
  readonly userIntentPrompt?: string;
  readonly materialKind?: UserMaterialKind;
  readonly revisionPreset?: SimpleRevisionPreset;
  readonly offerOrHeadlineHint: string;
  readonly storyPremiseHint: string;
  readonly paletteOverridesHex: readonly string[];
}

export function createInitialBriefDraft(
  direction?: CreativeDirectionCardDTO | null
): StudioBriefDraft {
  return {
    targetAspectRatios: direction ? [direction.defaultAspectRatio] : ["1:1"],
    qualityTier: "STANDARD",
    productOrBrandName: "",
    objectiveId: "CREATE_ADVERTISEMENT",
    targetAudienceId: "BROAD_LIFESTYLE",
    userIntentPrompt: "",
    materialKind: "PRODUCT_PHOTO",
    revisionPreset: "BALANCED",
    offerOrHeadlineHint: "",
    storyPremiseHint: "",
    paletteOverridesHex: []
  };
}

export interface StudioBriefValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly parsedInput?: JobRequestInput;
}

export function validateStudioBriefDraft(
  draft: StudioBriefDraft,
  direction: CreativeDirectionCardDTO | null
): StudioBriefValidationResult {
  const errors: string[] = [];

  if (!direction) {
    return {
      valid: false,
      errors: ["Select a Creative Direction before finalizing the studio brief."]
    };
  }

  if (draft.targetAspectRatios.length === 0) {
    errors.push("Select at least one target aspect ratio.");
  } else {
    const unsupported = draft.targetAspectRatios.filter(
      (ratio) => !direction.supportedAspectRatios.includes(ratio)
    );
    if (unsupported.length > 0) {
      errors.push(
        `Aspect ratio(s) ${unsupported.join(", ")} are not supported by ${direction.title}.`
      );
    }
  }

  const trimmedBrand = draft.productOrBrandName.trim();
  const trimmedOffer = draft.offerOrHeadlineHint.trim();
  const trimmedStory = draft.storyPremiseHint.trim();
  const cleanedPalette = draft.paletteOverridesHex
    .map((h) => h.trim())
    .filter((h) => h.length > 0);

  const candidate: JobRequestInput = {
    targetAspectRatios: [...draft.targetAspectRatios],
    qualityTier: draft.qualityTier,
    ...(trimmedBrand ? { productOrBrandName: trimmedBrand } : {}),
    ...(direction.optionalInputsConfig.supportsOfferCopy && trimmedOffer
      ? { offerOrHeadlineHint: trimmedOffer }
      : {}),
    ...(direction.optionalInputsConfig.supportsStoryPremiseHint && trimmedStory
      ? { storyPremiseHint: trimmedStory }
      : {}),
    ...(direction.optionalInputsConfig.supportsBrandPalette &&
    cleanedPalette.length > 0
      ? { paletteOverridesHex: cleanedPalette }
      : {})
  };

  const parsed = JobRequestInputSchema.safeParse(candidate);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const pathLabel = issue.path.join(".") || "brief";
      errors.push(`${pathLabel}: ${issue.message}`);
    }
  }

  if (errors.length > 0 || !parsed.success) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: [],
    parsedInput: parsed.data
  };
}

export interface StudioCreationReadiness {
  readonly ready: boolean;
  readonly errors: readonly string[];
}

export function validateStudioCreationForm(params: {
  readonly asset: LocalSelectedAsset | null;
  readonly direction: CreativeDirectionCardDTO | null;
  readonly draft: StudioBriefDraft;
}): StudioCreationReadiness {
  const errors: string[] = [];

  if (!params.asset) {
    errors.push(
      "Adiciona uma imagem, foto de produto, anúncio actual ou logótipo."
    );
  } else {
    const assetCheck = validateLocalAssetPreview(params.asset);
    if (!assetCheck.readyForIntake) {
      errors.push(...assetCheck.errors);
    }
  }

  const hasBrand = Boolean(params.draft.productOrBrandName.trim());
  const hasNaturalIntent = Boolean(params.draft.userIntentPrompt?.trim());
  if (!hasBrand && !hasNaturalIntent) {
    errors.push(
      "Indica o nome do produto/marca ou descreve em palavras simples o que pretendes."
    );
  }

  if (!params.draft.objectiveId?.trim()) {
    errors.push("Escolhe o que gostarias de transformar.");
  }

  if (!params.direction) {
    errors.push("A aguardar sincronização dos estilos criativos.");
  } else {
    const briefCheck = validateStudioBriefDraft(params.draft, params.direction);
    if (!briefCheck.valid) {
      errors.push(...briefCheck.errors);
    }
  }

  return {
    ready: errors.length === 0,
    errors
  };
}

export interface AutomaticCreativePlan {
  readonly objective: CreationObjectiveOption;
  readonly recommendedDirectionId: CreativeDirectionId;
  readonly conceptSummaryPt: string;
  readonly lightingAndColorSummaryPt: string;
  readonly compositionProtectionNotePt: string;
  readonly variations: ReadonlyArray<{
    readonly id: string;
    readonly label: string;
    readonly aspectRatio: AspectRatio;
    readonly angleTag: string;
  }>;
  readonly motionStoryboardBeats: ReadonlyArray<{
    readonly step: number;
    readonly title: string;
    readonly timing: string;
    readonly action: string;
  }>;
}

/**
 * Internal Creative Orchestrator (invisible to end users):
 * Translates simple user objectives and natural-language requests into an
 * automatic art-direction and variation plan without requiring design skills.
 */
export function resolveAutomaticCreativePlan(params: {
  readonly objectiveId?: string;
  readonly userIntentPrompt?: string;
  readonly materialKind?: UserMaterialKind;
  readonly hasReferenceAsset?: boolean;
}): AutomaticCreativePlan {
  const promptLower = (params.userIntentPrompt ?? "").toLowerCase();

  let matchedObjective =
    CREATION_OBJECTIVES.find((o) => o.id === params.objectiveId) ??
    CREATION_OBJECTIVES[1]!;

  // If user didn't explicitly pick a specialized objective, infer helpful upgrades from natural language
  if (!params.objectiveId) {
    if (/v[ií]deo|filme|reel|tiktok|hist[oó]ria/.test(promptLower)) {
      matchedObjective =
        CREATION_OBJECTIVES.find((o) => o.id === "CREATE_VIDEO") ??
        matchedObjective;
    } else if (/anima|movimento|logo animado|motion/.test(promptLower)) {
      matchedObjective =
        CREATION_OBJECTIVES.find((o) => o.id === "ANIMATE_ART") ??
        matchedObjective;
    } else if (/campanha|v[aá]rios|formatos|conjunto/.test(promptLower)) {
      matchedObjective =
        CREATION_OBJECTIVES.find((o) => o.id === "CREATE_CAMPAIGN") ??
        matchedObjective;
    }
  }

  let recommendedDirectionId: CreativeDirectionId =
    matchedObjective.mappedDirectionId;
  if (
    matchedObjective.id === "CREATE_VIDEO" &&
    /hist[oó]ria|narrativa|pessoa|emo[cç]/.test(promptLower)
  ) {
    recommendedDirectionId = "MICRO_DRAMA_PRODUCT_STORY";
  }

  const materialNote =
    params.materialKind === "EXISTING_AI_IMAGE"
      ? "Correcção de enquadramento, contraste e acabamento sobre imagem de IA existente."
      : params.materialKind === "EXISTING_AD_OR_DESIGN"
        ? "Reorganização de hierarquia visual, limpeza de ruído e reforço da mensagem comercial."
        : params.materialKind === "LOGO_OR_BRAND_MARK"
          ? "Preservação integral das proporções e cores originais do logótipo."
          : "Preservação integral da identidade do produto, embalagem e rótulos.";

  const referenceNote = params.hasReferenceAsset
    ? " Harmonia cromática e atmosfera alinhadas com a referência visual fornecida, sem cópia directa."
    : " Iluminação de estúdio e contraste equilibrados automaticamente.";

  const variations: AutomaticCreativePlan["variations"] =
    matchedObjective.producesCampaignVariations
      ? [
          {
            id: "var-feed",
            label: "Feed",
            aspectRatio: "1:1",
            angleTag: "Destaque"
          },
          {
            id: "var-vertical",
            label: "Anúncio",
            aspectRatio: "4:5",
            angleTag: "Oferta"
          },
          {
            id: "var-stories",
            label: "Stories",
            aspectRatio: "9:16",
            angleTag: "Stories"
          }
        ]
      : [
          {
            id: "var-primary",
            label: "Feed",
            aspectRatio: "1:1",
            angleTag: "Destaque"
          },
          {
            id: "var-social",
            label: "Vertical",
            aspectRatio: "4:5",
            angleTag: "Anúncio"
          },
          {
            id: "var-wide",
            label: "Horizontal",
            aspectRatio: "16:9",
            angleTag: "Capa"
          }
        ];

  const motionStoryboardBeats: AutomaticCreativePlan["motionStoryboardBeats"] =
    matchedObjective.isMotionOrVideo
      ? [
          {
            step: 1,
            title: "Abertura",
            timing: "0–2s",
            action: "Entrada suave de luz sobre a tua imagem."
          },
          {
            step: 2,
            title: "Destaque",
            timing: "2–5s",
            action: "Foco nítido no produto sem alterar detalhes."
          },
          {
            step: 3,
            title: "Mensagem",
            timing: "5–8s",
            action: "Título e oferta aparecem com leitura clara."
          },
          {
            step: 4,
            title: "Fecho",
            timing: "8–10s",
            action: "Assinatura final da tua marca."
          }
        ]
      : [];

  return {
    objective: matchedObjective,
    recommendedDirectionId,
    conceptSummaryPt: matchedObjective.description,
    lightingAndColorSummaryPt: `${materialNote}${referenceNote}`,
    compositionProtectionNotePt:
      "Identidade original do produto, logótipo e informação comercial protegidas sem distorção.",
    variations,
    motionStoryboardBeats
  };
}

export const LocalSelectedAssetSchema = z.object({
  uri: z.string().min(1),
  fileName: z.string().min(1),
  mimeType: z.string().optional(),
  byteSize: z.number().nonnegative().optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  source: z.enum(["file-picker", "gallery", "camera"])
});

export const StudioProjectDraftSchema = z.object({
  draftId: z.string().min(1),
  title: z.string().min(1).max(120),
  directionId: CreativeDirectionIdSchema,
  directionTitlePt: z.string().min(1),
  objectiveId: z.string().min(1),
  objectiveLabel: z.string().min(1),
  targetAudienceId: z.string().min(1),
  targetAudienceLabel: z.string().min(1),
  userIntentPrompt: z.string().optional(),
  materialKind: z
    .enum([
      "PRODUCT_PHOTO",
      "EXISTING_AI_IMAGE",
      "EXISTING_AD_OR_DESIGN",
      "LOGO_OR_BRAND_MARK"
    ])
    .optional(),
  referenceAsset: LocalSelectedAssetSchema.nullable().optional(),
  targetAspectRatios: z.array(AspectRatioSchema).min(1),
  qualityTier: QualityTierSchema,
  offerOrHeadlineHint: z.string(),
  storyPremiseHint: z.string(),
  asset: LocalSelectedAssetSchema.nullable(),
  persistenceScope: z.literal("LOCAL_ONLY"),
  generationStatus: z.enum([
    "AWAITING_PHASE_INTEGRATION",
    "READY",
    "PRODUCED"
  ]),
  lastProductionJobId: z.string().min(1).optional(),
  createdAtIso: z.iso.datetime(),
  updatedAtIso: z.iso.datetime()
});
export type StudioProjectDraft = z.infer<typeof StudioProjectDraftSchema>;

export type ShowcasePresetImageKey =
  | "preset-serum"
  | "preset-sneaker"
  | "preset-can";

export interface StudioInspirationPreset {
  readonly presetId: string;
  readonly title: string;
  readonly subtitle: string;
  readonly directionId: CreativeDirectionId;
  readonly objectiveId: string;
  readonly targetAudienceId: string;
  readonly productOrBrandName: string;
  readonly offerOrHeadlineHint: string;
  readonly storyPremiseHint: string;
  readonly imageKey: ShowcasePresetImageKey;
}

export const STUDIO_INSPIRATION_PRESETS: readonly StudioInspirationPreset[] = [
  {
    presetId: "preset-botanical-serum",
    title: "Sérum Botânico Aura",
    subtitle: "Criar publicidade · Produto em destaque",
    directionId: "CORPORATE_CREATIVE_ADS",
    objectiveId: "CREATE_ADVERTISEMENT",
    targetAudienceId: "PREMIUM_LUXURY",
    productOrBrandName: "Aura Botanical Elixir",
    offerOrHeadlineHint: "Essência natural · 20% na primeira compra",
    storyPremiseHint: "Destacar o frasco original num ambiente limpo e elegante com boa leitura.",
    imageKey: "preset-serum"
  },
  {
    presetId: "preset-neon-sneaker",
    title: "Velocity Pro Runner",
    subtitle: "Criar uma campanha · 3 formatos coordenados",
    directionId: "PERFORMANCE_MARKETING",
    objectiveId: "CREATE_CAMPAIGN",
    targetAudienceId: "GENZ_MILLENNIAL",
    productOrBrandName: "Velocity Pro Midnight",
    offerOrHeadlineHint: "Conforto leve para treino diário · Envio 24h",
    storyPremiseHint: "Criar variações coordenadas para feed e stories com energia desportiva.",
    imageKey: "preset-sneaker"
  },
  {
    presetId: "preset-citrus-splash",
    title: "Solstice Citrus Craft",
    subtitle: "Melhorar uma imagem · Acabamento comercial",
    directionId: "ARTISTIC_GRAPHIC_DESIGN",
    objectiveId: "IMPROVE_IMAGE",
    targetAudienceId: "BROAD_LIFESTYLE",
    productOrBrandName: "Solstice Citrus Natural",
    offerOrHeadlineHint: "100% fruta fresca · Zero açúcar adicionado",
    storyPremiseHint: "Transformar a imagem numa apresentação refrescante e profissional.",
    imageKey: "preset-can"
  }
];
