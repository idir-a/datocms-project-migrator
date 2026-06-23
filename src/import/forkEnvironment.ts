import type { Client } from '@datocms/cma-client-node';
import { log } from '../util/log.js';

export interface ForkOptions {
  /** Client sur le projet cible (non scopé à un environnement = primary). */
  baseClient: Client;
  /** Id du sandbox à créer. */
  sandboxId: string;
  /** Si le sandbox existe déjà : le détruire et le recréer. Sinon, erreur. */
  force: boolean;
}

/**
 * Crée un sandbox isolé dans le projet cible en forkant l'environnement primary.
 * Le primary cible n'est jamais modifié : tout l'import a lieu dans ce sandbox.
 */
export async function forkEnvironment(opts: ForkOptions): Promise<string> {
  const { baseClient, sandboxId, force } = opts;

  const environments = await baseClient.environments.list();
  const primary = environments.find((e) => (e as any).meta?.primary);
  if (!primary) {
    throw new Error('Aucun environnement primary trouvé dans le projet cible.');
  }

  const existing = environments.find((e) => e.id === sandboxId);
  if (existing) {
    if (!force) {
      throw new Error(
        `L'environnement « ${sandboxId} » existe déjà dans le projet cible. ` +
          `Relance avec --force pour le détruire et le recréer, ou choisis un autre nom.`,
      );
    }
    log.warn(`Suppression du sandbox existant « ${sandboxId} » (--force)`);
    await baseClient.environments.destroy(sandboxId);
  }

  log.step(`Fork de « ${primary.id} » vers le sandbox « ${sandboxId} »`);
  await baseClient.environments.fork(primary.id, { id: sandboxId });
  log.ok(`Sandbox « ${sandboxId} » prêt`);
  return sandboxId;
}
