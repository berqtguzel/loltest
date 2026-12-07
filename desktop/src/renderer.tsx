import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import iconUrl from '../build/icon.png';
import './styles.css';

function App() {
  const [data, setData] = useState<DesktopSnapshot | null>(null);
  const [startup, setStartup] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    void window.readyLink.getSnapshot().then(setData);
    void window.readyLink.getStartup().then(setStartup);
    return window.readyLink.onSnapshot(setData);
  }, []);

  if (!data) return <main className="loading"><span /><p>ReadyLink açılıyor…</p></main>;
  const connected = data.status?.client === 'connected';
  const ready = data.status?.readyCheck === 'pending';
  const copyKey = async () => {
    await window.readyLink.copy(data.pairingKey); setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return <main className="shell">
    <header><div className="brand"><img src={iconUrl} alt="" /><div><strong>ReadyLink</strong><small>Companion</small></div></div><div className={`dot ${data.error ? 'error' : ''}`} title={data.error ?? 'Servis aktif'} /></header>

    <section className={`league ${connected ? 'online' : ''}`}>
      <div className="league-icon">{connected ? '✓' : '…'}</div>
      <div><small>LEAGUE İSTEMCİSİ</small><h1>{connected ? 'Bağlandı' : 'Bekleniyor'}</h1><p>{connected ? phaseLabel(data.status?.phase) : 'League açılınca otomatik bağlanır'}</p></div>
      {ready && <span className="match">MAÇ BULUNDU</span>}
    </section>

    {data.error && <div className="error-box">{data.error}</div>}

    <section className="pairing">
      <div className="section-title"><div><small>EŞLEŞTİRME ANAHTARI</small><h2>Telefonda yalnızca bunu gir</h2></div><span>{data.phoneConnections ? `${data.phoneConnections} bağlı` : 'PC keşfedilebilir'}</span></div>
      <button className="key" onClick={() => void copyKey()}><code>{data.pairingKey}</code><b>{copied ? 'KOPYALANDI' : 'KOPYALA'}</b></button>
      <div className="pair-actions"><button onClick={() => void window.readyLink.rotateKey()}>Yeni anahtar</button><small>{data.address} · Yerel ağ</small></div>
    </section>

    <section className="settings">
      <Setting title="Otomatik kabul" detail="Yeni maçları PC kabul etsin" enabled={data.status?.autoAccept ?? false} onToggle={() => void window.readyLink.setAutoAccept(!data.status?.autoAccept)} />
      <Setting title="Windows ile başlat" detail="Arka planda hazır olsun" enabled={startup} onToggle={() => void window.readyLink.setStartup(!startup).then(setStartup)} />
      <button className="path" onClick={() => void window.readyLink.chooseLeaguePath()}><span><small>LEAGUE KLASÖRÜ</small><b>{data.leaguePath ? 'Özel yol seçildi' : 'Otomatik algılanıyor'}</b></span><i>Değiştir</i></button>
    </section>

    <footer><p>Aynı Wi‑Fi üzerinde çalışır. Portu internete açma.</p><small>ReadyLink Companion is not endorsed by Riot Games. Riot Games and associated properties are trademarks of Riot Games, Inc.</small></footer>
  </main>;
}

function Setting({ title, detail, enabled, onToggle }: { title: string; detail: string; enabled: boolean; onToggle: () => void }) {
  return <div className="setting"><div><b>{title}</b><small>{detail}</small></div><button aria-label={title} className={`switch ${enabled ? 'on' : ''}`} onClick={onToggle}><span /></button></div>;
}

function phaseLabel(phase: string | null | undefined): string {
  const labels: Record<string, string> = { None: 'Ana menü', Lobby: 'Lobi', Matchmaking: 'Maç aranıyor', ReadyCheck: 'Hazır kontrolü', ChampSelect: 'Şampiyon seçimi', InProgress: 'Oyunda', EndOfGame: 'Oyun sonu' };
  return labels[phase ?? ''] ?? phase ?? 'Hazır';
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
