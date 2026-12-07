import { randomUUID } from 'node:crypto';
import type { ChampSelectCatalog, GameClient, PublicStatus, SkinOption } from './types.js';

export class MockClient implements GameClient {
  private onChange: () => void = () => {};
  private state: Omit<PublicStatus, 'agentConnected' | 'autoAccept' | 'lastMessage'> = {
    client: 'connected', readyCheck: 'none', readyCheckId: null, expiresAt: null, phase: 'Lobby', champSelect: null
  };
  acceptCalls = 0;

  async start(onChange: () => void): Promise<void> { this.onChange = onChange; }
  async stop(): Promise<void> {}
  getState() { return { ...this.state }; }

  trigger(durationMs = 30_000): string {
    const id = randomUUID();
    this.state = { ...this.state, client: 'connected', readyCheck: 'pending', readyCheckId: id, expiresAt: new Date(Date.now() + durationMs).toISOString() };
    this.onChange();
    if (durationMs >= 0) setTimeout(() => {
      if (this.state.readyCheckId === id && this.state.readyCheck === 'pending') {
        this.state = { ...this.state, readyCheck: 'expired' };
        this.onChange();
      }
    }, durationMs).unref();
    return id;
  }

  async accept(id: string): Promise<'accepted' | 'expired'> {
    this.acceptCalls++;
    await new Promise(resolve => setTimeout(resolve, 20));
    if (this.state.readyCheck !== 'pending' || this.state.readyCheckId !== id ||
        !this.state.expiresAt || Date.parse(this.state.expiresAt) <= Date.now()) return 'expired';
    this.state = { ...this.state, readyCheck: 'accepted' };
    this.onChange();
    return 'accepted';
  }

  triggerChampSelect(actionType: 'pick' | 'ban' = 'pick'): void {
    this.state = { ...this.state, phase: 'ChampSelect', champSelect: {
      active: true, actionType, actionInProgress: true, selectedChampionId: 0,
      spell1Id: 4, spell2Id: 14, selectedSkinId: 0, allyPicks: [1], enemyPicks: [], bans: [122],
      allowSkinSelection: true, timeLeftMs: 30_000
    } };
    this.onChange();
  }

  async getChampSelectCatalog(): Promise<ChampSelectCatalog> {
    return {
      champions: [
        { id: 1, name: 'Annie', alias: 'Annie', owned: true, freeToPlay: false },
        { id: 22, name: 'Ashe', alias: 'Ashe', owned: true, freeToPlay: false },
        { id: 64, name: 'Lee Sin', alias: 'LeeSin', owned: true, freeToPlay: false },
        { id: 157, name: 'Yasuo', alias: 'Yasuo', owned: true, freeToPlay: false },
        { id: 266, name: 'Aatrox', alias: 'Aatrox', owned: true, freeToPlay: false },
        { id: 103, name: 'Ahri', alias: 'Ahri', owned: true, freeToPlay: false }
      ],
      spells: [
        { id: 4, name: 'Sıçra' }, { id: 14, name: 'Tutuştur' }, { id: 12, name: 'Işınlan' },
        { id: 7, name: 'Şifa' }, { id: 21, name: 'Bariyer' }, { id: 11, name: 'Çarp' }
      ],
      runePages: [
        { id: 1, name: 'İsabet / Hâkimiyet', isCurrent: true, isEditable: true },
        { id: 2, name: 'Büyücülük / İlham', isCurrent: false, isEditable: true }
      ]
    };
  }

  async getSkins(championId: number): Promise<SkinOption[]> {
    return [
      { id: championId * 1_000, name: 'Klasik', owned: true, isBase: true },
      { id: championId * 1_000 + 1, name: 'Alternatif Kostüm', owned: true, isBase: false }
    ];
  }

  async selectChampion(championId: number): Promise<void> {
    if (!this.state.champSelect?.actionInProgress) throw new Error('Aktif seçim aksiyonu yok');
    this.state = { ...this.state, champSelect: { ...this.state.champSelect, selectedChampionId: championId, actionInProgress: false } };
    this.onChange();
  }

  async setSpells(spell1Id: number, spell2Id: number): Promise<void> {
    if (!this.state.champSelect) throw new Error('Şampiyon seçimi aktif değil');
    this.state = { ...this.state, champSelect: { ...this.state.champSelect, spell1Id, spell2Id } }; this.onChange();
  }

  async setSkin(skinId: number): Promise<void> {
    if (!this.state.champSelect) throw new Error('Şampiyon seçimi aktif değil');
    this.state = { ...this.state, champSelect: { ...this.state.champSelect, selectedSkinId: skinId } }; this.onChange();
  }

  async setRunePage(pageId: number): Promise<void> {
    const catalog = await this.getChampSelectCatalog();
    if (!catalog.runePages.some(page => page.id === pageId)) throw new Error('Rün sayfası bulunamadı');
  }
}
