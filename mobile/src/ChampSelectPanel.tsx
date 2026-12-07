import { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import type { ChampSelectCatalog, ChampionOption, ChampSelectState, SkinOption, SpellOption, Status } from './types';

type Tab = 'champion' | 'spells' | 'runes' | 'skins';
interface Props { draft: ChampSelectState; request: <T>(path: string, init?: RequestInit) => Promise<T>; onStatus: (status: Status) => void; onMessage: (message: string) => void }

const TABS: Array<{ id: Tab; label: string; icon: string }> = [
  { id: 'champion', label: 'Şampiyon', icon: '◈' }, { id: 'spells', label: 'Speller', icon: '✦' },
  { id: 'runes', label: 'Rünler', icon: '◆' }, { id: 'skins', label: 'Skinler', icon: '◇' }
];

export function ChampSelectPanel({ draft, request, onStatus, onMessage }: Props) {
  const { width } = useWindowDimensions();
  const columns = width >= 650 ? 6 : width >= 410 ? 4 : 3;
  const championWidth: `${number}%` = columns === 6 ? '15.2%' : columns === 4 ? '23.4%' : '31.2%';
  const skinWidth: `${number}%` = width >= 560 ? '48.8%' : '100%';
  const [catalog, setCatalog] = useState<ChampSelectCatalog | null>(null);
  const [skins, setSkins] = useState<SkinOption[]>([]);
  const [tab, setTab] = useState<Tab>('champion');
  const [query, setQuery] = useState('');
  const [championId, setChampionId] = useState(draft.selectedChampionId);
  const [spell1Id, setSpell1Id] = useState(draft.spell1Id);
  const [spell2Id, setSpell2Id] = useState(draft.spell2Id);
  const [spellSlot, setSpellSlot] = useState<1 | 2>(1);
  const [busy, setBusy] = useState(false);

  useEffect(() => { void request<ChampSelectCatalog>('/api/champ-select/catalog').then(setCatalog).catch(error => onMessage(error instanceof Error ? error.message : 'Seçim verileri alınamadı.')); }, [request, onMessage]);
  useEffect(() => {
    if (!draft.selectedChampionId || !draft.allowSkinSelection) return;
    void request<SkinOption[]>(`/api/champ-select/skins/${draft.selectedChampionId}`).then(setSkins).catch(() => setSkins([]));
  }, [draft.selectedChampionId, draft.allowSkinSelection, request]);

  const visibleChampions = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase('tr');
    const pool = catalog?.champions.filter(champion => draft.actionType === 'ban' || champion.owned || champion.freeToPlay) ?? [];
    return pool.filter(champion => !normalized || champion.name.toLocaleLowerCase('tr').includes(normalized)).slice(0, normalized ? 72 : columns * 6);
  }, [catalog, query, draft.actionType, columns]);
  const chosen = catalog?.champions.find(champion => champion.id === championId);

  const act = async (path: string, method: 'POST' | 'PUT', body: object, success: string) => {
    setBusy(true);
    try { const next = await request<Status>(path, { method, body: JSON.stringify(body) }); onStatus(next); onMessage(success); }
    catch (error) { onMessage(error instanceof Error ? error.message : 'İşlem tamamlanamadı.'); }
    finally { setBusy(false); }
  };
  const selectRune = async (pageId: number) => {
    await act('/api/champ-select/rune-page', 'PUT', { pageId }, 'Rün sayfası seçildi.');
    setCatalog(current => current ? { ...current, runePages: current.runePages.map(page => ({ ...page, isCurrent: page.id === pageId })) } : current);
  };
  const chooseSpell = (spell: SpellOption) => {
    if (spellSlot === 1) { if (spell.id === spell2Id) setSpell2Id(spell1Id); setSpell1Id(spell.id); setSpellSlot(2); }
    else { if (spell.id === spell1Id) setSpell1Id(spell2Id); setSpell2Id(spell.id); setSpellSlot(1); }
  };

  const seconds = draft.timeLeftMs === null ? null : Math.max(0, Math.ceil(draft.timeLeftMs / 1000));
  const actionTitle = draft.actionInProgress ? (draft.actionType === 'ban' ? 'Ban sıran geldi' : 'Seçim sıran geldi') : 'Takım seçimi sürüyor';

  return <View style={styles.shell}>
    <View style={styles.hero}>
      <View style={styles.heroAccent} />
      <View style={styles.draftMark}><Text style={styles.draftMarkText}>D</Text></View>
      <View style={styles.heroCopy}><Text style={styles.eyebrow}>CANLI DRAFT MERKEZİ</Text><Text style={styles.heroTitle}>{actionTitle}</Text><Text style={styles.heroMeta}>{draft.actionInProgress ? 'Seçimini kilitlemek için süren dolmadan onayla' : 'Sıran geldiğinde kontroller aktif olacak'}</Text></View>
      <View style={[styles.timer, draft.actionInProgress && styles.timerLive]}><Text style={styles.timerValue}>{seconds ?? '•'}</Text><Text style={styles.timerLabel}>{seconds === null ? 'BEKLE' : 'SN'}</Text></View>
    </View>

    <View style={styles.tabs}>{TABS.map(item => <Pressable key={item.id} onPress={() => setTab(item.id)} style={[styles.tab, tab === item.id && styles.tabActive]}><Text style={[styles.tabIcon, tab === item.id && styles.tabIconActive]}>{item.icon}</Text><Text style={[styles.tabText, tab === item.id && styles.tabTextActive]}>{item.label}</Text>{tab === item.id && <View style={styles.tabIndicator} />}</Pressable>)}</View>

    {tab === 'champion' && <View style={styles.section}>
      <View style={styles.sectionHeading}><View><Text style={styles.sectionKicker}>{draft.actionType === 'ban' ? 'YASAKLAMA' : 'ŞAMPİYON SEÇİMİ'}</Text><Text style={styles.sectionTitle}>{draft.actionType === 'ban' ? 'Rakibin seçimini engelle' : 'Şampiyonunu belirle'}</Text></View><Text style={styles.count}>{visibleChampions.length}</Text></View>
      <View style={styles.searchWrap}><Text style={styles.searchIcon}>⌕</Text><TextInput value={query} onChangeText={setQuery} placeholder="İsme göre şampiyon ara" placeholderTextColor="#5f6b7d" autoCorrect={false} style={styles.search} />{query.length > 0 && <Pressable onPress={() => setQuery('')}><Text style={styles.clear}>×</Text></Pressable>}</View>
      {chosen && <View style={styles.selectedChampion}><Image source={{ uri: championImage(chosen.id) }} style={styles.selectedPortrait} /><View style={styles.selectedCopy}><Text style={styles.selectedLabel}>SEÇİLİ ŞAMPİYON</Text><Text style={styles.selectedName}>{chosen.name}</Text></View><View style={styles.selectedCheck}><Text style={styles.selectedCheckText}>✓</Text></View></View>}
      <View style={styles.grid}>{visibleChampions.map(champion => <ChampionCard key={champion.id} width={championWidth} champion={champion} selected={champion.id === championId} disabled={draft.bans.includes(champion.id) || draft.allyPicks.includes(champion.id) || draft.enemyPicks.includes(champion.id)} onPress={() => setChampionId(champion.id)} />)}</View>
      {!catalog && <LoadingCard text="Şampiyonlar hazırlanıyor…" />}
      {!query && (catalog?.champions.length ?? 0) > visibleChampions.length && <Text style={styles.hint}>Daha fazla şampiyon için arama alanını kullan.</Text>}
      <ActionButton disabled={!draft.actionInProgress || !chosen || busy} busy={busy} label={chosen ? `${chosen.name.toLocaleUpperCase('tr')} · ${draft.actionType === 'ban' ? 'BANLA' : 'KİLİTLE'}` : 'ŞAMPİYON SEÇ'} onPress={() => void act('/api/champ-select/champion', 'POST', { championId }, draft.actionType === 'ban' ? `${chosen?.name} banlandı.` : `${chosen?.name} seçildi.`)} />
    </View>}

    {tab === 'spells' && <View style={styles.section}>
      <View><Text style={styles.sectionKicker}>YÜKLEME AYARLARI</Text><Text style={styles.sectionTitle}>Sihirdar büyülerini seç</Text><Text style={styles.sectionDescription}>Bir slot seç, ardından kullanmak istediğin büyüye dokun.</Text></View>
      <View style={styles.spellSlots}><SpellSlot index={1} selected={spellSlot === 1} spell={catalog?.spells.find(spell => spell.id === spell1Id)} onPress={() => setSpellSlot(1)} /><View style={styles.slotDivider}><Text style={styles.slotDividerText}>+</Text></View><SpellSlot index={2} selected={spellSlot === 2} spell={catalog?.spells.find(spell => spell.id === spell2Id)} onPress={() => setSpellSlot(2)} /></View>
      <View style={styles.spellGrid}>{catalog?.spells.map(spell => { const slot = spell.id === spell1Id ? 1 : spell.id === spell2Id ? 2 : null; return <Pressable key={spell.id} onPress={() => chooseSpell(spell)} style={[styles.spellCard, slot && styles.spellCardActive]}><View style={[styles.spellGlyph, slot && styles.spellGlyphActive]}><Text style={styles.spellGlyphText}>{spell.name.slice(0, 1).toLocaleUpperCase('tr')}</Text></View><Text numberOfLines={1} style={styles.spellName}>{spell.name}</Text><Text style={[styles.spellBadge, slot && styles.spellBadgeActive]}>{slot ? `${slot}. SLOT` : 'SEÇ'}</Text></Pressable>; })}</View>
      {!catalog && <LoadingCard text="Speller hazırlanıyor…" />}
      <ActionButton disabled={!spell1Id || !spell2Id || spell1Id === spell2Id || busy} busy={busy} label="SPELLERİ UYGULA" onPress={() => void act('/api/champ-select/spells', 'PUT', { spell1Id, spell2Id }, 'Speller güncellendi.')} />
    </View>}

    {tab === 'runes' && <View style={styles.section}>
      <View><Text style={styles.sectionKicker}>OYUN TARZI</Text><Text style={styles.sectionTitle}>Rün sayfanı etkinleştir</Text><Text style={styles.sectionDescription}>League istemcisinde kayıtlı rün sayfalarından birini seç.</Text></View>
      <View style={styles.optionList}>{catalog?.runePages.map((page, index) => <Pressable key={page.id} disabled={busy} onPress={() => void selectRune(page.id)} style={[styles.runeCard, page.isCurrent && styles.runeCardActive]}><View style={[styles.runeIcon, page.isCurrent && styles.runeIconActive]}><Text style={styles.runeIconText}>{['◆', '✦', '⬡', '◈'][index % 4]}</Text></View><View style={styles.runeCopy}><Text numberOfLines={1} style={styles.runeName}>{page.name}</Text><Text style={styles.runeMeta}>{page.isEditable ? 'Düzenlenebilir özel sayfa' : 'League hazır rün sayfası'}</Text></View><View style={[styles.choice, page.isCurrent && styles.choiceActive]}><Text style={[styles.choiceText, page.isCurrent && styles.choiceTextActive]}>{page.isCurrent ? 'AKTİF' : 'SEÇ'}</Text></View></Pressable>)}</View>
      {!catalog && <LoadingCard text="Rün sayfaları hazırlanıyor…" />}
    </View>}

    {tab === 'skins' && <View style={styles.section}>
      <View><Text style={styles.sectionKicker}>KOLEKSİYON</Text><Text style={styles.sectionTitle}>{chosen?.name ?? 'Şampiyon'} kostümleri</Text><Text style={styles.sectionDescription}>Sahip olduğun kostümlerden birini bu maç için etkinleştir.</Text></View>
      {!draft.selectedChampionId && <EmptyState icon="◇" title="Önce şampiyon seç" detail="Skin seçenekleri, şampiyon seçimin tamamlandığında burada görünecek." />}
      {!!draft.selectedChampionId && !draft.allowSkinSelection && <EmptyState icon="×" title="Skin seçimi kapalı" detail="Bu oyun modu skin değişikliğine izin vermiyor." />}
      {!!draft.selectedChampionId && draft.allowSkinSelection && skins.length === 0 && <LoadingCard text="Kostümler hazırlanıyor…" />}
      <View style={styles.skinList}>{draft.selectedChampionId && draft.allowSkinSelection ? skins.map(skin => <Pressable key={skin.id} disabled={busy} onPress={() => void act('/api/champ-select/skin', 'PUT', { skinId: skin.id }, `${skin.name} seçildi.`)} style={[styles.skinCard, { width: skinWidth }, skin.id === draft.selectedSkinId && styles.skinActive]}><Image source={{ uri: skinImage(chosen, skin.id) }} style={styles.skinImage} /><View style={styles.skinOverlay} /><View style={styles.skinShade}><View style={styles.skinCopy}><Text numberOfLines={1} style={styles.skinName}>{skin.name}</Text><Text style={styles.skinOwned}>{skin.isBase ? 'KLASİK' : 'KOLEKSİYONUNDA'}</Text></View>{skin.id === draft.selectedSkinId && <View style={styles.activeBadge}><Text style={styles.activeBadgeText}>✓ AKTİF</Text></View>}</View></Pressable>) : null}</View>
    </View>}
  </View>;
}

function ChampionCard({ champion, selected, disabled, onPress, width }: { champion: ChampionOption; selected: boolean; disabled: boolean; onPress: () => void; width: `${number}%` }) {
  return <Pressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.champion, { width }, selected && styles.championActive, disabled && styles.championDisabled, pressed && styles.pressed]}><Image source={{ uri: championImage(champion.id) }} style={styles.championImage} /><View style={styles.championShade} />{selected && <View style={styles.championCheck}><Text style={styles.championCheckText}>✓</Text></View>}<Text numberOfLines={1} style={styles.championName}>{champion.name}</Text>{champion.freeToPlay && !champion.owned && <Text style={styles.freeBadge}>ÜCRETSİZ</Text>}</Pressable>;
}

function SpellSlot({ index, selected, spell, onPress }: { index: 1 | 2; selected: boolean; spell?: SpellOption; onPress: () => void }) {
  return <Pressable onPress={onPress} style={[styles.spellSlot, selected && styles.spellSlotActive]}><Text style={styles.spellSlotLabel}>{index}. SLOT</Text><View style={styles.slotContent}><View style={[styles.slotGlyph, selected && styles.slotGlyphActive]}><Text style={styles.slotGlyphText}>{spell?.name.slice(0, 1).toLocaleUpperCase('tr') ?? '+'}</Text></View><Text numberOfLines={1} style={styles.spellSlotName}>{spell?.name ?? 'Büyü seç'}</Text></View>{selected && <Text style={styles.editing}>SEÇİLİYOR</Text>}</Pressable>;
}

function ActionButton({ disabled, busy, label, onPress }: { disabled: boolean; busy: boolean; label: string; onPress: () => void }) {
  return <Pressable disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.primary, disabled && styles.disabled, pressed && styles.pressed]}><Text style={styles.primaryText}>{busy ? 'İŞLENİYOR…' : label}</Text><Text style={styles.primaryArrow}>→</Text></Pressable>;
}
function LoadingCard({ text }: { text: string }) { return <View style={styles.loading}><View style={styles.loadingDot} /><Text style={styles.loadingText}>{text}</Text></View>; }
function EmptyState({ icon, title, detail }: { icon: string; title: string; detail: string }) { return <View style={styles.empty}><Text style={styles.emptyIcon}>{icon}</Text><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptyDetail}>{detail}</Text></View>; }
function championImage(id: number): string { return `https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/default/v1/champion-icons/${id}.png`; }
function skinImage(champion: ChampionOption | undefined, skinId: number): string { return champion ? `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${champion.alias}_${skinId % 1000}.jpg` : ''; }

const styles = StyleSheet.create({
  shell: { backgroundColor: '#090f18', borderRadius: 24, borderWidth: 1, borderColor: '#243246', overflow: 'hidden', shadowColor: '#000', shadowOpacity: .3, shadowRadius: 22, shadowOffset: { width: 0, height: 12 }, elevation: 7 },
  hero: { minHeight: 118, padding: 17, backgroundColor: '#101b28', flexDirection: 'row', alignItems: 'center', overflow: 'hidden' }, heroAccent: { position: 'absolute', width: 180, height: 180, borderRadius: 90, right: -70, top: -100, backgroundColor: '#145660', opacity: .28 }, draftMark: { width: 46, height: 46, borderRadius: 15, backgroundColor: '#0d3037', borderWidth: 1, borderColor: '#23616b', alignItems: 'center', justifyContent: 'center' }, draftMarkText: { color: '#62d9da', fontSize: 20, fontWeight: '900' }, heroCopy: { flex: 1, marginHorizontal: 12 }, eyebrow: { color: '#58d4d4', fontSize: 8, fontWeight: '900', letterSpacing: 1.55 }, heroTitle: { color: '#f4f6fa', fontSize: 19, fontWeight: '900', marginTop: 4 }, heroMeta: { color: '#76869a', fontSize: 9, lineHeight: 13, marginTop: 3 }, timer: { width: 48, height: 56, borderRadius: 16, backgroundColor: '#172130', alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#334155' }, timerLive: { borderColor: '#9d792c', backgroundColor: '#342812' }, timerValue: { color: '#f0c860', fontSize: 18, fontWeight: '900' }, timerLabel: { color: '#806d43', fontSize: 7, fontWeight: '900', letterSpacing: .8, marginTop: 1 },
  tabs: { flexDirection: 'row', backgroundColor: '#070c13', borderTopWidth: 1, borderBottomWidth: 1, borderColor: '#1c2838' }, tab: { flex: 1, minHeight: 61, alignItems: 'center', justifyContent: 'center', gap: 3 }, tabActive: { backgroundColor: '#0d1924' }, tabIcon: { color: '#566478', fontSize: 15 }, tabIconActive: { color: '#58d8d8' }, tabText: { color: '#667387', fontWeight: '800', fontSize: 9 }, tabTextActive: { color: '#dff7f6' }, tabIndicator: { position: 'absolute', bottom: -1, left: '28%', right: '28%', height: 2, borderRadius: 2, backgroundColor: '#55d9d7' },
  section: { padding: 15, gap: 14 }, sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, sectionKicker: { color: '#bd9947', fontSize: 8, fontWeight: '900', letterSpacing: 1.3 }, sectionTitle: { color: '#eff2f6', fontSize: 19, fontWeight: '900', marginTop: 4 }, sectionDescription: { color: '#6d7a8d', fontSize: 10, lineHeight: 15, marginTop: 5 }, count: { color: '#627188', fontSize: 10, fontWeight: '900', borderRadius: 10, borderWidth: 1, borderColor: '#273448', paddingHorizontal: 9, paddingVertical: 5 },
  searchWrap: { flexDirection: 'row', alignItems: 'center', minHeight: 48, backgroundColor: '#060a10', borderRadius: 14, borderWidth: 1, borderColor: '#253247', paddingHorizontal: 13 }, searchIcon: { color: '#688095', fontSize: 20, marginRight: 8 }, search: { flex: 1, color: '#edf1f7', fontSize: 13, paddingVertical: 10 }, clear: { color: '#79869a', fontSize: 22, paddingHorizontal: 4 },
  selectedChampion: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#161b17', borderWidth: 1, borderColor: '#655426', borderRadius: 14, padding: 8 }, selectedPortrait: { width: 46, height: 46, borderRadius: 10 }, selectedCopy: { flex: 1, marginLeft: 11 }, selectedLabel: { color: '#8c794b', fontSize: 7, fontWeight: '900', letterSpacing: 1 }, selectedName: { color: '#f2e5bd', fontSize: 15, fontWeight: '900', marginTop: 3 }, selectedCheck: { width: 29, height: 29, borderRadius: 15, backgroundColor: '#b48d39', alignItems: 'center', justifyContent: 'center' }, selectedCheckText: { color: '#10120f', fontWeight: '900' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, champion: { aspectRatio: .78, minWidth: 0, backgroundColor: '#111925', borderRadius: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#253247' }, championActive: { borderColor: '#d0aa4d', borderWidth: 2 }, championDisabled: { opacity: .22 }, championImage: { width: '100%', height: '77%' }, championShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '38%', backgroundColor: 'rgba(5,8,13,.78)' }, championName: { position: 'absolute', left: 5, right: 5, bottom: 8, color: '#e8edf4', fontSize: 9, fontWeight: '800', textAlign: 'center' }, championCheck: { position: 'absolute', right: 5, top: 5, width: 19, height: 19, borderRadius: 10, backgroundColor: '#d1aa4c', alignItems: 'center', justifyContent: 'center' }, championCheckText: { color: '#10130f', fontSize: 10, fontWeight: '900' }, freeBadge: { position: 'absolute', left: 4, top: 4, backgroundColor: 'rgba(7,39,43,.9)', color: '#6cdddd', fontSize: 5, fontWeight: '900', paddingHorizontal: 4, paddingVertical: 2, borderRadius: 5 }, hint: { color: '#606e82', fontSize: 9, textAlign: 'center' },
  primary: { minHeight: 53, backgroundColor: '#d4ad4e', borderRadius: 14, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, primaryText: { color: '#11140e', fontWeight: '900', fontSize: 11, letterSpacing: .8 }, primaryArrow: { color: '#11140e', fontSize: 20 }, disabled: { opacity: .35 }, pressed: { transform: [{ scale: .985 }], opacity: .9 },
  spellSlots: { flexDirection: 'row', alignItems: 'center' }, spellSlot: { flex: 1, minWidth: 0, minHeight: 105, backgroundColor: '#101722', borderRadius: 16, borderWidth: 1, borderColor: '#28364a', padding: 11 }, spellSlotActive: { backgroundColor: '#10272c', borderColor: '#3d9b9a' }, spellSlotLabel: { color: '#6e7d91', fontSize: 7, fontWeight: '900', letterSpacing: 1 }, slotContent: { flex: 1, flexDirection: 'row', alignItems: 'center', marginTop: 7 }, slotGlyph: { width: 37, height: 37, borderRadius: 11, backgroundColor: '#222c3a', alignItems: 'center', justifyContent: 'center' }, slotGlyphActive: { backgroundColor: '#15515a' }, slotGlyphText: { color: '#d8e8ed', fontSize: 16, fontWeight: '900' }, spellSlotName: { flex: 1, color: '#e5eaf0', fontWeight: '800', fontSize: 11, marginLeft: 8 }, editing: { color: '#56d4d3', fontSize: 6, fontWeight: '900', letterSpacing: 1 }, slotDivider: { width: 25, height: 25, borderRadius: 13, marginHorizontal: -3, zIndex: 2, backgroundColor: '#253044', alignItems: 'center', justifyContent: 'center' }, slotDividerText: { color: '#9da8b7', fontWeight: '900' },
  spellGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 }, spellCard: { flexGrow: 1, flexBasis: 100, minWidth: 98, maxWidth: 180, backgroundColor: '#101722', borderRadius: 13, borderWidth: 1, borderColor: '#253247', padding: 9, alignItems: 'center' }, spellCardActive: { backgroundColor: '#10272c', borderColor: '#3e918f' }, spellGlyph: { width: 36, height: 36, borderRadius: 11, backgroundColor: '#202b39', alignItems: 'center', justifyContent: 'center' }, spellGlyphActive: { backgroundColor: '#15505a' }, spellGlyphText: { color: '#e3edf0', fontSize: 15, fontWeight: '900' }, spellName: { color: '#dbe1e9', fontSize: 9, fontWeight: '800', marginTop: 6, maxWidth: '100%' }, spellBadge: { color: '#58677b', fontSize: 6, fontWeight: '900', letterSpacing: .7, marginTop: 4 }, spellBadgeActive: { color: '#59d4d3' },
  optionList: { gap: 9 }, runeCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#0e151f', borderRadius: 15, borderWidth: 1, borderColor: '#253247', padding: 12 }, runeCardActive: { backgroundColor: '#182116', borderColor: '#806d33' }, runeIcon: { width: 42, height: 42, borderRadius: 13, backgroundColor: '#1c2735', alignItems: 'center', justifyContent: 'center' }, runeIconActive: { backgroundColor: '#3a321a' }, runeIconText: { color: '#d3ad50', fontSize: 17 }, runeCopy: { flex: 1, marginLeft: 11 }, runeName: { color: '#e7ebf1', fontWeight: '900', fontSize: 12 }, runeMeta: { color: '#68768a', fontSize: 8, marginTop: 4 }, choice: { minWidth: 43, borderRadius: 9, backgroundColor: '#1a2432', paddingHorizontal: 8, paddingVertical: 6, alignItems: 'center' }, choiceActive: { backgroundColor: '#b38e39' }, choiceText: { color: '#718096', fontSize: 7, fontWeight: '900' }, choiceTextActive: { color: '#12140f' },
  skinList: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 }, skinCard: { height: 142, borderRadius: 15, overflow: 'hidden', borderWidth: 1, borderColor: '#2a384d' }, skinActive: { borderColor: '#d2aa4c', borderWidth: 2 }, skinImage: { width: '100%', height: '100%' }, skinOverlay: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(5,8,13,.13)' }, skinShade: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 11, backgroundColor: 'rgba(5,8,13,.82)', flexDirection: 'row', alignItems: 'center' }, skinCopy: { flex: 1 }, skinName: { color: '#f1f3f7', fontWeight: '900', fontSize: 11 }, skinOwned: { color: '#7a8799', fontSize: 6, fontWeight: '900', letterSpacing: .8, marginTop: 3 }, activeBadge: { borderRadius: 8, backgroundColor: '#d0a84b', paddingHorizontal: 7, paddingVertical: 5 }, activeBadgeText: { color: '#11140f', fontWeight: '900', fontSize: 7 },
  loading: { minHeight: 65, borderRadius: 14, backgroundColor: '#0e151f', borderWidth: 1, borderColor: '#222e3f', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }, loadingDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#58d7d5' }, loadingText: { color: '#748196', fontSize: 10, fontWeight: '700' }, empty: { alignItems: 'center', borderRadius: 16, backgroundColor: '#0d141e', borderWidth: 1, borderColor: '#222e3f', padding: 24 }, emptyIcon: { color: '#b89441', fontSize: 25 }, emptyTitle: { color: '#e8ecf2', fontSize: 14, fontWeight: '900', marginTop: 8 }, emptyDetail: { color: '#6c798d', fontSize: 9, lineHeight: 14, textAlign: 'center', marginTop: 5, maxWidth: 260 }
});
