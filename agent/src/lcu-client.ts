import { existsSync, readFileSync } from 'node:fs';
import { request } from 'node:https';
import { join, resolve } from 'node:path';
import type { ChampSelectCatalog, ChampSelectState, GameClient, PublicStatus, SkinOption } from './types.js';

interface Credentials { port: number; password: string; protocol: string; source: string }
type State = Omit<PublicStatus, 'agentConnected' | 'autoAccept' | 'lastMessage'>;

function candidateLockfiles(configured?: string): string[] {
  const items: string[] = [];
  if (configured) {
    const absolute = resolve(configured);
    items.push(absolute.endsWith('lockfile') ? absolute : join(absolute, 'lockfile'));
  }
  const roots = [process.env['ProgramFiles'], process.env['ProgramFiles(x86)'], 'C:\\Riot Games'];
  for (const root of roots) if (root) items.push(join(root, 'Riot Games', 'League of Legends', 'lockfile'), join(root, 'League of Legends', 'lockfile'));
  return [...new Set(items)];
}

function readCredentials(configured?: string): Credentials | null {
  for (const source of candidateLockfiles(configured)) {
    if (!existsSync(source)) continue;
    try {
      const parts = readFileSync(source, 'utf8').trim().split(':');
      if (parts.length !== 5) continue;
      const port = Number(parts[2]);
      if (!Number.isInteger(port) || !parts[3]) continue;
      return { port, password: parts[3]!, protocol: parts[4]!, source };
    } catch { /* file may be replaced while the client restarts */ }
  }
  return null;
}

export class LcuClient implements GameClient {
  private state: State = { client: 'disconnected', readyCheck: 'none', readyCheckId: null, expiresAt: null, phase: null, champSelect: null };
  private credentials: Credentials | null = null;
  private timer: NodeJS.Timeout | null = null;
  private onChange: () => void = () => {};

  constructor(private readonly configuredPath?: string) {}

  async start(onChange: () => void): Promise<void> {
    this.onChange = onChange;
    await this.poll();
    this.timer = setInterval(() => void this.poll(), 1_000);
  }

  async stop(): Promise<void> { if (this.timer) clearInterval(this.timer); }
  getState(): State { return { ...this.state }; }

  async accept(readyCheckId: string): Promise<'accepted' | 'expired'> {
    if (this.state.readyCheck !== 'pending' || this.state.readyCheckId !== readyCheckId) return 'expired';
    try {
      await this.call('POST', '/lol-matchmaking/v1/ready-check/accept');
      this.setState({ ...this.state, readyCheck: 'accepted' });
      return 'accepted';
    } catch { await this.poll(); return 'expired'; }
  }

  async getChampSelectCatalog(): Promise<ChampSelectCatalog> {
    this.requireConnected();
    const [spellsRaw, pagesRaw, summonerRaw] = await Promise.all([
      this.call('GET', '/lol-game-data/assets/v1/summoner-spells.json'),
      this.call('GET', '/lol-perks/v1/pages'),
      this.call('GET', '/lol-summoner/v1/current-summoner')
    ]);
    const summonerId = Number((summonerRaw as Record<string, unknown>)['summonerId']);
    const ownedRaw = await this.call('GET', `/lol-champions/v1/inventories/${summonerId}/champions-minimal`) as unknown[];
    const champions = ownedRaw.filter(item => {
      const row = item as Record<string, unknown>;
      return Number(row['id']) > 0 && row['isVisibleInClient'] !== false;
    }).map(item => {
      const row = item as Record<string, unknown>;
      const own = row['ownership'] as Record<string, unknown> | undefined;
      return { id: Number(row['id']), name: String(row['name']), alias: String(row['alias']), owned: Boolean(own?.['owned']), freeToPlay: Boolean(row['freeToPlay']) };
    }).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    const standardSpellIds = new Set([1, 3, 4, 6, 7, 11, 12, 13, 14, 21, 32]);
    const spells = (spellsRaw as unknown[]).map(item => {
      const row = item as Record<string, unknown>;
      return { id: Number(row['id']), name: String(row['name']) };
    }).filter(item => standardSpellIds.has(item.id)).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    const runePages = (pagesRaw as unknown[]).map(item => {
      const row = item as Record<string, unknown>;
      return { id: Number(row['id']), name: String(row['name']), isCurrent: Boolean(row['isCurrent']), isEditable: Boolean(row['isEditable']) };
    });
    return { champions, spells, runePages };
  }

  async getSkins(championId: number): Promise<SkinOption[]> {
    this.requireChampSelect();
    const summoner = await this.call('GET', '/lol-summoner/v1/current-summoner') as Record<string, unknown>;
    const skins = await this.call('GET', `/lol-champions/v1/inventories/${Number(summoner['summonerId'])}/champions/${championId}/skins`) as unknown[];
    return skins.map(item => {
      const row = item as Record<string, unknown>;
      const ownership = row['ownership'] as Record<string, unknown> | undefined;
      return { id: Number(row['id']), name: String(row['name']), owned: Boolean(ownership?.['owned']), isBase: Boolean(row['isBase']) };
    }).filter(skin => skin.owned || skin.isBase);
  }

  async selectChampion(championId: number): Promise<void> {
    const session = await this.getChampSelectSession();
    const action = this.currentAction(session);
    if (!action) throw new Error('Şu anda aktif pick veya ban sıran yok');
    const catalog = await this.getChampSelectCatalog();
    const champion = catalog.champions.find(item => item.id === championId);
    if (!champion) throw new Error('Şampiyon bulunamadı');
    if (String(action['type']) === 'pick' && !champion.owned && !champion.freeToPlay) throw new Error('Bu şampiyona sahip değilsin');
    await this.call('PATCH', `/lol-champ-select/v1/session/actions/${Number(action['id'])}`, { championId, completed: true });
    await this.poll();
  }

  async setSpells(spell1Id: number, spell2Id: number): Promise<void> {
    this.requireChampSelect();
    if (spell1Id === spell2Id) throw new Error('İki farklı spell seçmelisin');
    const catalog = await this.getChampSelectCatalog();
    const ids = new Set(catalog.spells.map(spell => spell.id));
    if (!ids.has(spell1Id) || !ids.has(spell2Id)) throw new Error('Geçersiz spell seçimi');
    await this.call('PATCH', '/lol-champ-select/v1/session/my-selection', { spell1Id, spell2Id });
    await this.poll();
  }

  async setSkin(skinId: number): Promise<void> {
    const champ = this.requireChampSelect().selectedChampionId;
    if (!champ) throw new Error('Önce şampiyonunu seçmelisin');
    const skins = await this.getSkins(champ);
    if (!skins.some(skin => skin.id === skinId && (skin.owned || skin.isBase))) throw new Error('Bu kostüme sahip değilsin');
    await this.call('PATCH', '/lol-champ-select/v1/session/my-selection', { selectedSkinId: skinId });
    await this.poll();
  }

  async setRunePage(pageId: number): Promise<void> {
    this.requireChampSelect();
    const catalog = await this.getChampSelectCatalog();
    if (!catalog.runePages.some(page => page.id === pageId)) throw new Error('Rün sayfası bulunamadı');
    await this.call('PUT', '/lol-perks/v1/currentpage', pageId);
  }

  private async poll(): Promise<void> {
    const found = readCredentials(this.configuredPath);
    if (!found) {
      this.credentials = null;
      this.setState({ client: 'disconnected', readyCheck: 'none', readyCheckId: null, expiresAt: null, phase: null, champSelect: null });
      return;
    }
    this.credentials = found;
    try {
      const phase = String(await this.call('GET', '/lol-gameflow/v1/gameflow-phase'));
      const readyResult = await this.call('GET', '/lol-matchmaking/v1/ready-check', true);
      const ready = (readyResult ?? {}) as Record<string, unknown>;
      const playerResponse = String(ready['playerResponse'] ?? 'None');
      const state = String(ready['state'] ?? 'Invalid');
      const pending = state === 'InProgress' && playerResponse === 'None';
      const id = pending ? (this.state.readyCheck === 'pending' ? this.state.readyCheckId : `${Date.now()}`) : null;
      const timer = Number(ready['timer']);
      const remainingMs = Number.isFinite(timer) ? Math.max(500, (10 - timer) * 1_000) : 10_000;
      const session = phase === 'ChampSelect' ? await this.call('GET', '/lol-champ-select/v1/session', true) as Record<string, unknown> | null : null;
      this.setState({
        client: 'connected',
        readyCheck: pending ? 'pending' : playerResponse === 'Accepted' ? 'accepted' : 'none',
        readyCheckId: id,
        expiresAt: pending ? (this.state.readyCheck === 'pending' && this.state.expiresAt
          ? this.state.expiresAt
          : new Date(Date.now() + remainingMs).toISOString()) : null,
        phase,
        champSelect: session ? this.mapChampSelect(session) : null
      });
    } catch {
      this.credentials = null;
      this.setState({ client: 'disconnected', readyCheck: 'none', readyCheckId: null, expiresAt: null, phase: null, champSelect: null });
    }
  }

  private setState(next: State): void {
    if (JSON.stringify(this.state) === JSON.stringify(next)) return;
    this.state = next;
    this.onChange();
  }

  private requireConnected(): void {
    if (this.state.client !== 'connected') throw new Error('League istemcisi bağlı değil');
  }

  private requireChampSelect(): ChampSelectState {
    if (!this.state.champSelect) throw new Error('Şampiyon seçimi aktif değil');
    return this.state.champSelect;
  }

  private async getChampSelectSession(): Promise<Record<string, unknown>> {
    this.requireChampSelect();
    return await this.call('GET', '/lol-champ-select/v1/session') as Record<string, unknown>;
  }

  private currentAction(session: Record<string, unknown>): Record<string, unknown> | null {
    const localCell = Number(session['localPlayerCellId']);
    const groups = session['actions'] as unknown[][] | undefined;
    for (const item of (groups ?? []).flat()) {
      const action = item as Record<string, unknown>;
      if (Number(action['actorCellId']) === localCell && action['isInProgress'] === true && action['completed'] !== true && ['pick', 'ban'].includes(String(action['type']))) return action;
    }
    return null;
  }

  private mapChampSelect(session: Record<string, unknown>): ChampSelectState {
    const localCell = Number(session['localPlayerCellId']);
    const myTeam = (session['myTeam'] as unknown[] ?? []).map(item => item as Record<string, unknown>);
    const theirTeam = (session['theirTeam'] as unknown[] ?? []).map(item => item as Record<string, unknown>);
    const me = myTeam.find(player => Number(player['cellId']) === localCell) ?? {};
    const action = this.currentAction(session);
    const bans = session['bans'] as Record<string, unknown> | undefined;
    const timer = session['timer'] as Record<string, unknown> | undefined;
    return {
      active: true,
      actionType: action ? String(action['type']) as 'pick' | 'ban' : null,
      actionInProgress: Boolean(action),
      selectedChampionId: Number(me['championId'] ?? me['championPickIntent'] ?? 0),
      spell1Id: Number(me['spell1Id'] ?? 0), spell2Id: Number(me['spell2Id'] ?? 0),
      selectedSkinId: Number(me['selectedSkinId'] ?? 0),
      allyPicks: myTeam.map(player => Number(player['championId'])).filter(Boolean),
      enemyPicks: theirTeam.map(player => Number(player['championId'])).filter(Boolean),
      bans: [...((bans?.['myTeamBans'] as number[] | undefined) ?? []), ...((bans?.['theirTeamBans'] as number[] | undefined) ?? [])].filter(Boolean),
      allowSkinSelection: Boolean(session['allowSkinSelection']),
      timeLeftMs: timer && Number.isFinite(Number(timer['adjustedTimeLeftInPhase'])) ? Number(timer['adjustedTimeLeftInPhase']) : null
    };
  }

  private call(method: string, path: string, body?: unknown, allowNotFound = false): Promise<unknown> {
    if (typeof body === 'boolean') { allowNotFound = body; body = undefined; }
    const c = this.credentials;
    if (!c) return Promise.reject(new Error('LCU bağlı değil'));
    return new Promise((resolvePromise, reject) => {
      const req = request({
        hostname: '127.0.0.1', port: c.port, path, method,
        auth: `riot:${c.password}`, rejectUnauthorized: false,
        headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) }
      }, response => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', chunk => { body += chunk; });
        response.on('end', () => {
          if (allowNotFound && response.statusCode === 404) return resolvePromise(null);
          if (!response.statusCode || response.statusCode >= 400) return reject(new Error(`LCU ${response.statusCode ?? 0}`));
          try { resolvePromise(body ? JSON.parse(body) : null); } catch { resolvePromise(null); }
        });
      });
      req.setTimeout(2_000, () => req.destroy(new Error('LCU zaman aşımı')));
      req.on('error', reject);
      req.end(body === undefined ? undefined : JSON.stringify(body));
    });
  }
}
