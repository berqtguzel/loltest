import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
process.chdir(root);
const { build } = await import('tsup');
await build({
  entry: { main: './src/main.ts', preload: './src/preload.ts' },
  outDir: path.join(root, 'dist-main'), tsconfig: path.join(root, 'tsconfig.json'),
  format: ['cjs'], external: ['electron'], clean: !process.argv.includes('--watch'),
  watch: process.argv.includes('--watch'), target: 'es2022'
});
