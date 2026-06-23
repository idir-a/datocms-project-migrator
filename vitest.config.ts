import { defineConfig } from 'vitest/config';

// Tests unitaires (cœur logique, zéro réseau). Exclut les tests d'intégration.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    exclude: ['src/**/*.int.test.ts', 'node_modules/**', 'dist/**'],
  },
});
