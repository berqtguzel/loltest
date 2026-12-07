import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, SafeAreaView, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import * as SecureStore from 'expo-secure-store';
import { StatusBar } from 'expo-status-bar';
import { useZeroconf } from 'react-native-zeroconf';
import { ChampSelectPanel } from './src/ChampSelectPanel';
import type { ReadyState, Status } from './src/types';

const KEY_NAME = 'lol-ready-pairing-key';

export default function App() {
  const { width } = useWindowDimensions();
  const wide = width >= 620;
  const [host, setHost] = useState('');
  const [showManual, setShowManual] = useState(false);
  const [showPairing, setShowPairing] = useState(true);
  const [key, setKey] = useState('');
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<Status | null>(null);
  const [message, setMessage] = useState('Aynı Wi‑Fi ağındaki ReadyLink bilgisayarı aranıyor…');
  const [busy, setBusy] = useState(false);
  const socketRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openSocketRef = useRef<() => void>(() => {});
  const previousReadyRef = useRef<ReadyState>('none');
  const credentialsRef = useRef({ host: '', key: '' });
  const { services, isScanning, error: discoveryError, restart: restartDiscovery } = useZeroconf({ type: 'readylink', protocol: 'tcp' });

  useEffect(() => { void SecureStore.getItemAsync(KEY_NAME).then(saved => { if (saved) setKey(saved); }); }, []);
  useEffect(() => () => { socketRef.current?.close(); if (reconnectRef.current) clearTimeout(reconnectRef.current); }, []);

  const baseUrl = useCallback(() => {
    const clean = credentialsRef.current.host.trim().replace(/^https?:\/\//, '').replace(/\/$/, '');
    return `http://${clean.includes(':') ? clean : `${clean}:3210`}`;
  }, []);

  const applyStatus = useCallback((next: Status) => {
    if (next.readyCheck === 'pending' && previousReadyRef.current !== 'pending' && AppState.currentState === 'active') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setMessage('Maç bulundu! Hazır kontrolü seni bekliyor.');
    } else if (next.lastMessage) setMessage(next.lastMessage);
    previousReadyRef.current = next.readyCheck;
    setStatus(next);
  }, []);

  const request = useCallback(async <T,>(path: string, init?: RequestInit): Promise<T> => {
    const response = await fetch(`${baseUrl()}${path}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${credentialsRef.current.key}`, ...init?.headers } });
    const data = await response.json() as T & { error?: string };
    if (!response.ok) throw new Error(data.error ?? (response.status === 409 ? 'Maç artık geçerli değil veya süresi doldu.' : 'PC yardımcısı isteği reddetti.'));
    return data as T;
  }, [baseUrl]);

  const openSocket = useCallback(() => {
    socketRef.current?.close();
    const ws = new WebSocket(`${baseUrl().replace('http://', 'ws://')}/ws?key=${encodeURIComponent(credentialsRef.current.key)}`);
    socketRef.current = ws;
    ws.onopen = () => { setConnected(true); setShowPairing(false); setMessage('PC yardımcısına güvenli yerel bağlantı kuruldu.'); };
    ws.onmessage = event => { try { applyStatus(JSON.parse(String(event.data)) as Status); } catch { setMessage('PC’den geçersiz durum alındı.'); } };
    ws.onerror = () => ws.close();
    ws.onclose = () => {
      setConnected(false);
      setMessage('Bağlantı kesildi; yeniden deneniyor…');
      if (socketRef.current === ws) reconnectRef.current = setTimeout(() => openSocketRef.current(), 2_000);
    };
  }, [applyStatus, baseUrl]);
  useEffect(() => { openSocketRef.current = openSocket; }, [openSocket]);

  const connect = async () => {
    if (!key.trim()) { setMessage('Eşleştirme anahtarını girin.'); return; }
    const discovered = services.flatMap(service => {
      const ipv4 = [...service.ipv4, ...service.addresses.filter(address => /^\d{1,3}(?:\.\d{1,3}){3}$/.test(address))];
      return [...new Set(ipv4)].map(address => `${address}:${service.port}`);
    });
    const candidates = [...new Set([...(host.trim() ? [host.trim()] : []), ...discovered])];
    if (!candidates.length) { setMessage('ReadyLink bilgisayarı henüz bulunamadı. Aynı Wi‑Fi ağında olduğunuzu kontrol edin.'); restartDiscovery(); return; }
    setBusy(true); setMessage(`${candidates.length} ReadyLink bağlantısı doğrulanıyor…`);
    for (const candidate of candidates) {
      credentialsRef.current = { host: candidate, key: key.trim() };
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 2_500);
      try {
        const next = await request<Status>('/api/status', { signal: controller.signal });
        clearTimeout(timeout); await SecureStore.setItemAsync(KEY_NAME, key.trim());
        applyStatus(next); openSocket(); setBusy(false); return;
      } catch { clearTimeout(timeout); }
    }
    setMessage('Bu anahtarla eşleşen ReadyLink bilgisayarı bulunamadı.'); setBusy(false);
  };

  const accept = async () => {
    setBusy(true);
    try { const data = await request<{ status: Status }>('/api/accept', { method: 'POST' }); applyStatus(data.status); setMessage('Maç kabul edildi.'); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Maç kabul edilemedi.'); }
    finally { setBusy(false); }
  };

  const toggleAuto = async (enabled: boolean) => {
    setBusy(true);
    try { applyStatus(await request<Status>('/api/auto-accept', { method: 'PUT', body: JSON.stringify({ enabled }) })); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Otomatik kabul ayarlanamadı.'); }
    finally { setBusy(false); }
  };

  const pending = connected && status?.readyCheck === 'pending';
  const clientConnected = status?.client === 'connected';
  const shownMessage = discoveryError && !connected ? 'Yerel ağ taraması başlatılamadı. Wi‑Fi ve yerel ağ iznini kontrol edin.' : message;

  return <SafeAreaView style={styles.safe}>
    <StatusBar style="light" />
    <View style={styles.ambientTop} />
    <ScrollView contentContainerStyle={[styles.container, wide && styles.containerWide]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <View style={styles.logo}><Text style={styles.logoText}>R</Text></View>
        <View style={styles.brand}><Text style={styles.brandName}>ReadyLink</Text><Text style={styles.brandTag}>MOBILE COMPANION</Text></View>
        <View style={[styles.connectionPill, connected && styles.connectionPillOnline]}><View style={[styles.liveDot, connected && styles.liveDotOnline]} /><Text style={[styles.connectionText, connected && styles.connectionTextOnline]}>{connected ? 'BAĞLI' : 'ÇEVRİMDIŞI'}</Text></View>
      </View>

      {(!connected || showPairing) && <PairingCard busy={busy} connected={connected} host={host} pairingKey={key} showManual={showManual} services={services.length} isScanning={isScanning} onHost={setHost} onKey={setKey} onConnect={() => void connect()} onManual={() => setShowManual(value => !value)} onClose={() => setShowPairing(false)} />}

      <View style={[styles.hero, pending && styles.heroPending]}>
        <View style={styles.heroGlow} />
        <View style={styles.heroTop}>
          <View style={[styles.stateIcon, pending && styles.stateIconPending]}><Text style={styles.stateIconText}>{pending ? '!' : status?.readyCheck === 'accepted' ? '✓' : '◈'}</Text></View>
          <View style={styles.heroCopy}><Text style={[styles.kicker, pending && styles.kickerPending]}>{pending ? 'HAZIR KONTROLÜ AKTİF' : clientConnected ? phaseLabel(status?.phase).toLocaleUpperCase('tr') : 'SİSTEM DURUMU'}</Text><Text style={styles.heroTitle}>{pending ? 'Maç bulundu' : status?.readyCheck === 'accepted' ? 'Maç kabul edildi' : clientConnected ? 'League hazır' : 'League bekleniyor'}</Text></View>
        </View>
        <Text style={styles.heroMessage}>{shownMessage}</Text>
        {pending && <Pressable onPress={() => void accept()} disabled={busy} style={({ pressed }) => [styles.acceptButton, pressed && styles.pressed, busy && styles.disabled]}><Text style={styles.acceptText}>{busy ? 'İŞLENİYOR…' : 'MAÇI KABUL ET'}</Text><Text style={styles.acceptArrow}>›</Text></Pressable>}
      </View>

      <View style={[styles.stats, wide && styles.statsWide]}>
        <StatusTile icon="PC" label="BİLGİSAYAR" value={connected ? 'Bağlı' : 'Bağlı değil'} good={connected} />
        <StatusTile icon="L" label="LEAGUE" value={clientConnected ? 'Çalışıyor' : 'Bekleniyor'} good={clientConnected} />
        <StatusTile icon="Q" label="AŞAMA" value={phaseLabel(status?.phase)} good={Boolean(status?.phase && status.phase !== 'None')} />
      </View>

      <View style={styles.controlCard}><View style={styles.controlIcon}><Text style={styles.controlIconText}>⚡</Text></View><View style={styles.controlCopy}><Text style={styles.controlTitle}>Otomatik kabul</Text><Text style={styles.controlDetail}>{status?.autoAccept ? 'Sonraki maç PC tarafından kabul edilecek' : 'Maçı telefondan manuel olarak kabul et'}</Text></View><Switch value={status?.autoAccept ?? false} disabled={!connected || busy} onValueChange={toggleAuto} trackColor={{ false: '#263043', true: '#8d6b24' }} thumbColor={status?.autoAccept ? '#f2c75c' : '#7e899c'} /></View>

      {connected && !showPairing && <Pressable onPress={() => setShowPairing(true)} style={styles.pairingLink}><Text style={styles.pairingLinkText}>Bağlantı ayarları</Text><Text style={styles.pairingLinkArrow}>›</Text></Pressable>}
      {status?.champSelect && <ChampSelectPanel draft={status.champSelect} request={request} onStatus={applyStatus} onMessage={setMessage} />}

      <View style={styles.footer}><View style={styles.footerLine} /><Text style={styles.footnote}>Yalnızca aynı yerel ağda çalışır · İnternet erişimi açmaz</Text><Text style={styles.legal}>ReadyLink Companion is not endorsed by Riot Games. Riot Games and associated properties are trademarks of Riot Games, Inc.</Text></View>
    </ScrollView>
  </SafeAreaView>;
}

interface PairingProps { busy: boolean; connected: boolean; host: string; pairingKey: string; showManual: boolean; services: number; isScanning: boolean; onHost: (value: string) => void; onKey: (value: string) => void; onConnect: () => void; onManual: () => void; onClose: () => void }

function PairingCard(props: PairingProps) {
  const found = props.services > 0;
  return <View style={styles.pairingCard}>
    <View style={styles.pairingHeader}><View><Text style={styles.cardEyebrow}>HIZLI EŞLEŞTİRME</Text><Text style={styles.cardTitle}>{props.connected ? 'Bağlantı ayarları' : 'Bilgisayarına bağlan'}</Text></View>{props.connected && <Pressable onPress={props.onClose} style={styles.closeButton}><Text style={styles.closeText}>×</Text></Pressable>}</View>
    <View style={styles.discovery}><View style={[styles.radar, found && styles.radarFound]}><View style={[styles.radarCore, found && styles.radarCoreFound]} /></View><View style={styles.discoveryCopy}><Text style={styles.discoveryTitle}>{found ? 'ReadyLink bilgisayarı bulundu' : props.isScanning ? 'Yerel ağ taranıyor…' : 'Tarama bekliyor'}</Text><Text style={styles.discoveryMeta}>{found ? `${props.services} güvenli yerel servis keşfedildi` : 'PC ve telefon aynı Wi‑Fi ağında olmalı'}</Text></View><Text style={[styles.discoveryState, found && styles.discoveryStateFound]}>{found ? 'HAZIR' : 'ARIYOR'}</Text></View>
    <Text style={styles.inputLabel}>EŞLEŞTİRME ANAHTARI</Text><TextInput value={props.pairingKey} onChangeText={props.onKey} placeholder="Windows uygulamasındaki anahtar" placeholderTextColor="#596477" autoCapitalize="none" autoCorrect={false} secureTextEntry style={styles.input} />
    {props.showManual && <><Text style={styles.inputLabel}>MANUEL PC ADRESİ · İSTEĞE BAĞLI</Text><TextInput value={props.host} onChangeText={props.onHost} placeholder="192.168.1.20:3210" placeholderTextColor="#596477" autoCapitalize="none" keyboardType="url" style={styles.input} /></>}
    <Pressable disabled={props.busy} onPress={props.onConnect} style={({ pressed }) => [styles.connectButton, pressed && styles.pressed, props.busy && styles.disabled]}><Text style={styles.connectText}>{props.busy ? 'EŞLEŞTİRİLİYOR…' : props.connected ? 'YENİDEN BAĞLAN' : 'GÜVENLİ BAĞLAN'}</Text><Text style={styles.connectArrow}>→</Text></Pressable>
    <Pressable onPress={props.onManual} style={styles.manualButton}><Text style={styles.manualText}>{props.showManual ? 'Manuel adresi gizle' : 'PC otomatik bulunamadı mı?'}</Text></Pressable>
  </View>;
}

function StatusTile({ icon, label, value, good }: { icon: string; label: string; value: string; good: boolean }) {
  return <View style={styles.statusTile}><View style={[styles.tileIcon, good && styles.tileIconGood]}><Text style={[styles.tileIconText, good && styles.tileIconTextGood]}>{icon}</Text></View><View><Text style={styles.tileLabel}>{label}</Text><Text numberOfLines={1} style={[styles.tileValue, good && styles.tileValueGood]}>{value}</Text></View></View>;
}

function phaseLabel(phase: string | null | undefined): string {
  const labels: Record<string, string> = { None: 'Ana menü', Lobby: 'Lobi', Matchmaking: 'Maç aranıyor', ReadyCheck: 'Hazır kontrolü', ChampSelect: 'Şampiyon seçimi', InProgress: 'Oyunda', EndOfGame: 'Oyun sonu' };
  return labels[phase ?? ''] ?? phase ?? 'Beklemede';
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#05080f' }, ambientTop: { position: 'absolute', top: -130, left: -50, right: -50, height: 310, borderRadius: 200, backgroundColor: '#0b2530', opacity: .52 },
  container: { width: '100%', maxWidth: 760, alignSelf: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 48, gap: 14 }, containerWide: { paddingHorizontal: 28, paddingTop: 24, gap: 18 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 48 }, logo: { width: 43, height: 43, borderRadius: 13, backgroundColor: '#0d2530', borderWidth: 1, borderColor: '#1f5360', alignItems: 'center', justifyContent: 'center' }, logoText: { color: '#69e1de', fontWeight: '900', fontSize: 21 }, brand: { flex: 1, marginLeft: 11 }, brandName: { color: '#f5f7fb', fontWeight: '900', fontSize: 18 }, brandTag: { color: '#5f7186', fontSize: 8, fontWeight: '800', letterSpacing: 1.7, marginTop: 2 },
  connectionPill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 20, borderWidth: 1, borderColor: '#293344', backgroundColor: '#111722', paddingHorizontal: 10, paddingVertical: 7 }, connectionPillOnline: { borderColor: '#1d5a4d', backgroundColor: '#0b2822' }, liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#626e80' }, liveDotOnline: { backgroundColor: '#62e2ba' }, connectionText: { color: '#778397', fontSize: 8, fontWeight: '900', letterSpacing: .8 }, connectionTextOnline: { color: '#71e0bd' },
  pairingCard: { backgroundColor: '#0d131d', borderRadius: 22, borderWidth: 1, borderColor: '#202c3d', padding: 17, gap: 11, shadowColor: '#000', shadowOpacity: .25, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 5 }, pairingHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }, cardEyebrow: { color: '#58d8d8', fontSize: 9, fontWeight: '900', letterSpacing: 1.7 }, cardTitle: { color: '#f3f5f9', fontSize: 21, fontWeight: '900', marginTop: 4 }, closeButton: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#171e2b', alignItems: 'center', justifyContent: 'center' }, closeText: { color: '#92a0b3', fontSize: 22, lineHeight: 24 },
  discovery: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#080d14', borderRadius: 14, borderWidth: 1, borderColor: '#1b2736', padding: 12 }, radar: { width: 30, height: 30, borderRadius: 15, borderWidth: 1, borderColor: '#374255', alignItems: 'center', justifyContent: 'center' }, radarFound: { borderColor: '#276454', backgroundColor: '#0d3028' }, radarCore: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#687487' }, radarCoreFound: { backgroundColor: '#61dfb7' }, discoveryCopy: { flex: 1, marginLeft: 10 }, discoveryTitle: { color: '#dce2eb', fontWeight: '800', fontSize: 12 }, discoveryMeta: { color: '#667489', fontSize: 9, marginTop: 3 }, discoveryState: { color: '#6f7b8f', fontSize: 8, fontWeight: '900', letterSpacing: .8 }, discoveryStateFound: { color: '#62dcb7' },
  inputLabel: { color: '#758297', fontSize: 8, fontWeight: '900', letterSpacing: 1.25, marginTop: 2 }, input: { minHeight: 50, color: '#eef2f8', backgroundColor: '#080c13', borderWidth: 1, borderColor: '#263346', borderRadius: 13, paddingHorizontal: 14, fontSize: 14 }, connectButton: { minHeight: 51, backgroundColor: '#caa54e', borderRadius: 13, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, connectText: { color: '#11151d', fontSize: 11, fontWeight: '900', letterSpacing: 1 }, connectArrow: { color: '#11151d', fontSize: 20 }, manualButton: { paddingVertical: 3, alignItems: 'center' }, manualText: { color: '#65768d', fontSize: 10, fontWeight: '700' },
  hero: { minHeight: 190, backgroundColor: '#0e1622', borderWidth: 1, borderColor: '#243145', borderRadius: 24, padding: 19, overflow: 'hidden', justifyContent: 'space-between' }, heroPending: { backgroundColor: '#221b0f', borderColor: '#8c6d2b' }, heroGlow: { position: 'absolute', width: 190, height: 190, borderRadius: 100, right: -75, top: -85, backgroundColor: '#1a5961', opacity: .2 }, heroTop: { flexDirection: 'row', alignItems: 'center' }, stateIcon: { width: 52, height: 52, borderRadius: 16, backgroundColor: '#111e2c', borderWidth: 1, borderColor: '#2b3c51', alignItems: 'center', justifyContent: 'center' }, stateIconPending: { backgroundColor: '#403013', borderColor: '#a9822d' }, stateIconText: { color: '#e6bd57', fontSize: 24, fontWeight: '900' }, heroCopy: { flex: 1, marginLeft: 14 }, kicker: { color: '#61d9d8', fontSize: 9, fontWeight: '900', letterSpacing: 1.4 }, kickerPending: { color: '#e8bd58' }, heroTitle: { color: '#f5f7fb', fontSize: 27, fontWeight: '900', letterSpacing: -.5, marginTop: 3 }, heroMessage: { color: '#8f9bae', fontSize: 12, lineHeight: 18, marginVertical: 13 }, acceptButton: { minHeight: 54, borderRadius: 14, backgroundColor: '#e1b94f', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 }, acceptText: { color: '#15140e', fontSize: 12, fontWeight: '900', letterSpacing: 1.2 }, acceptArrow: { color: '#15140e', fontSize: 27, lineHeight: 28 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, statsWide: { gap: 12 }, statusTile: { flexGrow: 1, flexBasis: 105, minWidth: 105, flexDirection: 'row', alignItems: 'center', backgroundColor: '#0b111a', borderWidth: 1, borderColor: '#1e2938', borderRadius: 16, padding: 12 }, tileIcon: { width: 34, height: 34, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#161e2a', marginRight: 9 }, tileIconGood: { backgroundColor: '#0d3028' }, tileIconText: { color: '#758197', fontWeight: '900', fontSize: 10 }, tileIconTextGood: { color: '#5edbb5' }, tileLabel: { color: '#58667a', fontSize: 7, fontWeight: '900', letterSpacing: .9 }, tileValue: { color: '#a5afbf', fontSize: 11, fontWeight: '800', marginTop: 3, maxWidth: 90 }, tileValueGood: { color: '#e6eaf0' },
  controlCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0c121c', borderWidth: 1, borderColor: '#202c3d', borderRadius: 18, padding: 14 }, controlIcon: { width: 40, height: 40, borderRadius: 13, backgroundColor: '#2d2514', alignItems: 'center', justifyContent: 'center' }, controlIconText: { color: '#e2b957', fontSize: 18 }, controlCopy: { flex: 1, marginHorizontal: 12 }, controlTitle: { color: '#e9edf4', fontWeight: '900', fontSize: 13 }, controlDetail: { color: '#6e7c90', fontSize: 9, marginTop: 3, lineHeight: 13 }, pairingLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 4 }, pairingLinkText: { color: '#63758a', fontSize: 10, fontWeight: '700' }, pairingLinkArrow: { color: '#58cfd0', fontSize: 17 },
  footer: { alignItems: 'center', paddingHorizontal: 12, paddingTop: 10 }, footerLine: { width: 34, height: 2, borderRadius: 2, backgroundColor: '#273244', marginBottom: 12 }, footnote: { color: '#59677b', fontSize: 9, textAlign: 'center' }, legal: { color: '#3f4a5b', fontSize: 7, lineHeight: 11, textAlign: 'center', marginTop: 8, maxWidth: 520 }, pressed: { transform: [{ scale: .985 }], opacity: .9 }, disabled: { opacity: .42 }
});
