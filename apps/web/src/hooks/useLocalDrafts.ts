import { useCallback, useState } from "react";
import {
  CREATION_OBJECTIVES,
  type CreativeDirectionCardDTO,
  DIRECTION_VISUAL_THEMES,
  type LocalSelectedAsset,
  STUDIO_TARGET_AUDIENCES,
  type StudioBriefDraft,
  type StudioProjectDraft,
  StudioProjectDraftSchema
} from "@artforge/shared";

const STORAGE_KEY = "artforge.studio.localDrafts.v1";

function loadStoredDrafts(): StudioProjectDraft[] {
  if (typeof window === "undefined") {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsedJson: unknown = JSON.parse(raw);
    if (!Array.isArray(parsedJson)) {
      return [];
    }
    const valid: StudioProjectDraft[] = [];
    for (const entry of parsedJson) {
      const check = StudioProjectDraftSchema.safeParse(entry);
      if (check.success) {
        valid.push(check.data);
      }
    }
    return valid;
  } catch {
    return [];
  }
}

function persistDrafts(drafts: readonly StudioProjectDraft[]): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(drafts));
  } catch {
    // Ignore localStorage quota exceeded errors gracefully
  }
}

export interface SaveLocalDraftInput {
  readonly existingDraftId?: string | null;
  readonly direction: CreativeDirectionCardDTO;
  readonly draft: StudioBriefDraft;
  readonly asset: LocalSelectedAsset | null;
  readonly referenceAsset?: LocalSelectedAsset | null;
  readonly generationStatus?: "READY" | "PRODUCED";
  readonly lastProductionJobId?: string | null;
}

export function useLocalDrafts() {
  const [drafts, setDrafts] = useState<readonly StudioProjectDraft[]>(() =>
    loadStoredDrafts()
  );

  const saveDraft = useCallback(
    (input: SaveLocalDraftInput): StudioProjectDraft => {
      const nowIso = new Date().toISOString();
      const theme = DIRECTION_VISUAL_THEMES[input.direction.id];
      const objective = CREATION_OBJECTIVES.find(
        (o) => o.id === input.draft.objectiveId
      );
      const audience = STUDIO_TARGET_AUDIENCES.find(
        (a) => a.id === input.draft.targetAudienceId
      );

      const fallbackTitle =
        input.draft.userIntentPrompt?.trim().slice(0, 60) ||
        objective?.label ||
        "Criação ARTFORGE";
      const cleanTitle =
        input.draft.productOrBrandName.trim() || fallbackTitle;
      const draftId =
        input.existingDraftId ||
        `draft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

      const existing = drafts.find((d) => d.draftId === draftId);
      const resolvedJobId =
        input.lastProductionJobId ?? existing?.lastProductionJobId;
      const resolvedStatus =
        input.generationStatus ?? (resolvedJobId ? "PRODUCED" : "READY");

      const candidate: StudioProjectDraft = StudioProjectDraftSchema.parse({
        draftId,
        title: cleanTitle.slice(0, 120),
        directionId: input.direction.id,
        directionTitlePt: objective?.label ?? theme.ptTitle,
        objectiveId:
          objective?.id ?? (input.draft.objectiveId || "CREATE_ADVERTISEMENT"),
        objectiveLabel: objective?.label ?? "Criar publicidade",
        targetAudienceId:
          audience?.id ?? (input.draft.targetAudienceId || "BROAD_LIFESTYLE"),
        targetAudienceLabel: audience?.label ?? "Público Geral & Lifestyle",
        userIntentPrompt: input.draft.userIntentPrompt?.trim() ?? "",
        materialKind: input.draft.materialKind ?? "PRODUCT_PHOTO",
        referenceAsset: input.referenceAsset ?? null,
        targetAspectRatios:
          input.draft.targetAspectRatios.length > 0
            ? [...input.draft.targetAspectRatios]
            : [input.direction.defaultAspectRatio],
        qualityTier: input.draft.qualityTier,
        offerOrHeadlineHint: input.draft.offerOrHeadlineHint.trim(),
        storyPremiseHint: input.draft.storyPremiseHint.trim(),
        asset: input.asset,
        persistenceScope: "LOCAL_ONLY",
        generationStatus: resolvedStatus,
        lastProductionJobId: resolvedJobId,
        createdAtIso: existing?.createdAtIso ?? nowIso,
        updatedAtIso: nowIso
      });

      setDrafts((prev) => {
        const hasPrev = prev.some((d) => d.draftId === draftId);
        const next = hasPrev
          ? prev.map((d) => (d.draftId === draftId ? candidate : d))
          : [candidate, ...prev];
        persistDrafts(next);
        return next;
      });

      return candidate;
    },
    [drafts]
  );

  const deleteDraft = useCallback((draftId: string) => {
    setDrafts((prev) => {
      const next = prev.filter((d) => d.draftId !== draftId);
      persistDrafts(next);
      return next;
    });
  }, []);

  const duplicateDraft = useCallback((draftId: string) => {
    setDrafts((prev) => {
      const source = prev.find((d) => d.draftId === draftId);
      if (!source) {
        return prev;
      }
      const nowIso = new Date().toISOString();
      const copy: StudioProjectDraft = {
        ...source,
        draftId: `draft_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
        title: `${source.title} (Cópia)`.slice(0, 120),
        createdAtIso: nowIso,
        updatedAtIso: nowIso
      };
      const next = [copy, ...prev];
      persistDrafts(next);
      return next;
    });
  }, []);

  const clearAllDrafts = useCallback(() => {
    setDrafts([]);
    persistDrafts([]);
  }, []);

  return {
    drafts,
    saveDraft,
    deleteDraft,
    duplicateDraft,
    clearAllDrafts
  };
}
