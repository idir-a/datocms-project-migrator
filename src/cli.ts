#!/usr/bin/env node
import path from 'node:path';
import { Command } from 'commander';
import type { Client } from '@datocms/cma-client-node';
import { sourceClient, targetClient } from './config.js';
import { runExport } from './export/run.js';
import { runImport } from './import/run.js';
import { log } from './util/log.js';
import { TOOL_NAME, TOOL_VERSION } from './version.js';

const program = new Command();

program
  .name(TOOL_NAME)
  .description(
    'Migration de contenu DatoCMS entre projets (schéma + records + assets) ' +
      'dans un sandbox isolé du projet cible.\n\n' +
      'Tokens via env : DATOCMS_SOURCE_API_TOKEN, DATOCMS_TARGET_API_TOKEN.',
  )
  .version(TOOL_VERSION);

program
  .command('export')
  .description('Exporte un projet source vers un dossier sur disque.')
  .requiredOption('-o, --out <dir>', 'dossier de sortie de l\'artefact')
  .option('-e, --env <id>', 'environnement source (défaut : primary)')
  .action(async (opts: { out: string; env?: string }) => {
    const client = sourceClient(opts.env);
    const environmentId = opts.env ?? (await primaryEnvId(client));
    await runExport({ client, environmentId, outDir: opts.out });
  });

program
  .command('import')
  .description('Importe un artefact dans un sandbox dédié du projet cible.')
  .requiredOption('-i, --in <dir>', 'dossier de l\'artefact à importer')
  .requiredOption('-s, --sandbox <name>', 'nom du sandbox cible à créer')
  .option('--force', 'détruit et recrée le sandbox s\'il existe déjà', false)
  .action(async (opts: { in: string; sandbox: string; force: boolean }) => {
    await runImport({
      inDir: opts.in,
      sandboxId: opts.sandbox,
      force: opts.force,
      makeTargetClient: targetClient,
    });
  });

program
  .command('migrate')
  .description('Raccourci : export puis import en une commande.')
  .requiredOption('-s, --sandbox <name>', 'nom du sandbox cible à créer')
  .option('-e, --env <id>', 'environnement source (défaut : primary)')
  .option('-w, --work-dir <dir>', 'dossier de l\'artefact intermédiaire')
  .option('--force', 'détruit et recrée le sandbox s\'il existe déjà', false)
  .action(async (opts: { sandbox: string; env?: string; workDir?: string; force: boolean }) => {
    const workDir =
      opts.workDir ?? path.resolve(`export-${new Date().toISOString().replace(/[:.]/g, '-')}`);
    const client = sourceClient(opts.env);
    const environmentId = opts.env ?? (await primaryEnvId(client));
    await runExport({ client, environmentId, outDir: workDir });
    await runImport({
      inDir: workDir,
      sandboxId: opts.sandbox,
      force: opts.force,
      makeTargetClient: targetClient,
    });
  });

async function primaryEnvId(client: Client): Promise<string> {
  const envs = await client.environments.list();
  return envs.find((e) => (e as any).meta?.primary)?.id ?? 'main';
}

program.parseAsync(process.argv).catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  log.warn(message);
  if (process.env.DATOMIG_DEBUG && err instanceof Error) log.info(err.stack ?? '');
  process.exitCode = 1;
});
