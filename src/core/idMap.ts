/**
 * Table de correspondance d'identifiants source -> cible.
 *
 * Pendant l'import, chaque entité créée dans le projet cible reçoit un nouvel id.
 * On conserve ici la correspondance par type d'entité afin de réécrire toutes les
 * références (validators de champs, liens entre records, uploads, blocs imbriqués).
 *
 * Logique pure, sans I/O : entièrement testable et sérialisable (pour reprise).
 */

export type EntityKind = 'itemType' | 'field' | 'fieldset' | 'upload' | 'item';

const KINDS: EntityKind[] = ['itemType', 'field', 'fieldset', 'upload', 'item'];

export class IdMap {
  private readonly maps: Record<EntityKind, Map<string, string>>;

  constructor() {
    this.maps = {
      itemType: new Map(),
      field: new Map(),
      fieldset: new Map(),
      upload: new Map(),
      item: new Map(),
    };
  }

  set(kind: EntityKind, sourceId: string, targetId: string): void {
    this.maps[kind].set(sourceId, targetId);
  }

  get(kind: EntityKind, sourceId: string): string | undefined {
    return this.maps[kind].get(sourceId);
  }

  has(kind: EntityKind, sourceId: string): boolean {
    return this.maps[kind].has(sourceId);
  }

  /** Retourne l'id cible ou lève une erreur explicite si la correspondance manque. */
  require(kind: EntityKind, sourceId: string): string {
    const target = this.maps[kind].get(sourceId);
    if (target === undefined) {
      throw new Error(
        `Aucune correspondance ${kind} pour l'id source "${sourceId}" — l'entité référencée n'a pas (encore) été importée.`,
      );
    }
    return target;
  }

  size(kind: EntityKind): number {
    return this.maps[kind].size;
  }

  toJSON(): Record<EntityKind, Record<string, string>> {
    const out = {} as Record<EntityKind, Record<string, string>>;
    for (const kind of KINDS) {
      out[kind] = Object.fromEntries(this.maps[kind]);
    }
    return out;
  }

  static fromJSON(data: Partial<Record<EntityKind, Record<string, string>>>): IdMap {
    const map = new IdMap();
    for (const kind of KINDS) {
      const entries = data[kind];
      if (!entries) continue;
      for (const [source, target] of Object.entries(entries)) {
        map.set(kind, source, target);
      }
    }
    return map;
  }
}
