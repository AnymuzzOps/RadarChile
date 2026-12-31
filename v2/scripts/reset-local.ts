/**
 * Reinicia la base D1 local (elimina .wrangler/state/v3/d1 y reaplica migraciones).
 * Uso: npm run db:reset
 */
import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const d1Dir = resolve('.wrangler/state/v3/d1');
if (existsSync(d1Dir)) {
  rmSync(d1Dir, { recursive: true, force: true });
  console.log(`Eliminado ${d1Dir}`);
}
const result = spawnSync('npx', ['wrangler', 'd1', 'migrations', 'apply', 'radar-db', '--local'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(result.status ?? 1);
