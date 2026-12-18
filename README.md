# A Keelful of Weather · Ortak Deniz

İzometrik açık deniz oyunu. Tek oda, en fazla 16 gerçek oyuncu, 4 sunucu botu, 75 ortak sandık. İnsanlar farklı güvenli noktalarda başlar ve radarda daha parlak görünür. Tek kişilik sefer ve online puan birbirinden ayrıdır. Tek kişilik normal sandık yerleri sefer ile kaydedilir; eski kayıtlar ilk açılışta yeni başlangıç sandıkları dağıtmaz.

## Oyna
- Tek kişilik: `public/index.html` dosyasını indirip aç.
- İki sekmeyle yerel test: Node 22+ ile `npm start`, sonra `http://127.0.0.1:8787` adresini iki ayrı sekmede aç ve **Ortak Deniz**'e katıl.
- Test: `npm test`. Çevrimiçi oturumlar geçicidir; kalıcı hesap/çevrimiçi skor ve tekneler arası fiziksel çarpışma bu sürümde yok. Tek kişilik çarpışmalar korunmuştur.

## Tek ortak canlı link
GitHub Pages tek başına oda sunucusu çalıştırmaz. Cloudflare **Workers & Pages → Create application → GitHub** üzerinden bu deponun ana dalını bağla. Workers adı `keelful-ortak-deniz`. Build komutu boş, deploy komutu `npx wrangler deploy`. `wrangler.toml` HTML’yi ve tek SQLite Durable Object oda bağlantısını kurar. Dağıtım tamamlandığında gösterilen `workers.dev` adresini oyuncularla paylaş. Yapılandırmada anahtar veya gerçek kullanıcı verisi yok.

Sunucu kimlik belirtecini doğrular; hareketi ve sandık kazanımını sunucu sınırlar. Sandbox başlatma komutu internete açık bir yayın değildir.

## Gece Vardiyası
Tersane’de **Gece dene** ile herhangi bir gemiyi karanlıkta, kayıt tutmadan aç. Mürettebat 1 → 2 (kademe 10) → 4 (20) → 5 (50) → 8 (200). Yeni ayar profili müzik %75, efekt %55; mevcut tercihler korunur.

Test kapıları: `npm test`, `node test/http.test.mjs`, `node test/crew.test.cjs`.
