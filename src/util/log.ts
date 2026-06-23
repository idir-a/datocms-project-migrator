/* eslint-disable no-console */

/** Journalisation minimale sur stderr (stdout réservé aux sorties exploitables). */
export const log = {
  info(msg: string): void {
    console.error(msg);
  },
  step(msg: string): void {
    console.error(`\n▶ ${msg}`);
  },
  ok(msg: string): void {
    console.error(`  ✓ ${msg}`);
  },
  warn(msg: string): void {
    console.error(`  ⚠ ${msg}`);
  },
};
