import type { IdMap } from './idMap.js';
import type { SchemaIndex } from './schemaIndex.js';
import type { FieldMeta } from './types.js';

/**
 * Réécriture des valeurs de records : remappe tous les ids référencés (records,
 * uploads, item types de blocs) depuis les ids source vers les ids cible.
 *
 * Gère la localisation (`{ locale: valeur }`), les liens, fichiers, galeries, SEO,
 * modular content, single block et structured text (DAST), avec récursion dans les
 * blocs imbriqués. Logique pure, sans I/O.
 */

/** Types de champs porteurs de références vers d'autres records (ou blocs en contenant). */
export const REFERENCE_FIELD_TYPES = new Set<string>([
  'link',
  'links',
  'rich_text', // modular content
  'single_block',
  'structured_text',
]);

/** Valeur « vide » utilisée en passe 1 pour un type de champ porteur de références. */
function emptyValueFor(type: string): unknown {
  switch (type) {
    case 'links':
    case 'rich_text':
      return [];
    default:
      return null; // link, single_block, structured_text
  }
}

type Block = {
  type: 'item';
  attributes: Record<string, unknown>;
  relationships: { item_type: { data: { id: string; type: 'item_type' } } };
};

function applyLocalized(
  meta: FieldMeta,
  value: unknown,
  transform: (v: unknown) => unknown,
): unknown {
  if (value === null || value === undefined) return value;
  if (meta.localized && isPlainObject(value)) {
    const out: Record<string, unknown> = {};
    for (const [locale, localValue] of Object.entries(value)) {
      out[locale] = transform(localValue);
    }
    return out;
  }
  return transform(value);
}

/** Réécrit toutes les valeurs d'un record (forme « attributes » : api_key -> valeur). */
export function rewriteItemAttributes(
  attributes: Record<string, unknown>,
  sourceItemTypeId: string,
  schema: SchemaIndex,
  idMap: IdMap,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...attributes };
  for (const meta of schema.fieldsOf(sourceItemTypeId)) {
    if (!(meta.apiKey in attributes)) continue;
    out[meta.apiKey] = applyLocalized(meta, attributes[meta.apiKey], (v) =>
      rewriteFieldValue(meta.type, v, schema, idMap),
    );
  }
  return out;
}

/** Variante passe 1 : vide les champs porteurs de références inter-records. */
export function stripReferenceFields(
  attributes: Record<string, unknown>,
  sourceItemTypeId: string,
  schema: SchemaIndex,
  idMap: IdMap,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...attributes };
  for (const meta of schema.fieldsOf(sourceItemTypeId)) {
    if (!(meta.apiKey in attributes)) continue;
    if (REFERENCE_FIELD_TYPES.has(meta.type)) {
      // Vide la référence (en respectant la localisation), résolue en passe 2.
      out[meta.apiKey] = applyLocalized(meta, attributes[meta.apiKey], () =>
        emptyValueFor(meta.type),
      );
    } else {
      // Champs non porteurs de références (uploads déjà mappés) : réécriture immédiate.
      out[meta.apiKey] = applyLocalized(meta, attributes[meta.apiKey], (v) =>
        rewriteFieldValue(meta.type, v, schema, idMap),
      );
    }
  }
  return out;
}

export function rewriteFieldValue(
  type: string,
  value: unknown,
  schema: SchemaIndex,
  idMap: IdMap,
): unknown {
  if (value === null || value === undefined) return value;

  switch (type) {
    case 'link':
      return typeof value === 'string' ? idMap.require('item', value) : value;

    case 'links':
      return Array.isArray(value) ? value.map((id) => idMap.require('item', String(id))) : value;

    case 'file':
      return rewriteFileValue(value, idMap);

    case 'gallery':
      return Array.isArray(value) ? value.map((f) => rewriteFileValue(f, idMap)) : value;

    case 'seo':
      return rewriteSeoValue(value, idMap);

    case 'rich_text': // modular content
      return Array.isArray(value)
        ? value.map((block) => rewriteBlock(block, schema, idMap))
        : value;

    case 'single_block':
      return isPlainObject(value) ? rewriteBlock(value, schema, idMap) : value;

    case 'structured_text':
      return rewriteDast(value, schema, idMap);

    default:
      return value; // scalaires : string, text, integer, boolean, date, json, color…
  }
}

function rewriteFileValue(value: unknown, idMap: IdMap): unknown {
  if (!isPlainObject(value)) return value;
  const uploadId = value['upload_id'];
  if (typeof uploadId !== 'string') return value;
  return { ...value, upload_id: idMap.require('upload', uploadId) };
}

function rewriteSeoValue(value: unknown, idMap: IdMap): unknown {
  if (!isPlainObject(value)) return value;
  const image = value['image'];
  if (typeof image !== 'string') return value;
  return { ...value, image: idMap.require('upload', image) };
}

/** Réécrit un bloc imbriqué (modular content / single block / DAST). */
function rewriteBlock(block: unknown, schema: SchemaIndex, idMap: IdMap): Block {
  if (!isPlainObject(block)) {
    throw new Error(
      'Bloc imbriqué attendu sous forme d\'objet complet (export « nested »), mais reçu : ' +
        JSON.stringify(block),
    );
  }
  const sourceTypeId = blockItemTypeId(block);
  if (!sourceTypeId) {
    throw new Error('Impossible de déterminer l\'item type d\'un bloc imbriqué.');
  }
  const attributes = (block['attributes'] as Record<string, unknown>) ?? {};
  const rewrittenAttrs = rewriteItemAttributes(attributes, sourceTypeId, schema, idMap);
  return {
    type: 'item',
    attributes: rewrittenAttrs,
    relationships: {
      item_type: { data: { id: idMap.require('itemType', sourceTypeId), type: 'item_type' } },
    },
  };
}

function blockItemTypeId(block: Record<string, unknown>): string | undefined {
  const rel = block['relationships'] as any;
  if (rel?.item_type?.data?.id) return rel.item_type.data.id as string;
  const flat = block['item_type'] as any;
  if (typeof flat === 'string') return flat;
  if (flat?.id) return flat.id as string;
  return undefined;
}

/** Réécrit un champ Structured Text (DAST) : blocs, inline blocks, liens vers records. */
function rewriteDast(value: unknown, schema: SchemaIndex, idMap: IdMap): unknown {
  if (!isPlainObject(value) || !isPlainObject(value['document'])) return value;
  return { ...value, document: walkNode(value['document'], schema, idMap) };
}

function walkNode(node: unknown, schema: SchemaIndex, idMap: IdMap): unknown {
  if (!isPlainObject(node)) return node;
  const out: Record<string, unknown> = { ...node };

  switch (node['type']) {
    case 'block':
    case 'inlineBlock':
      out['item'] = rewriteBlock(node['item'], schema, idMap);
      break;
    case 'inlineItem':
    case 'itemLink':
      if (typeof node['item'] === 'string') {
        out['item'] = idMap.require('item', node['item']);
      }
      break;
  }

  if (Array.isArray(node['children'])) {
    out['children'] = node['children'].map((child) => walkNode(child, schema, idMap));
  }
  return out;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
