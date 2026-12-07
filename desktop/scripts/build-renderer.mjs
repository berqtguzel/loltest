import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
process.chdir(root);
const { build } = await import('vite');
await build({ root, configFile: path.join(root, 'vite.config.ts') });
