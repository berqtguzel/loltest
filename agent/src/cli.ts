import { randomBytes } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { parseArgs } from 'node:util';
import { Coordinator } from './coordinator.js';
import { LcuClient } from './lcu-client.js';
import { MockClient } from './mock-client.js';
import { createApi } from './server.js';

const { values } = parseArgs({ options: {
  mock: { type: 'boolean', default: false },
  port: { type: 'string', default: '3210' },
  'league-path': { type: 'string' }
} });
const port = Number(values.port);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Geçersiz --port');
const pairingKey = randomBytes(18).toString('base64url');
const gameClient = values.mock ? new MockClient() : new LcuClient(values['league-path']);
const coordinator = new Coordinator(gameClient);
await coordinator.start();
const server = createApi(coordinator, pairingKey);
let lastClient = coordinator.status().client;
let lastReady = coordinator.status().readyCheck;
coordinator.on('status', status => {
  if (status.client !== lastClient) {
    console.log(status.client === 'connected' ? 'League istemcisine bağlandı.' : 'League istemcisi bağlantısı kesildi; yeniden bağlanılacak.');
    lastClient = status.client;
  }
  if (status.readyCheck !== lastReady) {
    if (status.readyCheck === 'pending') console.log('Maç bulundu.');
    if (status.readyCheck === 'accepted') console.log('Maç kabul edildi.');
    if (status.readyCheck === 'expired') console.log('Hazır kontrolünün süresi doldu.');
    lastReady = status.readyCheck;
  }
});
server.listen(port, '0.0.0.0', () => {
  const ips = Object.values(networkInterfaces()).flat().filter(i => i?.family === 'IPv4' && !i.internal).map(i => i!.address);
  console.log('LoL Ready Companion çalışıyor');
  console.log(`Adres: http://${ips[0] ?? 'PC_IP'}:${port}`);
  console.log(`Eşleştirme anahtarı: ${pairingKey}`);
  console.log(values.mock
    ? 'Mock komutları: m = maç bul, c = pick ekranı, b = ban ekranı, x = süresi dolmuş maç, q = çıkış'
    : coordinator.status().client === 'connected' ? 'League istemcisine bağlandı.' : 'League istemcisi bekleniyor...');
});

if (values.mock) {
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', input => {
    for (const command of String(input).trim().split(/\s+/)) {
      if (command === 'm') (gameClient as MockClient).trigger();
      if (command === 'c') (gameClient as MockClient).triggerChampSelect('pick');
      if (command === 'b') (gameClient as MockClient).triggerChampSelect('ban');
      if (command === 'x') (gameClient as MockClient).trigger(0);
      if (command === 'q') shutdown();
    }
  });
}
async function shutdown() { server.close(); await coordinator.stop(); process.exit(0); }
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
