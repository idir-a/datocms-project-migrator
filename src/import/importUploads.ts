import path from 'node:path';
import type { Client } from '@datocms/cma-client-node';
import type { IdMap } from '../core/idMap.js';
import type { ExportedUpload } from '../core/types.js';
import { mapLimit, DEFAULT_CONCURRENCY } from '../util/concurrency.js';
import { log } from '../util/log.js';

/** Métadonnées d'upload réappliquées après création (sans id à remapper). */
const UPLOAD_META_KEYS = [
  'default_field_metadata',
  'tags',
  'notes',
  'author',
  'copyright',
] as const;

/**
 * Importe les assets dans le sandbox et remplit l'IdMap des uploads.
 * Utilise le binaire local si disponible (artefact auto-suffisant), sinon l'URL.
 */
export async function importUploads(
  client: Client,
  uploads: readonly ExportedUpload[],
  filesDir: string,
  idMap: IdMap,
): Promise<void> {
  log.step(`Uploads : ${uploads.length} assets`);

  await mapLimit(uploads, DEFAULT_CONCURRENCY, async (exported) => {
    const raw = exported.raw;
    const created =
      exported.localPath !== null
        ? await client.uploads.createFromLocalFile({
            localPath: path.join(filesDir, exported.localPath),
            skipCreationIfAlreadyExists: true,
          })
        : await client.uploads.createFromUrl({
            url: exported.url,
            skipCreationIfAlreadyExists: true,
          });

    idMap.set('upload', String(raw.id), created.id);

    const meta = pick(raw, UPLOAD_META_KEYS);
    if (Object.keys(meta).length > 0) {
      await client.uploads.update(created.id, meta as any);
    }
  });

  log.ok(`${uploads.length} uploads importés`);
}

function pick(obj: Record<string, any>, keys: readonly string[]): Record<string, any> {
  const out: Record<string, any> = {};
  for (const k of keys) if (obj[k] !== undefined && obj[k] !== null) out[k] = obj[k];
  return out;
}
