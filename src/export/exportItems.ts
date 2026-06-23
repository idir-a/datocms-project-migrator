import type { Client } from '@datocms/cma-client-node';
import type { ExportedItem } from '../core/types.js';

/** Clés réservées d'un objet record (tout le reste = valeurs de champs). */
const RESERVED_ITEM_KEYS = new Set(['id', 'type', 'item_type', 'meta', 'creator']);

/**
 * Dump de tous les records, blocs imbriqués inclus (`nested: true`), via le
 * paginateur du client. Chaque record est normalisé en { id, itemTypeId, attributes, meta }.
 */
export async function exportItems(client: Client): Promise<ExportedItem[]> {
  const out: ExportedItem[] = [];

  for await (const record of client.items.listPagedIterator(
    { nested: true } as any,
    { perPage: 100 },
  )) {
    const r = record as Record<string, any>;
    const attributes: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(r)) {
      if (!RESERVED_ITEM_KEYS.has(key)) attributes[key] = value;
    }

    const status: string | undefined = r.meta?.status;
    out.push({
      id: r.id,
      itemTypeId: r.item_type.id,
      attributes,
      meta: {
        ...r.meta,
        // Un record est « publié » s'il dispose d'une version publiée (publié ou modifié).
        isPublished: status === 'published' || status === 'updated',
      },
    });
  }

  return out;
}
