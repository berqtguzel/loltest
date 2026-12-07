import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import type { AddressInfo } from 'node:net';
import WebSocket from 'ws';
import { Coordinator } from '../src/coordinator.js';
import { MockClient } from '../src/mock-client.js';
import { createApi } from '../src/server.js';

async function setup() {
  const mock = new MockClient();
  const coordinator = new Coordinator(mock);
  await coordinator.start();
  const server = createApi(coordinator, 'test-key');
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const port = (server.address() as AddressInfo).port;
  return { mock, coordinator, server, base: `http://127.0.0.1:${port}`, port };
}

test('anahtarlı HTTP ve WebSocket bağlantısı güncel durumu verir', async t => {
  const x = await setup();
  t.after(async () => { x.server.close(); await x.coordinator.stop(); });
  const denied = await fetch(`${x.base}/api/status`);
  assert.equal(denied.status, 401);
  const response = await fetch(`${x.base}/api/status`, { headers: { Authorization: 'Bearer test-key' } });
  assert.equal(response.status, 200);
  assert.equal((await response.json() as { client: string }).client, 'connected');
  const ws = new WebSocket(`ws://127.0.0.1:${x.port}/ws?key=test-key`);
  t.after(() => ws.close());
  const [data] = await once(ws, 'message');
  assert.equal(JSON.parse(String(data)).autoAccept, false);
});

test('maç bulunur ve manuel kabul edilir', async t => {
  const x = await setup(); t.after(async () => { x.server.close(); await x.coordinator.stop(); });
  x.mock.trigger();
  assert.equal(x.coordinator.status().readyCheck, 'pending');
  assert.equal(await x.coordinator.acceptCurrent(), 'accepted');
  assert.equal(x.coordinator.status().readyCheck, 'accepted');
});

test('otomatik kabul sonraki hazır kontrolünü kabul eder', async t => {
  const x = await setup(); t.after(async () => { x.server.close(); await x.coordinator.stop(); });
  x.coordinator.setAutoAccept(true);
  x.mock.trigger();
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(x.coordinator.status().readyCheck, 'accepted');
  assert.equal(x.mock.acceptCalls, 1);
});

test('süresi geçmiş hazır kontrolü reddedilir', async t => {
  const x = await setup(); t.after(async () => { x.server.close(); await x.coordinator.stop(); });
  x.mock.trigger(0);
  await new Promise(resolve => setTimeout(resolve, 5));
  assert.equal(await x.coordinator.acceptCurrent(), 'expired');
});

test('eşzamanlı ve tekrarlanan kabul yalnızca bir LCU isteği üretir', async t => {
  const x = await setup(); t.after(async () => { x.server.close(); await x.coordinator.stop(); });
  x.mock.trigger();
  const results = await Promise.all([x.coordinator.acceptCurrent(), x.coordinator.acceptCurrent(), x.coordinator.acceptCurrent()]);
  assert.deepEqual(results, ['accepted', 'accepted', 'accepted']);
  assert.equal(x.mock.acceptCalls, 1);
  assert.equal(await x.coordinator.acceptCurrent(), 'expired');
  assert.equal(x.mock.acceptCalls, 1);
});

test('API üzerinden otomatik kabul ayarı gerçek agent durumuna yansır', async t => {
  const x = await setup(); t.after(async () => { x.server.close(); await x.coordinator.stop(); });
  const response = await fetch(`${x.base}/api/auto-accept`, {
    method: 'PUT', headers: { Authorization: 'Bearer test-key', 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true })
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json() as { autoAccept: boolean }).autoAccept, true);
});

test('mock şampiyon seçiminde manuel pick, spell, rün ve skin işlemleri çalışır', async t => {
  const x = await setup(); t.after(async () => { x.server.close(); await x.coordinator.stop(); });
  x.mock.triggerChampSelect('pick');
  const headers = { Authorization: 'Bearer test-key', 'Content-Type': 'application/json' };
  const catalog = await fetch(`${x.base}/api/champ-select/catalog`, { headers });
  assert.equal(catalog.status, 200);
  assert.ok((await catalog.json() as { champions: unknown[] }).champions.length > 0);

  const pick = await fetch(`${x.base}/api/champ-select/champion`, { method: 'POST', headers, body: JSON.stringify({ championId: 22 }) });
  assert.equal(pick.status, 200);
  assert.equal((await pick.json() as { champSelect: { selectedChampionId: number } }).champSelect.selectedChampionId, 22);

  const spells = await fetch(`${x.base}/api/champ-select/spells`, { method: 'PUT', headers, body: JSON.stringify({ spell1Id: 4, spell2Id: 12 }) });
  assert.equal(spells.status, 200);
  assert.equal((await spells.json() as { champSelect: { spell2Id: number } }).champSelect.spell2Id, 12);

  const runes = await fetch(`${x.base}/api/champ-select/rune-page`, { method: 'PUT', headers, body: JSON.stringify({ pageId: 2 }) });
  assert.equal(runes.status, 200);
  const skin = await fetch(`${x.base}/api/champ-select/skin`, { method: 'PUT', headers, body: JSON.stringify({ skinId: 22001 }) });
  assert.equal(skin.status, 200);
  assert.equal((await skin.json() as { champSelect: { selectedSkinId: number } }).champSelect.selectedSkinId, 22001);
});

test('aktif seçim sırası olmadan tekrar pick isteği reddedilir', async t => {
  const x = await setup(); t.after(async () => { x.server.close(); await x.coordinator.stop(); });
  x.mock.triggerChampSelect('ban');
  const headers = { Authorization: 'Bearer test-key', 'Content-Type': 'application/json' };
  await fetch(`${x.base}/api/champ-select/champion`, { method: 'POST', headers, body: JSON.stringify({ championId: 103 }) });
  const duplicate = await fetch(`${x.base}/api/champ-select/champion`, { method: 'POST', headers, body: JSON.stringify({ championId: 1 }) });
  assert.equal(duplicate.status, 409);
});
