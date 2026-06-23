import type { FieldMeta } from './types.js';

/**
 * Index des champs par item type, dérivé du schéma exporté.
 *
 * Permet, à l'import, de savoir comment réécrire la valeur de chaque champ d'un
 * record (lien, fichier, galerie, bloc, structured text…) en fonction de son type.
 * Couvre aussi les item types de blocs, ce qui rend la réécriture récursive possible.
 */
export class SchemaIndex {
  /** itemTypeId -> (apiKey -> FieldMeta) */
  private readonly byItemType: Map<string, Map<string, FieldMeta>> = new Map();

  /** Construit l'index à partir des objets `field` bruts (forme CMA simplifiée). */
  static fromFields(fields: ReadonlyArray<Record<string, any>>): SchemaIndex {
    const index = new SchemaIndex();
    for (const field of fields) {
      const itemTypeId: string | undefined = field?.item_type?.id ?? field?.item_type;
      if (!itemTypeId) continue;
      const meta: FieldMeta = {
        apiKey: field.api_key,
        type: field.field_type,
        localized: Boolean(field.localized),
      };
      let bucket = index.byItemType.get(itemTypeId);
      if (!bucket) {
        bucket = new Map();
        index.byItemType.set(itemTypeId, bucket);
      }
      bucket.set(meta.apiKey, meta);
    }
    return index;
  }

  /** Liste des métadonnées de champs d'un item type (vide si inconnu). */
  fieldsOf(itemTypeId: string): FieldMeta[] {
    const bucket = this.byItemType.get(itemTypeId);
    return bucket ? [...bucket.values()] : [];
  }

  fieldMeta(itemTypeId: string, apiKey: string): FieldMeta | undefined {
    return this.byItemType.get(itemTypeId)?.get(apiKey);
  }

  hasItemType(itemTypeId: string): boolean {
    return this.byItemType.has(itemTypeId);
  }
}
