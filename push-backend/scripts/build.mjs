import { mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';

await mkdir('dist', { recursive: true });
await build({
  entryPoints: ['src/handler.js'],
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node22',
  outfile: 'dist/index.js',
  legalComments: 'none',
  logLevel: 'info',
});
await writeFile(
  'dist/package.json',
  JSON.stringify({ name: 'tabletkaon-push-backend', version: '1.0.0', private: true, main: 'index.js' }, null, 2),
);
