# ReadyLink Companion Gizlilik Bildirimi

Son güncelleme: 7 Aralık 2026

ReadyLink Companion, League of Legends istemcisindeki izin verilen yerel işlemleri aynı yerel ağdaki kullanıcının Android cihazına taşır.

## Toplanan veriler

ReadyLink Companion geliştiricisine ait bir sunucuya kişisel veri, Riot hesabı bilgisi, LCU parolası, maç geçmişi veya kullanım analitiği göndermez. Uygulamada reklam ve izleme SDK'sı yoktur.

Windows yardımcısı LCU bağlantı bilgilerini yalnızca bilgisayar belleğinde kullanır ve diske veya loglara yazmaz. Telefon eşleştirme anahtarını Android SecureStore içinde saklar.

## Ağ trafiği

Telefon ve Windows yardımcısı aynı yerel ağda doğrudan haberleşir. Windows uygulaması IP ve portun otomatik bulunması için `_readylink._tcp` mDNS servis adı yayınlar; eşleştirme anahtarı ve LCU bilgileri keşif kaydına eklenmez. Mevcut sürüm yerel HTTP/WebSocket kullanır; bu nedenle yalnızca güvenilen özel ağlarda kullanılmalı ve Windows portu internete yönlendirilmemelidir.

Şampiyon ve skin görselleri Riot Data Dragon veya CommunityDragon kaynaklarından yüklenebilir. Bu kaynaklara yapılan isteklerde cihazın IP adresi ilgili kaynak sağlayıcı tarafından görülebilir ve onların gizlilik koşulları geçerli olabilir.

## Silme

Android uygulamasını kaldırmak SecureStore içindeki eşleştirme anahtarını siler. Windows uygulamasını kaldırdıktan sonra `%APPDATA%\ReadyLink Companion` klasörü kullanıcı ayarlarını içerebilir ve kullanıcı tarafından silinebilir.

## İletişim

Herkese açık yayından önce destek e-posta adresi ve barındırılan gizlilik politikası URL'si bu bölüme eklenmelidir.

ReadyLink Companion is not endorsed by Riot Games and does not reflect the views or opinions of Riot Games or anyone officially involved in producing or managing Riot Games properties. Riot Games and all associated properties are trademarks or registered trademarks of Riot Games, Inc.
