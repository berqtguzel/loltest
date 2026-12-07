export {};

declare global {
  interface Window {
    readyLink: {
      getSnapshot(): Promise<DesktopSnapshot>;
      setAutoAccept(enabled: boolean): Promise<void>;
      chooseLeaguePath(): Promise<string | null>;
      rotateKey(): Promise<void>;
      copy(text: string): Promise<void>;
      getStartup(): Promise<boolean>;
      setStartup(enabled: boolean): Promise<boolean>;
      onSnapshot(callback: (snapshot: DesktopSnapshot) => void): () => void;
    };
  }
  interface DesktopSnapshot {
    address: string;
    pairingKey: string;
    port: number;
    phoneConnections: number;
    leaguePath: string | null;
    error: string | null;
    status: {
      client: 'connected' | 'disconnected';
      readyCheck: 'none' | 'pending' | 'accepted' | 'expired';
      autoAccept: boolean;
      phase: string | null;
      champSelect: unknown;
    } | null;
  }
}
