import type { Client } from '@datocms/cma-client-node';
import type { IdMap } from '../core/idMap.js';
import { SchemaIndex } from '../core/schemaIndex.js';
import { rewriteItemAttributes, stripReferenceFields } from '../core/rewriteValues.js';
import type { ExportedItem } from '../core/types.js';
import { mapLimit, DEFAULT_CONCURRENCY } from '../util/concurrency.js';
import { log } from '../util/log.js';

/**
 * Importe les records en deux passes pour absorber les références circulaires :
 *  - Passe 1 : création avec champs porteurs de références vidés → construit l'IdMap item.
 *  - Passe 2 : update de chaque record avec toutes les références remappées (liens,
 *    uploads, blocs imbriqués, structured text).
 * Puis publie les records qui l'étaient à la source.
 */
export async function importItems(
  client: Client,
  items: readonly ExportedItem[],
  schema: SchemaIndex,
  idMap: IdMap,
): Promise<void> {
  // Passe 1 — création « coquille ».
  log.step(`Records : passe 1/2 — création (${items.length})`);
  await mapLimit(items, DEFAULT_CONCURRENCY, async (item) => {
    const targetTypeId = idMap.require('itemType', item.itemTypeId);
    const attrs = stripReferenceFields(item.attributes, item.itemTypeId, schema, idMap);
    const created = await client.items.create({
      item_type: { type: 'item_type', id: targetTypeId },
      ...attrs,
    } as any);
    idMap.set('item', item.id, created.id);
  });
  log.ok(`${items.length} records créés`);

  // Passe 2 — réécriture complète des références.
  log.step('Records : passe 2/2 — résolution des références');
  await mapLimit(items, DEFAULT_CONCURRENCY, async (item) => {
    const targetId = idMap.require('item', item.id);
    const attrs = rewriteItemAttributes(item.attributes, item.itemTypeId, schema, idMap);
    await client.items.update(targetId, attrs as any);
  });
  log.ok('Références résolues');

  // Publication des records publiés à la source.
  const toPublish = items.filter((i) => i.meta.isPublished);
  if (toPublish.length > 0) {
    log.step(`Records : publication (${toPublish.length})`);
    await mapLimit(toPublish, DEFAULT_CONCURRENCY, async (item) => {
      const targetId = idMap.require('item', item.id);
      try {
        await client.items.publish(targetId);
      } catch (err) {
        log.warn(`Publication impossible pour le record ${targetId} (validations ?).`);
      }
    });
    log.ok(`${toPublish.length} records publiés`);
  }
}
