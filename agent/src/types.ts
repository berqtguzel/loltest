export type ClientState = 'disconnected' | 'connected';
export type ReadyState = 'none' | 'pending' | 'accepted' | 'expired';

export interface ChampSelectState {
  active: true;
  actionType: 'pick' | 'ban' | null;
  actionInProgress: boolean;
  selectedChampionId: number;
  spell1Id: number;
  spell2Id: number;
  selectedSkinId: number;
  allyPicks: number[];
  enemyPicks: number[];
  bans: number[];
  allowSkinSelection: boolean;
  timeLeftMs: number | null;
}

export interface ChampionOption { id: number; name: string; alias: string; owned: boolean; freeToPlay: boolean }
export interface SpellOption { id: number; name: string }
export interface RunePageOption { id: number; name: string; isCurrent: boolean; isEditable: boolean }
export interface SkinOption { id: number; name: string; owned: boolean; isBase: boolean }
export interface ChampSelectCatalog { champions: ChampionOption[]; spells: SpellOption[]; runePages: RunePageOption[] }

export interface PublicStatus {
  agentConnected: true;
  client: ClientState;
  readyCheck: ReadyState;
  readyCheckId: string | null;
  expiresAt: string | null;
  autoAccept: boolean;
  lastMessage: string | null;
  phase: string | null;
  champSelect: ChampSelectState | null;
}

export interface GameClient {
  start(onChange: () => void): Promise<void>;
  stop(): Promise<void>;
  getState(): Omit<PublicStatus, 'agentConnected' | 'autoAccept' | 'lastMessage'>;
  accept(readyCheckId: string): Promise<'accepted' | 'expired'>;
  getChampSelectCatalog(): Promise<ChampSelectCatalog>;
  getSkins(championId: number): Promise<SkinOption[]>;
  selectChampion(championId: number): Promise<void>;
  setSpells(spell1Id: number, spell2Id: number): Promise<void>;
  setSkin(skinId: number): Promise<void>;
  setRunePage(pageId: number): Promise<void>;
}
