import { buildClient, type Client } from '@datocms/cma-client-node';

/**
 * Lecture des tokens depuis l'environnement et construction des clients CMA.
 * Les tokens ne transitent jamais par le disque ni les logs.
 */

const SOURCE_TOKEN_ENV = 'DATOCMS_SOURCE_API_TOKEN';
const TARGET_TOKEN_ENV = 'DATOCMS_TARGET_API_TOKEN';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(
      `Variable d'environnement manquante : ${name}. Exporte-la avant de lancer la commande ` +
        `(ex: export ${name}=xxxxx). Les tokens ne doivent jamais être passés en argument CLI.`,
    );
  }
  return value.trim();
}

/** Client lecture sur le projet source, optionnellement scopé à un environnement. */
export function sourceClient(environment?: string): Client {
  return buildClient({ apiToken: requireEnv(SOURCE_TOKEN_ENV), environment });
}

/** Client sur le projet cible, optionnellement scopé à un environnement (sandbox). */
export function targetClient(environment?: string): Client {
  return buildClient({ apiToken: requireEnv(TARGET_TOKEN_ENV), environment });
}

export function hasSourceToken(): boolean {
  return Boolean(process.env[SOURCE_TOKEN_ENV]?.trim());
}

export function hasTargetToken(): boolean {
  return Boolean(process.env[TARGET_TOKEN_ENV]?.trim());
}
