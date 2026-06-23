import { defineConfig } from 'vitest/config';

// Tests d'intégration sur de vrais projets DatoCMS (tokens via env). Pas de mock CMA.
export default defineConfig({
  test: {
    include: ['src/**/*.int.test.ts'],
    testTimeout: 600_000,
    hookTimeout: 600_000,
  },
});
