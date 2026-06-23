import pLimit from 'p-limit';

/** Applique `fn` à chaque élément avec une concurrence bornée, en préservant l'ordre. */
export async function mapLimit<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const limit = pLimit(concurrency);
  return Promise.all(items.map((item, i) => limit(() => fn(item, i))));
}

/** Concurrence par défaut des appels CMA (sous la limite de débit de l'API). */
export const DEFAULT_CONCURRENCY = 12;
