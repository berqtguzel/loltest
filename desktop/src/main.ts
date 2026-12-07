import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeImage, shell, Tray } from 'electron';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer as createProbeServer, type Server } from 'node:net';
import { hostname, networkInterfaces } from 'node:os';
import path from 'node:path';
import { getResponder, type CiaoService, type Responder } from '@homebridge/ciao';
import { Coordinator } from '../../agent/src/coordinator.js';
import { LcuClient } from '../../agent/src/lcu-client.js';
import { createApi } from '../../agent/src/server.js';
import type { PublicStatus } from '../../agent/src/types.js';

interface Config { leaguePath?: string }
interface Snapshot {
  address: string; pairingKey: string; port: number; phoneConnections: number;
  leaguePath: string | null; error: string | null; status: PublicStatus | null;
}

let window: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
let coordinator: Coordinator | null = null;
let apiServer: import('node:http').Server | null = null;
let discoveryResponder: Responder | null = null;
let discoveryService: CiaoService | null = null;
let pairingKey = randomBytes(18).toString('base64url');
let port = 3210;
let phoneConnections = 0;
let lastError: string | null = null;

const gotLock = app.requestSingleInstanceLock();
console.log('[ReadyLink] Ana süreç başladı, tekil kilit:', gotLock);
if (!gotLock) app.quit();
else app.on('second-instance', () => showWindow());

function configPath(): string { return path.join(app.getPath('userData'), 'config.json'); }
function readConfig(): Config {
  try { return JSON.parse(readFileSync(configPath(), 'utf8')) as Config; } catch { return {}; }
}
function saveConfig(config: Config): void { writeFileSync(configPath(), JSON.stringify(config, null, 2), 'utf8'); }
function localIp(): string {
  return Object.values(networkInterfaces()).flat().find(item => item?.family === 'IPv4' && !item.internal)?.address ?? '127.0.0.1';
}
function snapshot(): Snapshot {
  const config = readConfig();
  return { address: `${localIp()}:${port}`, pairingKey, port, phoneConnections, leaguePath: config.leaguePath ?? null, error: lastError, status: coordinator?.status() ?? null };
}
function emitSnapshot(): void { if (window && !window.isDestroyed()) window.webContents.send('readylink:snapshot', snapshot()); }

async function availablePort(start = 3210): Promise<number> {
  for (let candidate = start; candidate < start + 10; candidate++) {
    const free = await new Promise<boolean>(resolve => {
      const probe: Server = createProbeServer();
      probe.once('error', () => resolve(false));
      probe.listen(candidate, '0.0.0.0', () => probe.close(() => resolve(true)));
    });
    if (free) return candidate;
  }
  throw new Error('3210-3219 portlarının tamamı kullanımda');
}

async function startRuntime(): Promise<void> {
  console.log('[ReadyLink] Yerel servis başlatılıyor…');
  lastError = null;
  const config = readConfig();
  try {
    const nextCoordinator = new Coordinator(new LcuClient(config.leaguePath));
    await nextCoordinator.start();
    console.log('[ReadyLink] LCU izleyicisi hazır.');
    coordinator = nextCoordinator;
    coordinator.on('status', emitSnapshot);
    port = await availablePort();
    console.log('[ReadyLink] Kullanılacak port:', port);
    apiServer = createApi(coordinator, pairingKey, count => { phoneConnections = count; emitSnapshot(); });
    await new Promise<void>((resolve, reject) => {
      apiServer!.once('error', reject);
      apiServer!.listen(port, '0.0.0.0', resolve);
    });
    console.log('[ReadyLink] HTTP/WebSocket servisi hazır.');
    discoveryResponder = getResponder();
    discoveryService = discoveryResponder.createService({
      name: `ReadyLink-${hostname()}`,
      type: 'readylink',
      port,
      txt: { version: '1' },
      disabledIpv6: true
    });
    await discoveryService.advertise();
    console.log('[ReadyLink] mDNS servisi yayınlandı.');
  } catch (error) {
    lastError = error instanceof Error ? error.message : 'Yardımcı başlatılamadı';
    console.error('[ReadyLink] Başlatma hatası:', error);
  }
  emitSnapshot();
}

async function stopRuntime(): Promise<void> {
  if (discoveryService) await discoveryService.end().catch(() => undefined);
  discoveryService = null;
  if (discoveryResponder) await discoveryResponder.shutdown().catch(() => undefined);
  discoveryResponder = null;
  if (apiServer) await new Promise<void>(resolve => apiServer!.close(() => resolve()));
  apiServer = null; phoneConnections = 0;
  if (coordinator) await coordinator.stop();
  coordinator = null;
}

async function restartRuntime(): Promise<void> { await stopRuntime(); await startRuntime(); }

function iconPath(): string { return app.isPackaged ? path.join(process.resourcesPath, 'build', 'icon.png') : path.join(app.getAppPath(), 'build', 'icon.png'); }
function showWindow(): void { window?.show(); window?.focus(); }

function createWindow(): void {
  window = new BrowserWindow({
    width: 480, height: 680, minWidth: 400, minHeight: 560, backgroundColor: '#080d16',
    title: 'ReadyLink Companion', icon: iconPath(),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  window.setMenuBarVisibility(false);
  window.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) void shell.openExternal(url); return { action: 'deny' }; });
  if (process.env['VITE_DEV_SERVER_URL']) void window.loadURL(process.env['VITE_DEV_SERVER_URL']);
  else void window.loadFile(path.join(__dirname, '..', 'dist-renderer', 'index.html'));
  window.on('close', event => { if (!quitting) { event.preventDefault(); window?.hide(); } });
}

function createTray(): void {
  const image = nativeImage.createFromPath(iconPath()).resize({ width: 20, height: 20 });
  tray = new Tray(image);
  tray.setToolTip('ReadyLink Companion');
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'ReadyLink’i Aç', click: showWindow },
    { type: 'separator' },
    { label: 'Çıkış', click: () => { quitting = true; app.quit(); } }
  ]));
  tray.on('double-click', showWindow);
}

ipcMain.handle('readylink:get-snapshot', () => snapshot());
ipcMain.handle('readylink:set-auto', (_event, enabled: unknown) => {
  if (typeof enabled !== 'boolean' || !coordinator) throw new Error('Agent hazır değil');
  coordinator.setAutoAccept(enabled); emitSnapshot();
});
ipcMain.handle('readylink:choose-league-path', async () => {
  const result = await dialog.showOpenDialog(window!, { title: 'League of Legends klasörünü seç', properties: ['openDirectory'] });
  const selected = result.filePaths[0];
  if (!selected) return null;
  if (!existsSync(path.join(selected, 'LeagueClient.exe'))) throw new Error('Bu klasörde LeagueClient.exe bulunamadı');
  saveConfig({ ...readConfig(), leaguePath: selected });
  await restartRuntime(); return selected;
});
ipcMain.handle('readylink:rotate-key', async () => { pairingKey = randomBytes(18).toString('base64url'); await restartRuntime(); });
ipcMain.handle('readylink:copy', (_event, text: unknown) => { if (typeof text === 'string') clipboard.writeText(text); });
ipcMain.handle('readylink:get-startup', () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle('readylink:set-startup', (_event, enabled: unknown) => {
  if (typeof enabled !== 'boolean') return false;
  app.setLoginItemSettings({ openAtLogin: enabled, path: process.execPath });
  return app.getLoginItemSettings().openAtLogin;
});

app.whenReady().then(async () => { console.log('[ReadyLink] Electron hazır.'); createWindow(); createTray(); await startRuntime(); });
app.on('activate', showWindow);
app.on('before-quit', () => { quitting = true; });
app.on('will-quit', event => { if (coordinator || apiServer) { event.preventDefault(); void stopRuntime().finally(() => { coordinator = null; apiServer = null; app.quit(); }); } });
