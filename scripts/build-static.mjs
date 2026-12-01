// Static export of the site into out/, with relative asset paths so the folder works from any
// URL path (a sub-folder, a file host, or a Claude artifact). Normal hosting uses `npm run build`.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';

const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next');
const r = spawnSync(process.execPath, [nextBin, 'build'], {
  stdio: 'inherit',
  env: { ...process.env, LETTERED_STATIC: '1' },
});
process.exit(r.status ?? 1);
