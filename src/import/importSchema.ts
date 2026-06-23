import type { Client } from '@datocms/cma-client-node';
import type { IdMap } from '../core/idMap.js';
import { rewriteValidators } from '../core/rewriteValidators.js';
import type { ExportedSchema } from '../export/exportSchema.js';
import { log } from '../util/log.js';

/** Attributs d'item type sûrs à passer à la création (sans références de champs). */
const ITEM_TYPE_SHELL_KEYS = [
  'name',
  'api_key',
  'collection_appearance',
  'singleton',
  'sortable',
  'tree',
  'modular_block',
  'draft_mode_active',
  'all_locales_required',
  'hint',
  'inverse_relationships_enabled',
] as const;

/** Attributs d'item type qui référencent des champs (positionnés après création des champs). */
const ITEM_TYPE_FIELD_REF_KEYS = [
  'title_field',
  'image_preview_field',
  'excerpt_field',
  'ordering_field',
  'presentation_title_field',
  'presentation_image_field',
] as const;

const FIELD_CREATE_KEYS = [
  'label',
  'api_key',
  'field_type',
  'hint',
  'localized',
  'appearance',
  'default_value',
  'position',
] as const;

function pick(obj: Record<string, any>, keys: readonly string[]): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
}

/**
 * Importe le schéma dans le sandbox cible et remplit l'IdMap (item types, fieldsets,
 * champs). Idempotent vis-à-vis d'un primary forké non vide : si un item type existe
 * déjà (même api_key), il est mappé tel quel et ses champs ne sont pas recréés.
 *
 * Ordre : item types (coquilles) → fieldsets → champs → (références de champs des types).
 */
export async function importSchema(
  client: Client,
  schema: ExportedSchema,
  idMap: IdMap,
): Promise<void> {
  // Index des champs/fieldsets source par item type source.
  const fieldsByType = groupBy(schema.fields, (f) => f.item_type?.id ?? f.item_type);
  const fieldsetsByType = groupBy(schema.fieldsets, (fs) => fs.item_type?.id ?? fs.item_type);

  const existingTypes = await client.itemTypes.list();
  const existingByApiKey = new Map(existingTypes.map((t) => [t.api_key, t]));

  // 1. Item types — coquilles (ou mapping vers existant).
  const createdTypeIds: string[] = []; // ids source des types réellement créés
  log.step('Schéma : item types');
  for (const sourceType of schema.itemTypes) {
    const existing = existingByApiKey.get(sourceType.api_key);
    if (existing) {
      idMap.set('itemType', sourceType.id, existing.id);
      // Mappe les champs existants par api_key pour permettre l'import des records.
      const existingFields = await client.fields.list(existing.id);
      const sourceFields = fieldsByType.get(sourceType.id) ?? [];
      const existingFieldByApiKey = new Map(existingFields.map((f) => [f.api_key, f]));
      for (const sf of sourceFields) {
        const ef = existingFieldByApiKey.get(sf.api_key);
        if (ef) idMap.set('field', sf.id, ef.id);
      }
      log.ok(`« ${sourceType.api_key} » déjà présent — mappé (champs par api_key)`);
      continue;
    }
    const created = await client.itemTypes.create(pick(sourceType, ITEM_TYPE_SHELL_KEYS) as any);
    idMap.set('itemType', sourceType.id, created.id);
    createdTypeIds.push(sourceType.id);
  }
  log.ok(`${createdTypeIds.length} item types créés, ${schema.itemTypes.length - createdTypeIds.length} réutilisés`);

  // 2. Fieldsets (uniquement pour les types créés).
  log.step('Schéma : fieldsets');
  for (const sourceTypeId of createdTypeIds) {
    const targetTypeId = idMap.require('itemType', sourceTypeId);
    for (const fs of fieldsetsByType.get(sourceTypeId) ?? []) {
      const created = await client.fieldsets.create(targetTypeId, {
        title: fs.title,
        hint: fs.hint ?? null,
        collapsible: fs.collapsible ?? false,
        start_collapsed: fs.start_collapsed ?? false,
        position: fs.position,
      } as any);
      idMap.set('fieldset', fs.id, created.id);
    }
  }

  // 3. Champs (uniquement pour les types créés). Non-slug d'abord pour que les
  //    validators slug puissent référencer un title_field déjà mappé.
  log.step('Schéma : champs');
  for (const sourceTypeId of createdTypeIds) {
    const targetTypeId = idMap.require('itemType', sourceTypeId);
    const fields = [...(fieldsByType.get(sourceTypeId) ?? [])].sort(
      (a, b) => Number(a.field_type === 'slug') - Number(b.field_type === 'slug'),
    );
    for (const field of fields) {
      const body: Record<string, any> = pick(field, FIELD_CREATE_KEYS);
      body.validators = rewriteValidators(field.validators ?? {}, idMap);
      const fieldsetId = field.fieldset?.id ?? field.fieldset;
      if (fieldsetId) body.fieldset = idMap.require('fieldset', fieldsetId);
      const created = await client.fields.create(targetTypeId, body as any);
      idMap.set('field', field.id, created.id);
    }
  }

  // 4. Références de champs au niveau des item types créés (title_field, etc.).
  log.step('Schéma : références de présentation des item types');
  for (const sourceType of schema.itemTypes) {
    if (!createdTypeIds.includes(sourceType.id)) continue;
    const patch: Record<string, any> = {};
    for (const key of ITEM_TYPE_FIELD_REF_KEYS) {
      const ref = sourceType[key];
      const refId = ref?.id ?? (typeof ref === 'string' ? ref : undefined);
      if (refId && idMap.has('field', refId)) patch[key] = idMap.require('field', refId);
    }
    if (Object.keys(patch).length > 0) {
      await client.itemTypes.update(idMap.require('itemType', sourceType.id), patch as any);
    }
  }
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const item of items) {
    const k = key(item);
    const bucket = out.get(k);
    if (bucket) bucket.push(item);
    else out.set(k, [item]);
  }
  return out;
}
