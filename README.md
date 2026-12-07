# ReadyLink Companion

Windows masaüstü uygulaması ile aynı yerel ağdaki Android telefondan League of Legends hazır kontrolünü kabul etmeyi ve şampiyon seçimi sırasında kendi pick/ban, kayıtlı rün sayfası, summoner spell ve sahip olunan skin seçimlerini yönetmeyi sağlar. Otomatik kabul her Windows uygulaması başlangıcında kapalıdır, telefon kapansa da masaüstü uygulaması çalıştığı sürece ayar korunur.

> Riot Games, League Client API'yi (LCU) üçüncü taraf uygulamalar için resmen desteklemez. İstemci güncellemeleri ürünü bozabilir. Proje oyun belleğini okumaz, oyun içi kontrol sağlamaz ve genel amaçlı LCU proxy'si açmaz.

## Repo yapısı

Bu proje tek bir npm workspaces monoreposudur:

- `agent`: LCU bağlantısı, güvenli yerel API, WebSocket ve mock testleri
- `desktop`: Windows Electron uygulaması ve kurulum paketi yapılandırması
- `mobile`: Expo/React Native Android uygulaması ve native Android projesi
- `docs`: gizlilik ve yayın kontrol belgeleri
- `website`: kullanıcılara yönelik statik tanıtım sitesi ve gizlilik politikası sayfası (derleme gerektirmez; herhangi bir statik barındırmaya olduğu gibi yüklenir)

Kaynak kod Git reposunda tutulur. Boyutu büyük ve imzalanabilir çıktılar olan APK, AAB ve Windows installer dosyaları commit edilmez; sürüm oluşturulduğunda GitHub Releases varlığı olarak yüklenir. Her push ve pull request'te `.github/workflows/ci.yml` TypeScript, lint, test ve masaüstü derlemelerini çalıştırır.

## Gereksinimler

- Windows 10/11, Node.js 22+ ve npm
- Android telefon ve PC aynı yerel ağda
- Mobil geliştirme için USB hata ayıklama destekli Android SDK veya EAS Build hesabı

## Geliştirme kurulumu

Repo kökünde:

```powershell
npm install
```

Windows masaüstü uygulamasını başlatın:

```powershell
npm run dev -w desktop
```

GUI; PC adresini, eşleştirme anahtarını, League bağlantısını ve telefon bağlantı sayısını gösterir. Kapatma düğmesi uygulamayı sistem tepsisine küçültür. Tamamen kapatmak için tepsi menüsünden **Çıkış** seçilir.

Terminal agentı yalnızca geliştirme ve mock testleri için ayrıca çalıştırılabilir:

```powershell
npm run agent
```

Agent League kurulumunu yaygın Windows yollarındaki `lockfile` üzerinden bulur. Bulamazsa League of Legends kurulum klasörünü verin:

```powershell
npm run dev -w agent -- --league-path "D:\Riot Games\League of Legends"
```

Mobil uygulamaya yalnızca Windows GUI'de her başlangıçta rastgele üretilen eşleştirme anahtarını girin. Windows uygulaması `_readylink._tcp` mDNS servisini yayınlar; telefon aynı Wi‑Fi ağındaki IP ve portu otomatik bulur. Anahtar veya LCU bilgisi mDNS kaydında yayınlanmaz. Windows Güvenlik Duvarı sorarsa ReadyLink için yalnızca **Özel ağlar** erişimine izin verin. Uygulama `3210` doluysa `3211`-`3219` arasında boş bir porta otomatik geçer.

Başka bir terminalde mobil uygulamayı başlatın:

```powershell
npm run mobile
```

Proje Expo SDK 58 ve native mDNS modülü kullanır. Bu nedenle IP'siz keşif **Expo Go içinde çalışmaz**; geliştirme APK'sı gerekir. Telefon USB hata ayıklaması açıkken:

```powershell
npm exec -w mobile -- expo run:android
```

Ardından Metro'yu `npm run mobile -- --clear` ile başlatın. PC otomatik bulunamazsa mobildeki **PC bulunamıyor mu?** alanından adres elle girilebilir. Bazı modemlerdeki istemci/AP yalıtımı multicast trafiğini engeller; bu durumda iki cihazı normal ev ağına alın veya manuel adresi kullanın.

Metro olmadan telefona kurulabilen yerel test APK'sını üretmek için Android Studio'nun JDK 17'siyle:

```powershell
cd mobile\android
$env:JAVA_HOME="C:\Program Files\Android\Android Studio\jbr"
.\gradlew.bat assembleRelease
adb install -r .\app\build\outputs\apk\release\app-release.apk
```

Bu yerel release APK geliştirme/test anahtarıyla imzalanır; herkese açık mağaza sürümünde kendi güvenli imza anahtarınızı veya EAS production imzasını kullanın.

`app.json`, aynı yerel ağ iletişimi için Android `usesCleartextTraffic` ayarını ekler. Bu sürüm yalnızca güvenilen aynı LAN içindir; portu internete yönlendirmeyin.

## Dağıtım paketleri

Windows NSIS installer:

```powershell
npm run dist -w desktop
```

Çıktı `desktop/release/ReadyLink-Companion-Setup-0.2.0.exe` olur. Genel yayın öncesinde installer Authenticode ile imzalanmalıdır.

Android iç test APK ve Play Store AAB:

```powershell
npx eas-cli build -p android --profile preview
npx eas-cli build -p android --profile production
```

Riot kaydı, kod imzalama, mağaza ve gizlilik adımları için [yayın kontrol listesine](docs/RELEASE_CHECKLIST_TR.md) ve [gizlilik bildirimine](docs/PRIVACY_TR.md) bakın.

## LoL olmadan mock denemesi

```powershell
npm run dev -w agent -- --mock
```

Mobil uygulama bağlandıktan sonra agent terminalinde:

- `m` + Enter: yeni maç bulundu
- `c` + Enter: manuel pick sırası olan şampiyon seçimi ekranı
- `b` + Enter: manuel ban sırası olan şampiyon seçimi ekranı
- `x` + Enter: hemen süresi dolan maç
- `q` + Enter: agentı kapat

Manuel kabul için `m` yazıp mobilde **KABUL ET**'e basın. Otomatik kabul için anahtarı açıp tekrar `m` yazın. Draft tasarımını denemek için `c` veya `b` yazın; telefonda açılan **Draft Merkezi** üzerinden şampiyon, spell, kayıtlı rün sayfası ve skin seçebilirsiniz. Mobil uygulama ön plandaysa yeni maçta uyarı ve titreşim oluşur. Arka plan push bildirimi ve internet üzerinden erişim bilinçli olarak kapsam dışıdır.

## Doğrulama

```powershell
npm test
npm run typecheck
npm run lint
npm run build -w agent
npm run build -w desktop
```

Test paketi anahtarlı HTTP/WebSocket bağlantısını, maç bulunmasını, manuel/otomatik kabulü, süresi geçmiş kabulü, eşzamanlı kabulün tek isteğe indirgenmesini ve manuel pick/spell/rün/skin kontrollerini kapsar.

## API sınırı ve güvenlik

- `GET /api/status`: izin verilen genel durum
- `POST /api/accept`: yalnızca mevcut hazır kontrolünü kabul eder
- `PUT /api/auto-accept`: agentın otomatik kabul ayarını değiştirir
- `/api/champ-select/*`: yalnızca kullanıcının aktif pick/ban, spell, kayıtlı rün sayfası ve sahip olunan skin işlemleri
- `GET /ws?key=...`: durum güncellemeleri

HTTP çağrıları `Authorization: Bearer <anahtar>` ile doğrulanır. WebSocket, React Native istemcisindeki header kısıtı nedeniyle anahtarı sorgu parametresinde gönderir; agent anahtarı loglamaz. LCU portu ve parolası yalnızca PC belleğinde kalır. Her şampiyon seçimi işlemi agent tarafından güncel oturum, aktif sıra, sahiplik ve izin verilen katalog üzerinden yeniden doğrulanır; genel amaçlı LCU proxy'si yoktur.
