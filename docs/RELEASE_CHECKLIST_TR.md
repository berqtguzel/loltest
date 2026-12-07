# Herkese Açık Yayın Kontrol Listesi

Kod ve paketleme yapısı yayın adayıdır; aşağıdaki hesap, hukuk ve imzalama adımları tamamlanmadan genel dağıtım yapılmamalıdır.

## Riot kaydı

- Ürünü Riot Developer Portal'da kaydet.
- LCU kullandığını ve kullanılan uçları açıkça belirt: gameflow, ready-check, champ-select, perks, summoner, champions ve game-data.
- Telefonun yalnızca aynı kullanıcının yerel istemcisini kontrol ettiğini; genel amaçlı proxy, oyun belleği okuma veya oyun içi otomasyon olmadığını belirt.
- Riot'un zorunlu yasal bildirimini mağaza açıklamasında, uygulamada ve web sitesinde görünür tut.
- Ürün adı, simge ve tanıtım malzemelerinde Riot/League logolarını veya resmi ürün izlenimi veren tasarımı kullanma.

## Windows

- Bir Authenticode EV veya standart kod imzalama sertifikası edin.
- CI sırrı olarak `CSC_LINK` ve `CSC_KEY_PASSWORD` tanımla; sertifikayı repoya koyma.
- `npm run dist -w desktop` ile imzalı installer üret.
- Temiz Windows 10 ve 11 makinelerinde kurulum, kaldırma, SmartScreen, özel ağ güvenlik duvarı, sistem tepsisi ve otomatik başlatmayı test et.
- İmzalı `.exe` için SHA-256 özeti yayınla.
- Güncelleme kanalı belirlenmeden otomatik güncelleme ekleme; GitHub Releases veya imzalı HTTPS sunucusu seçildikten sonra electron-updater yapılandır.

## Android / Google Play

- Expo hesabı ve Google Play Console uygulaması oluştur.
- `docs/PRIVACY_TR.md` metnini herkese açık HTTPS URL'sinde barındır ve Play Console'a gir.
- Veri Güvenliği formunda yerel ağ iletişimini ve dış görsel kaynaklarını doğru beyan et.
- İç test APK'sı: `npx eas-cli build -p android --profile preview`.
- Play Store AAB: `npx eas-cli build -p android --profile production`.
- Önce kapalı/iç test kanalında gerçek cihaz, farklı modemler ve Android 7+ sürümlerinde test et.
- Store listing içinde aynı Wi-Fi gereksinimini, desteklenmeyen LCU bağımlılığını ve arka plan push olmadığını açıkça yaz.

## Operasyon

- Destek e-posta adresi, kullanım koşulları, gizlilik URL'si ve güvenlik bildirim kanalı oluştur.
- Her League yaması sonrası LCU smoke testlerini çalıştır.
- Sürüm numarasını Windows ve Android'de birlikte artır.
- İmzalı artefaktları zararlı yazılım taramasından geçir ve yayın hashlerini sakla.
