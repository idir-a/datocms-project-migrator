import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { sourceClient, targetClient, hasSourceToken, hasTargetToken } from '../config.js';
import { runExport } from '../export/run.js';
import { runImport } from '../import/run.js';
import { layoutFor } from '../fs/layout.js';
import type { Manifest } from '../core/types.js';
import { readJson } from '../util/fsio.js';

/**
 * Test d'intégration bout-en-bout sur de vrais projets DatoCMS (zéro mock CMA).
 * Requiert : DATOCMS_SOURCE_API_TOKEN, DATOCMS_TARGET_API_TOKEN.
 * Le sandbox cible est détruit en fin de test.
 */
const ready = hasSourceToken() && hasTargetToken();
const SANDBOX = `datomig-it-${Date.now().toString(36)}`;

describe.skipIf(!ready)('export → import end-to-end', () => {
  let workDir: string;

  afterAll(async () => {
    if (!ready) return;
    try {
      await targetClient().environments.destroy(SANDBOX);
    } catch {
      /* sandbox déjà absent */
    }
    if (workDir) await fs.rm(workDir, { recursive: true, force: true });
  });

  it('migre schéma + records + uploads dans un sandbox isolé', async () => {
    workDir = await fs.mkdtemp(path.join(os.tmpdir(), 'datomig-it-'));

    await runExport({ client: sourceClient(), environmentId: 'primary', outDir: workDir });
    const manifest = await readJson<Manifest>(layoutFor(workDir).manifest);

    await runImport({
      inDir: workDir,
      sandboxId: SANDBOX,
      force: true,
      makeTargetClient: targetClient,
    });

    const sandbox = targetClient(SANDBOX);
    const itemTypes = await sandbox.itemTypes.list();
    expect(itemTypes.length).toBeGreaterThanOrEqual(manifest.counts.itemTypes);

    let itemCount = 0;
    for await (const _ of sandbox.items.listPagedIterator({}, { perPage: 100 })) itemCount += 1;
    expect(itemCount).toBeGreaterThanOrEqual(manifest.counts.items);
  });
});
