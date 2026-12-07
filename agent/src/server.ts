import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import express from 'express';
import { WebSocketServer } from 'ws';
import type { Coordinator } from './coordinator.js';

function matches(actual: string | undefined, expected: string): boolean {
  if (!actual) return false;
  const a = createHash('sha256').update(actual).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export function createApi(coordinator: Coordinator, pairingKey: string, onClientCount?: (count: number) => void): Server {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2kb' }));
  app.use('/api', (req, res, next) => {
    const token = req.header('authorization')?.replace(/^Bearer\s+/i, '') ?? req.header('x-pairing-key');
    if (!matches(token, pairingKey)) { res.status(401).json({ error: 'Eşleştirme anahtarı geçersiz' }); return; }
    next();
  });
  app.get('/api/status', (_req, res) => res.json(coordinator.status()));
  app.post('/api/accept', async (_req, res) => {
    const result = await coordinator.acceptCurrent();
    res.status(result === 'accepted' ? 200 : 409).json({ result, status: coordinator.status() });
  });
  app.put('/api/auto-accept', (req, res) => {
    if (typeof req.body?.enabled !== 'boolean') { res.status(400).json({ error: 'enabled boolean olmalı' }); return; }
    res.json(coordinator.setAutoAccept(req.body.enabled));
  });
  app.get('/api/champ-select/catalog', async (_req, res) => res.json(await coordinator.getChampSelectCatalog()));
  app.get('/api/champ-select/skins/:championId', async (req, res) => {
    const championId = positiveInteger(req.params.championId);
    if (!championId) { res.status(400).json({ error: 'Geçersiz şampiyon' }); return; }
    res.json(await coordinator.getSkins(championId));
  });
  app.post('/api/champ-select/champion', async (req, res) => {
    const championId = positiveInteger(req.body?.championId);
    if (!championId) { res.status(400).json({ error: 'Geçersiz şampiyon' }); return; }
    res.json(await coordinator.selectChampion(championId));
  });
  app.put('/api/champ-select/spells', async (req, res) => {
    const spell1Id = positiveInteger(req.body?.spell1Id);
    const spell2Id = positiveInteger(req.body?.spell2Id);
    if (!spell1Id || !spell2Id) { res.status(400).json({ error: 'İki geçerli spell seçmelisin' }); return; }
    res.json(await coordinator.setSpells(spell1Id, spell2Id));
  });
  app.put('/api/champ-select/skin', async (req, res) => {
    const skinId = nonNegativeInteger(req.body?.skinId);
    if (skinId === null) { res.status(400).json({ error: 'Geçersiz kostüm' }); return; }
    res.json(await coordinator.setSkin(skinId));
  });
  app.put('/api/champ-select/rune-page', async (req, res) => {
    const pageId = positiveInteger(req.body?.pageId);
    if (!pageId) { res.status(400).json({ error: 'Geçersiz rün sayfası' }); return; }
    res.json(await coordinator.setRunePage(pageId));
  });
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    void _next;
    const rawMessage = error instanceof Error ? error.message : 'İşlem tamamlanamadı';
    const message = /^LCU \d+$/.test(rawMessage) ? `League istemcisi işlemi reddetti (${rawMessage})` : rawMessage;
    res.status(message.includes('aktif değil') || message.includes('sıran yok') || message.includes('aksiyonu yok') ? 409 : 400).json({ error: message });
  });

  const server = createServer(app);
  const sockets = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws' || !matches(url.searchParams.get('key') ?? undefined, pairingKey)) { socket.destroy(); return; }
    sockets.handleUpgrade(req, socket, head, ws => sockets.emit('connection', ws, req));
  });
  sockets.on('connection', ws => {
    onClientCount?.(sockets.clients.size);
    ws.send(JSON.stringify(coordinator.status()));
    ws.on('close', () => onClientCount?.(sockets.clients.size));
  });
  const broadcast = (status: unknown) => {
    const payload = JSON.stringify(status);
    for (const socket of sockets.clients) if (socket.readyState === socket.OPEN) socket.send(payload);
  };
  coordinator.on('status', broadcast);
  server.on('close', () => { coordinator.off('status', broadcast); sockets.close(); });
  return server;
}

function positiveInteger(value: unknown): number | null {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : null;
}

function nonNegativeInteger(value: unknown): number | null {
  const number = Number(value);
  return Number.isInteger(number) && number >= 0 ? number : null;
}
