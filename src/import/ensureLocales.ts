import type { Client } from '@datocms/cma-client-node';
import { log } from '../util/log.js';

/**
 * Garantit que le sandbox cible expose au moins les locales de la source avant
 * d'importer du contenu localisé. La locale principale (1re) du sandbox est conservée ;
 * les locales source manquantes sont ajoutées.
 */
export async function ensureLocales(client: Client, sourceLocales: readonly string[]): Promise<void> {
  const site = await client.site.find();
  const current: string[] = (site as any).locales ?? [];
  const missing = sourceLocales.filter((l) => !current.includes(l));
  if (missing.length === 0) return;

  const next = [...current, ...missing];
  log.step(`Locales : ajout de ${missing.join(', ')} (→ ${next.join(', ')})`);
  await client.site.update({ locales: next } as any);
}
