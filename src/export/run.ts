import type { Client } from '@datocms/cma-client-node';
import { layoutFor } from '../fs/layout.js';
import { writeJson } from '../util/fsio.js';
import { log } from '../util/log.js';
import { FORMAT_VERSION, TOOL_NAME, TOOL_VERSION } from '../version.js';
import type { Manifest } from '../core/types.js';
import { exportSchema } from './exportSchema.js';
import { exportItems } from './exportItems.js';
import { exportUploads } from './exportUploads.js';

export interface ExportOptions {
  client: Client;
  /** Environnement source dump (pour le manifest). */
  environmentId: string;
  outDir: string;
}

/** Orchestre l'export complet vers le dossier `outDir`. */
export async function runExport(opts: ExportOptions): Promise<Manifest> {
  const { client, environmentId, outDir } = opts;
  const layout = layoutFor(outDir);

  log.step(`Export depuis l'environnement « ${environmentId} » vers ${layout.root}`);

  const site = await client.site.find();
  const locales: string[] = (site as any).locales ?? [];

  log.step('Schéma (item types, fieldsets, champs)');
  const schema = await exportSchema(client);
  await writeJson(layout.itemTypes, schema.itemTypes);
  await writeJson(layout.fieldsets, schema.fieldsets);
  await writeJson(layout.fields, schema.fields);
  log.ok(
    `${schema.itemTypes.length} item types, ${schema.fieldsets.length} fieldsets, ${schema.fields.length} champs`,
  );

  log.step('Uploads (métadonnées + binaires)');
  const uploads = await exportUploads(client, layout.uploadFilesDir);
  await writeJson(layout.uploadsMeta, uploads);
  log.ok(`${uploads.length} uploads`);

  log.step('Records (avec blocs imbriqués)');
  const items = await exportItems(client);
  await writeJson(layout.items, items);
  log.ok(`${items.length} records`);

  const manifest: Manifest = {
    formatVersion: FORMAT_VERSION,
    tool: TOOL_NAME,
    toolVersion: TOOL_VERSION,
    createdAt: new Date().toISOString(),
    source: {
      siteId: (site as any).id ?? null,
      environmentId,
      locales,
    },
    counts: {
      itemTypes: schema.itemTypes.length,
      fieldsets: schema.fieldsets.length,
      fields: schema.fields.length,
      items: items.length,
      uploads: uploads.length,
    },
  };
  await writeJson(layout.manifest, manifest);

  log.step(`Export terminé : ${layout.root}`);
  return manifest;
}
