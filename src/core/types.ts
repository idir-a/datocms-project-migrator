/**
 * Types de l'artefact d'export sérialisé sur disque.
 *
 * On reste volontairement souple sur les valeurs de champs (JSON dynamique selon le
 * type de champ DatoCMS). Les structures de schéma reprennent la forme renvoyée par
 * le client CMA simplifié (`@datocms/cma-client-node`).
 */

export interface Manifest {
  /** Version du format d'artefact, pour vérifier la compatibilité à l'import. */
  formatVersion: number;
  tool: string;
  toolVersion: string;
  createdAt: string;
  source: {
    /** Id du projet (site) source — jamais le token. */
    siteId: string | null;
    environmentId: string;
    locales: string[];
  };
  counts: {
    itemTypes: number;
    fieldsets: number;
    fields: number;
    items: number;
    uploads: number;
  };
}

/** Métadonnée minimale d'un champ, suffisante pour réécrire ses valeurs. */
export interface FieldMeta {
  apiKey: string;
  type: string;
  localized: boolean;
}

/** Forme d'un upload exporté : métadonnées + chemin relatif du binaire téléchargé. */
export interface ExportedUpload {
  /** Objet upload brut tel que renvoyé par la CMA. */
  raw: Record<string, unknown>;
  /** Chemin relatif dans <out>/uploads/files, ou null si non téléchargé. */
  localPath: string | null;
  /** URL d'origine (repli si le binaire local est absent). */
  url: string;
}

/** Enveloppe d'un record exporté. */
export interface ExportedItem {
  id: string;
  itemTypeId: string;
  /** Valeurs de champs (clé = api_key), blocs imbriqués inclus (nested). */
  attributes: Record<string, unknown>;
  meta: {
    isPublished: boolean;
    createdAt?: string;
    [k: string]: unknown;
  };
}
