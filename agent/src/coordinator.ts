import { EventEmitter } from 'node:events';
import type { ChampSelectCatalog, GameClient, PublicStatus, SkinOption } from './types.js';

export class Coordinator extends EventEmitter {
  private autoAccept = false;
  private accepting: Promise<'accepted' | 'expired'> | null = null;
  private lastMessage: string | null = null;

  constructor(private readonly client: GameClient) { super(); }

  async start(): Promise<void> {
    await this.client.start(() => void this.handleClientChange());
    await this.handleClientChange();
  }

  async stop(): Promise<void> { await this.client.stop(); }

  status(): PublicStatus {
    return { agentConnected: true, ...this.client.getState(), autoAccept: this.autoAccept, lastMessage: this.lastMessage };
  }

  setAutoAccept(enabled: boolean): PublicStatus {
    this.autoAccept = enabled;
    this.lastMessage = enabled ? 'Otomatik kabul açıldı' : 'Otomatik kabul kapatıldı';
    this.emit('status', this.status());
    if (enabled) void this.acceptCurrent();
    return this.status();
  }

  getChampSelectCatalog(): Promise<ChampSelectCatalog> { return this.client.getChampSelectCatalog(); }
  getSkins(championId: number): Promise<SkinOption[]> { return this.client.getSkins(championId); }
  async selectChampion(championId: number): Promise<PublicStatus> { await this.client.selectChampion(championId); return this.status(); }
  async setSpells(spell1Id: number, spell2Id: number): Promise<PublicStatus> { await this.client.setSpells(spell1Id, spell2Id); return this.status(); }
  async setSkin(skinId: number): Promise<PublicStatus> { await this.client.setSkin(skinId); return this.status(); }
  async setRunePage(pageId: number): Promise<PublicStatus> { await this.client.setRunePage(pageId); return this.status(); }

  async acceptCurrent(): Promise<'accepted' | 'expired'> {
    const state = this.client.getState();
    if (state.readyCheck !== 'pending' || !state.readyCheckId ||
        (state.expiresAt !== null && Date.parse(state.expiresAt) <= Date.now())) {
      this.lastMessage = 'Hazır kontrolü artık geçerli değil';
      this.emit('status', this.status());
      return 'expired';
    }
    if (this.accepting) return this.accepting;
    const id = state.readyCheckId;
    this.accepting = this.client.accept(id).then(result => {
      this.lastMessage = result === 'accepted' ? 'Maç kabul edildi' : 'Hazır kontrolünün süresi doldu';
      this.emit('status', this.status());
      return result;
    }).finally(() => { this.accepting = null; });
    return this.accepting;
  }

  private async handleClientChange(): Promise<void> {
    this.emit('status', this.status());
    if (this.autoAccept && this.client.getState().readyCheck === 'pending') await this.acceptCurrent();
  }
}
