import { spawn } from 'node:child_process';
import electronPath from 'electron';

const entry = process.argv[2] ?? 'dist-main/main.cjs';
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, [entry], { env, stdio: 'inherit', windowsHide: false });
child.on('error', error => { console.error(error); process.exitCode = 1; });
child.on('exit', code => { process.exitCode = code ?? 0; });
