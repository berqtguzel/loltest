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

export interface Status {
  agentConnected: true;
  client: 'disconnected' | 'connected';
  readyCheck: ReadyState;
  readyCheckId: string | null;
  expiresAt: string | null;
  autoAccept: boolean;
  lastMessage: string | null;
  phase: string | null;
  champSelect: ChampSelectState | null;
}

export interface ChampionOption { id: number; name: string; alias: string; owned: boolean; freeToPlay: boolean }
export interface SpellOption { id: number; name: string }
export interface RunePageOption { id: number; name: string; isCurrent: boolean; isEditable: boolean }
export interface SkinOption { id: number; name: string; owned: boolean; isBase: boolean }
export interface ChampSelectCatalog { champions: ChampionOption[]; spells: SpellOption[]; runePages: RunePageOption[] }
