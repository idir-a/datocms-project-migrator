import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Client } from '@datocms/cma-client-node';
import type { ExportedUpload } from '../core/types.js';
import { ensureDir } from '../util/fsio.js';
import { log } from '../util/log.js';

/**
 * Dump des uploads : métadonnées + téléchargement du binaire pour un artefact
 * auto-suffisant (import possible hors-ligne via createFromLocalFile).
 */
export async function exportUploads(
  client: Client,
  filesDir: string,
): Promise<ExportedUpload[]> {
  await ensureDir(filesDir);
  const out: ExportedUpload[] = [];

  for await (const upload of client.uploads.listPagedIterator({}, { perPage: 100 })) {
    const u = upload as Record<string, any>;
    const url: string = u.url;
    const relative = fileNameFor(u);
    let localPath: string | null = relative;

    try {
      await downloadTo(url, path.join(filesDir, relative));
    } catch (err) {
      localPath = null; // repli : l'import retombera sur l'URL d'origine
      log.warn(`Téléchargement échoué pour l'upload ${u.id} (${url}) — repli sur l'URL.`);
    }

    out.push({ raw: u, localPath, url });
  }

  return out;
}

/** Nom de fichier local stable : <upload_id>-<basename> (préfixe pour éviter les collisions). */
function fileNameFor(upload: Record<string, any>): string {
  const source = String(upload.path || upload.url || upload.id);
  const base = upload.filename || path.basename(source.split('?')[0] ?? source) || upload.id;
  return `${upload.id}-${base}`;
}

async function downloadTo(url: string, dest: string): Promise<void> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  await fs.writeFile(dest, buf);
}
