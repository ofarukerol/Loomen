---
name: LOM-116 — Google Takvim'de ayın 26'sında olan etkinlik Loomen'de görünmüyor
description: Testler kaldı: Google Takvim etkinlikleri Loomen'e eksik geliyor: etkinlikler yalnız otomatik senkron açıkken ve notlar yüklendikten sonra, yalnız bugünden sonraki 30 gün için ve tek sayfa olarak alınıyor, listede de ilk 20'si gösteriliyor. Etkinlik alma bu şartlardan ayrılacak, tarih aralığı genişletilecek, bütün sayfalar okunacak ve takvimdeki gösterim tamamlanacak.
type: project
proje: loomen
kaynak: kart LOM-116 · dal fix/LOM-116 · commit yok · test koşusu 033d0ce0-fa76-458a-96e0-04553e38a733 (Excalibur)
guven: iddia
durum: gelistirildi
---

# LOM-116 — Google Takvim'de ayın 26'sında olan etkinlik Loomen'de görünmüyor

## Ne yapıldı

Google Takvim etkinlikleri Loomen'e eksik geliyor: etkinlikler yalnız otomatik senkron açıkken ve notlar yüklendikten sonra, yalnız bugünden sonraki 30 gün için ve tek sayfa olarak alınıyor, listede de ilk 20'si gösteriliyor. Etkinlik alma bu şartlardan ayrılacak, tarih aralığı genişletilecek, bütün sayfalar okunacak ve takvimdeki gösterim tamamlanacak.

## Adımlar

- src-tauri/src/google.rs: google_list_events tek sayfa yerine Google'ın verdiği sonraki sayfa bilgisini izleyerek bütün sayfaları okusun (en çok 10 sayfa). Bir sayfanın çözülmesini (iptal edilenleri atma, sonraki sayfa bilgisini alma) ayrı saf bir fonksiyona çıkar ve dosyadaki test bölümüne testlerini ekle: iptal edilen atlanır, sonraki sayfa bilgisi okunur, boş sayfa boş liste verir.
- Yeni saf modül src/core/gcalWindow.ts: (a) etkinlik alma aralığı: geçen ayın ilk günü ile bugünden 90 gün sonrası, verilen ek aylar (takvimde açık ay, düzenlenen maddenin ayı) aralığa tam ay olarak eklenir; (b) bir ayın aralık içinde olup olmadığı; (c) bir etkinliğin kapsadığı yerel günler (tüm gün etkinlikte bitiş günü hariç, saatli etkinlikte gece yarısında biten gün sayılmaz, en çok 366 gün); (d) verilen ayda gün gün etkinlik adları; (e) yaklaşan etkinlikler: henüz bitmemiş ve bugünden sonraki 30 gün içinde başlayanlar, başlangıca göre sıralı; (f) bugünden önce bitmemiş etkinlikler süzgeci; (g) öne gelince yeniden alma kararı (son denemeden en az 60 saniye geçmişse).
- Yeni test src/core/__test__/gcalWindowTest.ts ve scripts/run-tests.mjs listesine kaydı: yukarıdaki her kural için kontroller (ay ve yıl sınırı, ek ay, çok günlü etkinlik, 20'den fazla etkinlik, geçmiş etkinlik, 60 saniye kuralı). Beklenen değerleri yerel tarih kurarak yaz; sabit UTC metni kullanma.
- src/store/useAppStore.ts: dosyadaki gcalPullWindow yerine yeni modüldeki aralık hesabını kullan; takvimde açık ayı tutan bir değişken ekle. Eşitleme, yeni etkinlik alma ve madde yazma aynı aralık hesabını kullansın; madde yazarken aralığa maddenin kendi ayı da eklensin ki etkinlik her zaman bulunsun.
- src/store/useAppStore.ts: yeni gcalPull eylemi ekle; yalnız okur. Giriş bilgisi yeterli, kasa ve notların yüklenmesi şartı yok; görev gönderme ve silme YAPMAZ. Aynı anda tek alma koşar; alma sürerken açık ay değiştiyse bitince yeni aralıkla bir kez daha alır. Alma başlamadan önceki sayaç (gcalEventsGen) ve seçili takvim değişmişse gelen liste uygulanmaz. Yetki bittiyse LOM-117'deki tek seferlik uyarı kuralı korunur; başka hatada eldeki etkinlikler kalır ve durum satırına 'yarım kaldı' metni yazılır, sonraki başarılı alma yalnız kendi yazdığı bu metni temizler.
- src/store/useAppStore.ts: applyGcalEvents takvim maddelerini yalnız bugünden önce bitmemiş etkinliklerden üretsin (Geciken sayacı değişmesin); gcalEvents bütün aralığı tutsun. gcalSetViewMonth eylemi ekle: açık ayı yazar, o ay son alınan aralığın dışındaysa gcalPull çağırır. gcalSelectCalendar takvim değişince gcalPull çağırsın; gcalDisconnect açık ay ve son aralık bilgisini sıfırlasın. gcalSync içindeki gönderme, silme ve notlar yüklenmeden çalışmama koruması aynen kalır.
- src/App.tsx: mevcut otomatik senkron etkisine dokunma. Ayrı bir etki ekle: takvim modülü açık ve Google bağlıysa açılışta hemen gcalPull, sonra beş dakikada bir; pencere öne gelince ya da görünür olunca 60 saniye kuralıyla yeniden al. src/core/__test__/featuresTest.ts: 'takvim kapalıyken etkinlik alma yok' kaynak denetimini ekle.
- src/screens/Planner/CalendarCard.tsx: Google noktalarını yeni gün hesabıyla çiz (çok günlü etkinlik her gününde nokta alır), etkinlikli günün düğmesine etkinlik adlarını ipucu olarak yaz, gösterilen ay değişince gcalSetViewMonth çağır. src/screens/Planner/MiniAgenda.tsx: ilk 20 sınırını kaldır, listeyi yaklaşan etkinlikler kuralından al.
- src/i18n/locales/tr, en, ar translation.json: yalnız metin değeri değişir, anahtar eklenmez. gcal.autoSyncSub ve yardım bölümündeki otomatik senkron cümlesi yeni davranışı anlatsın (etkinlikler bağlıyken kendiliğinden gelir, düğme görevlerin gönderilmesini yönetir); gcal.calendarSub yalnız seçili takvimdeki etkinliklerin göründüğünü söylesin.
- LoomenWiki/modules/planlayici-takvim-pomodoro.md Takvim bölümünü güncelle: etkinlik alma zamanı ve aralığı, çok günlü etkinlik noktaları, yaklaşan liste kuralı, yalnız seçili takvimin okunduğu (LOM-116).
- Doğrulama: npm run typecheck, npm test ve cargo test --manifest-path src-tauri/Cargo.toml google koş; hepsi yeşil olmalı. Kanıt satırlarını sonuca yaz, gerçek Google hesabıyla denenmediğini açıkça belirt. fix/LOM-116 dalına AI imzasız commit at; push yok.

## Dokunulan dosyalar

- `Loomen/src-tauri/src/google.rs`
- `Loomen/src/core/gcalWindow.ts`
- `Loomen/src/core/__test__/gcalWindowTest.ts`
- `Loomen/scripts/run-tests.mjs`
- `Loomen/src/store/useAppStore.ts`
- `Loomen/src/App.tsx`
- `Loomen/src/core/__test__/featuresTest.ts`
- `Loomen/src/screens/Planner/CalendarCard.tsx`
- `Loomen/src/screens/Planner/MiniAgenda.tsx`
- `Loomen/src/i18n/locales/tr/translation.json`
- `Loomen/src/i18n/locales/en/translation.json`
- `Loomen/src/i18n/locales/ar/translation.json`
- `Loomen/LoomenWiki/modules/planlayici-takvim-pomodoro.md`

## Test

Testler KALDI; iş doğrulanmadı.

> 86 test dosyasının tamamı ve 5 Google Takvim Rust testi geçti. İki tip denetimi de geçti. `npx tsc --noEmit -p tsconfig.json` çıktı vermeden 0 koduyla tamamlandı. K4 açık kaldı. Google 11. sayfayı bildirirse Loomen etkinlik listesini alamıyor. Gerçek Google hesabıyla kontrol edilmedi. Canlı doğrulama insana kaldı. Kokpit: `gecti=true` ama özet bir kontrolün koşmadığını söylüyor: "Gerçek Google hes

## Kanıt

- Dal: `fix/LOM-116`
- Test koşusu: `033d0ce0-fa76-458a-96e0-04553e38a733` (Excalibur)

## Durum

Dalda geliştirildi; testten GEÇMEDİ. Bitmiş iş gibi kullanma.
