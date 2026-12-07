import { fileURLToPath } from 'node:url';

const projectDir = fileURLToPath(new URL('..', import.meta.url));
process.chdir(projectDir);
const { build, Platform } = await import('electron-builder');
await build({ projectDir, targets: Platform.WINDOWS.createTarget('nsis') });
