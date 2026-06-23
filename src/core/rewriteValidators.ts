import type { IdMap } from './idMap.js';

/**
 * Réécrit les validators d'un champ pour remapper les ids d'item types.
 *
 * Plusieurs validators référencent des item types par id sous la forme
 * `{ item_types: [id, ...] }` :
 *  - `item_item_type` / `items_item_type` (champs lien),
 *  - `rich_text_blocks` (modular content),
 *  - `structured_text_blocks` / `structured_text_links` / `structured_text_inline_blocks`.
 *
 * On parcourt récursivement l'objet et, dès qu'on rencontre une propriété
 * `item_types` (tableau d'ids d'item types) ou `title_field_id` (id de champ, ex:
 * validator `slug_title_field`), on remappe via l'IdMap.
 * Retourne une copie profonde ; l'entrée n'est pas mutée.
 */
export function rewriteValidators(
  validators: Record<string, unknown> | null | undefined,
  idMap: IdMap,
): Record<string, unknown> {
  if (!validators) return {};
  return deepRemap(validators, idMap) as Record<string, unknown>;
}

function deepRemap(value: unknown, idMap: IdMap): unknown {
  if (Array.isArray(value)) {
    return value.map((v) => deepRemap(v, idMap));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'item_types' && Array.isArray(val) && val.every((x) => typeof x === 'string')) {
        out[key] = (val as string[]).map((id) => idMap.require('itemType', id));
      } else if (key === 'title_field_id' && typeof val === 'string') {
        out[key] = idMap.require('field', val);
      } else {
        out[key] = deepRemap(val, idMap);
      }
    }
    return out;
  }
  return value;
}
