import type { Firestore } from "firebase-admin/firestore";
import {
  type CreativeDirectionCardDTO,
  CreativeDirectionCardDTOSchema,
  type CreativeDirectionCatalogResponse,
  CreativeDirectionCatalogResponseSchema
} from "@artforge/shared";
import { PUBLIC_CREATIVE_DIRECTION_CARDS } from "../directions/catalog-data.js";
import { stripUndefinedDeep } from "../persistence/firestore-serialize.js";

export interface CreativeDirectionCatalogStore {
  listPublicCards(): Promise<CreativeDirectionCardDTO[]>;
  getPublicCardBySlug(slug: string): Promise<CreativeDirectionCardDTO | null>;
}

export class StaticCreativeDirectionCatalogStore
  implements CreativeDirectionCatalogStore
{
  private readonly cards: readonly CreativeDirectionCardDTO[];

  constructor(
    cards: readonly CreativeDirectionCardDTO[] = PUBLIC_CREATIVE_DIRECTION_CARDS
  ) {
    this.cards = [...cards]
      .map((card) => CreativeDirectionCardDTOSchema.parse(card))
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }

  public async listPublicCards(): Promise<CreativeDirectionCardDTO[]> {
    return [...this.cards];
  }

  public async getPublicCardBySlug(
    slug: string
  ): Promise<CreativeDirectionCardDTO | null> {
    return this.cards.find((card) => card.slug === slug) ?? null;
  }
}

export class FirestoreCreativeDirectionCatalogStore
  implements CreativeDirectionCatalogStore
{
  private readonly firestore: Firestore;

  constructor(firestore: Firestore) {
    this.firestore = firestore;
  }

  public async listPublicCards(): Promise<CreativeDirectionCardDTO[]> {
    const snap = await this.firestore
      .collection("creativeDirections")
      .orderBy("displayOrder", "asc")
      .get();

    // Parse strictly through CreativeDirectionCardDTOSchema so only public fields are ever returned.
    return snap.docs.map((doc) =>
      CreativeDirectionCardDTOSchema.parse(doc.data())
    );
  }

  public async getPublicCardBySlug(
    slug: string
  ): Promise<CreativeDirectionCardDTO | null> {
    const snap = await this.firestore
      .collection("creativeDirections")
      .where("slug", "==", slug)
      .limit(1)
      .get();

    const first = snap.docs[0];
    if (!first) {
      return null;
    }
    return CreativeDirectionCardDTOSchema.parse(first.data());
  }
}

/**
 * Seeds the public-safe `/creativeDirections/{directionId}` documents into Firestore (or Emulator).
 */
export async function seedPublicCreativeDirectionsCatalog(
  firestore: Firestore
): Promise<number> {
  const batch = firestore.batch();
  for (const card of PUBLIC_CREATIVE_DIRECTION_CARDS) {
    const validated = CreativeDirectionCardDTOSchema.parse(card);
    const ref = firestore.collection("creativeDirections").doc(validated.id);
    batch.set(ref, stripUndefinedDeep(validated));
  }
  await batch.commit();
  return PUBLIC_CREATIVE_DIRECTION_CARDS.length;
}

export const CREATIVE_DIRECTION_CATALOG_VERSION = "1.1.0";

/**
 * Serves public-safe CreativeDirectionCardDTOs for the five supported directions,
 * strictly stripping/excluding private creative canons, internal prompts, DAGs, and provider config.
 */
export class CreativeDirectionCatalogService {
  private readonly store: CreativeDirectionCatalogStore;

  constructor(
    store: CreativeDirectionCatalogStore = new StaticCreativeDirectionCatalogStore()
  ) {
    this.store = store;
  }

  public async listCatalog(
    now: Date = new Date()
  ): Promise<CreativeDirectionCatalogResponse> {
    const rawDirections = await this.store.listPublicCards();
    const directions = rawDirections
      .map((card) => CreativeDirectionCardDTOSchema.parse(card))
      .sort((a, b) => a.displayOrder - b.displayOrder);

    return CreativeDirectionCatalogResponseSchema.parse({
      catalogVersion: CREATIVE_DIRECTION_CATALOG_VERSION,
      generatedAt: now.toISOString(),
      directions
    });
  }

  public async getDirectionBySlug(
    slug: string
  ): Promise<CreativeDirectionCardDTO | null> {
    const card = await this.store.getPublicCardBySlug(slug);
    return card ? CreativeDirectionCardDTOSchema.parse(card) : null;
  }
}
