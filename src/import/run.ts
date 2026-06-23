import { IdMap } from '../core/idMap.js';
import { SchemaIndex } from '../core/schemaIndex.js';
import type { ExportedItem, ExportedUpload, Manifest } from '../core/types.js';
import type { ExportedSchema } from '../export/exportSchema.js';
import { layoutFor } from '../fs/layout.js';
import { readJson } from '../util/fsio.js';
import { log } from '../util/log.js';
import { FORMAT_VERSION } from '../version.js';
import { forkEnvironment } from './forkEnvironment.js';
import { ensureLocales } from './ensureLocales.js';
import { importSchema } from './importSchema.js';
import { importUploads } from './importUploads.js';
import { importItems } from './importItems.js';

export interface ImportOptions {
  inDir: string;
  sandboxId: string;
  force: boolean;
  /** Fabrique de clients cible (non scopé = primary ; scopé = sandbox). */
  makeTargetClient: (environment?: string) => import('@datocms/cma-client-node').Client;
}

/** Orchestre l'import complet de l'artefact vers un sandbox isolé du projet cible. */
export async function runImport(opts: ImportOptions): Promise<void> {
  const layout = layoutFor(opts.inDir);

  const manifest = await readJson<Manifest>(layout.manifest);
  if (manifest.formatVersion !== FORMAT_VERSION) {
    throw new Error(
      `Format d'artefact incompatible (attendu ${FORMAT_VERSION}, trouvé ${manifest.formatVersion}).`,
    );
  }

  const [itemTypes, fieldsets, fields, uploads, items] = await Promise.all([
    readJson<ExportedSchema['itemTypes']>(layout.itemTypes),
    readJson<ExportedSchema['fieldsets']>(layout.fieldsets),
    readJson<ExportedSchema['fields']>(layout.fields),
    readJson<ExportedUpload[]>(layout.uploadsMeta),
    readJson<ExportedItem[]>(layout.items),
  ]);
  const schema: ExportedSchema = { itemTypes, fieldsets, fields };

  // 1. Fork du primary cible vers un sandbox isolé.
  await forkEnvironment({
    baseClient: opts.makeTargetClient(),
    sandboxId: opts.sandboxId,
    force: opts.force,
  });

  // À partir d'ici, tout passe par le sandbox.
  const sandbox = opts.makeTargetClient(opts.sandboxId);

  // 2. Locales.
  await ensureLocales(sandbox, manifest.source.locales);

  // 3. Schéma → IdMap.
  const idMap = new IdMap();
  await importSchema(sandbox, schema, idMap);

  // 4. Uploads.
  await importUploads(sandbox, uploads, layout.uploadFilesDir, idMap);

  // 5. Records (2 passes + publication).
  const schemaIndex = SchemaIndex.fromFields(fields);
  await importItems(sandbox, items, schemaIndex, idMap);

  log.step(`Import terminé dans le sandbox « ${opts.sandboxId} »`);
}
