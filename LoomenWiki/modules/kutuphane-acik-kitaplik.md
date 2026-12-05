---
module: kutuphane-acik-kitaplik
repos: [Loomen]
status: aktif
last_updated: 2026-12-05
related_docs:
  - modules/kutuphane.md
  - modules/kutuphane-epub.md
  - modules/mimari.md
  - scripts/open-library/README.md
---

# Loomen — Kütüphane: Açık Kitaplık (LOM-103)

Telifi serbest ya da açık lisanslı kitapları Loomen'in içinden bulmak, indirmek ve mevcut okuyucuda
okumak. Kütüphane ekranında "Rafım / Keşfet" sekmeleri; Keşfet yalnız **masaüstü uygulamasında** ve
Açık Kitaplık açıkken görünür (mobil sonraki kart). İnen kitap sıradan bir raf kitabıdır: çizim, not,
kalınan yer [kutuphane](kutuphane.md)'deki gibi çalışır, internet gerekmez.

## Durum (2026-12-05)
- **Adres boş.** Açık bölümün adresi henüz belli değil; Rust'taki `ADRESLER` sabiti boş listedir.
  Bu hâlde komutlar ağa çıkmaz, Keşfet "henüz ayarlanmadı" der. Testler yalnız örnek dosyalarla ve
  yerel sahte sunucuyla koşar; asıl kitaplık adresine hiç bağlanılmadı.
- **Ülke onayı kurgusal.** Depodaki `regions.example.jsonl` ve `app-catalog.example.json` kurgusaldır;
  gerçek Türkiye onay listesi yok. Onay listesi olmadan uygulama listesi boş çıkar, Keşfet boş görünür.
- Kurulu sürümde canlı doğrulama (Buhârî aranır, Sahîh-i Buhârî iner, internet kapalıyken açılır, not
  kasada görünür) adres ve onay listesi gelince yapılacak.

## Bağlantı kuralı (yerel çalışma ilkesinin tek istisnası)
- Loomen kitaplık için **yalnız kullanıcı düğmeye basınca** internete çıkar: "Listeyi getir"/"Yenile",
  "İndir", toplu indirme onayındaki "İndirmeye başla", "Sürdür", "Yeniden dene".
- Keşfet açılınca yalnız `prepare` koşar: Rust'a adres listesi dolu mu diye sorulur (sabite bakar,
  ağsız) ve cihazdaki önbellek liste okunur. Liste kendiliğinden yenilenmez.
- **Kapatma:** Modüller › Kütüphane detayındaki "Açık Kitaplık" anahtarı (`openLibraryOn`,
  `loomen.settings`, varsayılan açık; bozuk değer açığa döner). Kapalıyken Keşfet sekmesi görünmez ve
  ağ kapısı (`net.ts`) hiçbir komutu çağırmaz (`OpenLibraryDisabledError`). Kapı her çağrıda
  `openLibraryAllowed()`'ı sorar: anahtar açık + Kütüphane modülü açık + Tauri + mobil değil. Anahtar
  indirme sürerken kapatılırsa kuyruk "durduruldu"ya geçer, süren indirme kesilir.
- **Webview dışarıya çıkmaz.** CSP dış adrese `fetch` izni vermez; liste ve kitap Rust komutlarıyla
  gelir. Keşfet'te uzak adresli resim yoktur (CSP `img-src https:` izin verse de): kapaklar üretilir.
  `tauri.conf.json` ve izin dosyalarına dokunulmadı.

## Uygulama listesi (sözleşme sürüm 1)
- Üreten araç `scripts/open-library/app-catalog.mjs` (çevrimdışı, yalnız Node yerleşikleri). Girdi:
  paket klasörü, alım kayıtları (lisans + kanıt), ülke onay dosyası, isteğe bağlı dönem dosyası.
  Komut, onay dosyası biçimi ve elle yükleme adımları: `scripts/open-library/README.md` "Uygulama listesi".
- Liste açık bölümün köküne `app/v1/catalog.<ülke>.json` olarak elle yüklenir; uygulama
  `app/v1/catalog.TR.json`'ı ister (Rust `KATALOG_YOLU`).
- Üst alanlar: `version` (1), `region`, `snapshot`, `sources`, `categories` (ağaç), `authors` (ad, diğer
  yazımlar, vefat yılı), `books`. Kitapta: `key` (`<kaynak>:<kimlik>`), `title`, `authorId`, `category`,
  `language`, `source`, `format` (`epub` | `pdf`), `license` (`id`, `name`, https `evidenceUrl`),
  `file` (açık bölüme göre göreli `path`, `size`, `sha256`), `cover` (SVG kapak girmez → `null`).
- Listede depo adı, anahtar, kapalı arşivin yolu ya da yazarı yoktur. Aynı girdi aynı baytı verir.
- **Şüpheci okuma** (`catalog.ts` `parseCatalog`, kuralları araçtaki `validateAppCatalog` ile birebir):
  JSON değil, alan eksik/fazla, sürüm bilinmiyor ya da ülke TR değilse liste **hiç** kullanılmaz (yarım
  liste izni belirsiz kitabı göstermeye kapı açardı). Testi aracın örnek çıktısını da okur; sözleşme iki
  tarafta aynı kalır.

## Ülke kuralı
- Paylaşım uygunluğu ülke başına ayrı tutulur. Onay dosyasında satır başına bir kitap + bir ülke
  (`decision: allow | deny`, onaylayanın adı zorunlu); "tümü" gibi toplu onay yazılamaz.
- Listeye yalnız açık listede olan, alım kaydında açık ve https kanıtlı, okuyucunun açtığı biçimde olan
  ve **tam o ülke için** `allow` satırı bulunan kitap girer. Türkiye onayı başka ülkeye, başka ülkenin
  onayı Türkiye'ye sayılmaz; onaysız ya da `deny` (izni belirsiz) kitap girmez.
- Liste ülkeye özeldir; uygulama ilk sürümde yalnız `region: "TR"` listesini kabul eder
  (`OPEN_LIBRARY_REGION`). Hangi kitabın paylaşılabileceğine araç değil onaylayan karar verir.

## İndirme motoru (Rust, `src-tauri/src/open_library.rs`)
- Yalnız masaüstü derlemesinde (`#[cfg(desktop)]`); komutlar lib.rs'te yalnız masaüstü listesinde:
  `open_library_configured`, `open_library_catalog`, `open_library_download`, `open_library_cancel`.
- **Adres:** yalnız `ADRESLER` sabitinden; ilki asıl, sonrakiler yedek. https zorunlu, kullanıcı adı/
  sorgu/çapa yok. http yalnız test derlemesinde `127.0.0.1` için (`#[cfg(test)]`).
- **Arayüzden gelen hiçbir şey adres ya da dosya adı olmaz.** İstek yalnız göreli yol, boyut, SHA-256
  ve biçim taşır. Yol parça parça denetlenir (boş parça, `.`, `..`, `\`, `%`, denetim karakteri yok;
  1024 karakter sınırı), adres parçalardan kodlanarak kurulur. Hedef ad SHA-256'nın ilk 16 hanesi +
  biçimdir: `<appData>/loomen#library/<id>.pdf|epub` (raf kimliği kuralıyla aynı).
- **Yarım dosya:** `<id>.<biçim>.part`. Boyut ve SHA-256 tutunca yerine taşınır; tutmazsa silinir.
  Durdurulan ya da kopan indirme sonraki çağrıda `Range` ile kaldığı yerden sürer; sunucu aralığı
  desteklemezse baştan iner, bozuk yarım dosya silinip aynı adresten bir kez baştan denenir.
- **Yedek adres:** bağlantı kurulamaz, HTTP hatası gelir ya da sunucu 30 sn tek bayt yollamazsa sıradaki
  adres denenir (yarım dosya oradan sürer). Liste için JSON olmayan yanıt (giriş sayfası gibi) da yedeğe
  geçirir. Sonuçta `mirror: true` döner. Dosya özetle doğrulandığı için hangi adresten geldiği fark etmez.
- **Sınırlar:** liste 32 MB, kitap 1 GB. Kitap zaten tam ve sağlamsa ağa çıkılmaz (`already`). Aynı kitap
  aynı anda iki kez inmez. İlerleme `open-library:progress` olayıyla 256 KB'de bir gelir.
- **Durdurma:** `open_library_cancel(requestId)` iptal bayrağını kaldırır (ai/llm.rs kalıbı); sonuç
  `cancelled: true`, yarım dosya korunur.

## Çekirdek (`src/core/openLibrary/`, saf)
- `types` sözleşme türleri; `catalog` şüpheci okuma + dizin; `search` ad/yazar araması, süzgeçler,
  sayfalama; `cover` üretilmiş kapak; `plan` toplu seçim; `queue` indirme kuyruğu; `book` indirme isteği,
  sonuç denetimi ve raf kaydı; `textSearch` indirilmiş kitap metninde arama; `net` Rust komutlarına tek kapı.
- **Arama:** ad ve yazar (diğer yazımları dahil). Katlama `foldSearch` üstüne: Türkçe katlama + aksan
  ("Buhârî" = "buhari"), çeviri yazı işaretleri (ʿ ʾ ') silinir; Arapçada hareke ve tatvil atılır,
  أ/إ/آ/ٱ → ا, ى → ي, ة → ه, Arapça rakamlar → 0-9.
- **Süzgeçler:** kategori (alt dallarıyla), dil, dönem, kaynak; her süzgecin sayısı gösterilir. Dönem
  yazarın vefat yılının miladi yüzyılıdır (870 → 9. yüzyıl); yılı bilinmeyen "Bilinmiyor"da, sonda.
  Sonuç 40'lık sayfalarla çizilir (binlerce kitap tek seferde çizilmez).
- **Metin içinde arama:** yalnız cihazdaki, Açık Kitaplık'tan inmiş EPUB'larda (ağ yok). Bölüm metni
  okuyucu çekirdeğiyle çıkarılır, aynı katlamayla aranır; alıntı asıl (harekeli) yazımla gösterilir.
  Keşfet'te "İndirilenlerin içinde" başlığı altında, yazmayı 400 ms bekleyerek. En az iki harf.
- **Üretilmiş kapak:** ad, yazar ve kategoriden SVG; renk kategoriden (yoksa kitap anahtarından) türer,
  aynı kitap hep aynı kapağı alır. Arapça başlık sağdan sola. Dış bağlantı/resim/betik yok, metin XML
  kaçışlı. Keşfet'te ve raftaki kapaksız Açık Kitaplık kitabında kullanılır.

## İndirme ve kuyruk
- **Tek kitap:** kitap sayfasında "İndir"; rafta varsa "Rafta aç". Not hemen oluşur.
- **Toplu:** yazarın bütün eserleri ya da kategorinin tamamı (alt kategoriler dahil); düğmeler kitap
  sayfasında ve Keşfet'te yazar/kategori süzgeci seçiliyken sonuçların üstünde.
  Onay penceresi başlamadan önce kitap sayısını ve toplam boyutu söyler; rafta zaten olanlar ayrıca
  sayılır ve inmez (özet/kimlik eşleşmesi). Onaydan sonra plan yeniden kurulur ki arada rafa giren kitap
  yeniden inmesin. Toplu indirmede not hemen yazılmaz; ilk çizimde ya da "Notu aç"ta oluşur (kasa nota
  boğulmasın).
- **Kuyruk** (`queue.ts`): kitap başına `pending → downloading → done | failed`; kuyruk
  `running | paused | done`. Aynı anda tek kitap iner. Durdurunca inen kitap "bekliyor"a döner, Rust
  yarım dosyayı korur; inmiş kitaplar yeniden inmez. "Yeniden dene" başarısızları sıraya alır,
  "Vazgeç" kuyruğu siler.
- Kuyruk cihaz ayarına yazılır (`localStorage` `loomen.openLibrary.queue`, kasaya yazılmaz). Uygulama
  yeniden açılınca açık işi olan kuyruk **hep "durduruldu"** okunur; indirme yalnız "Sürdür" ile sürer.
- Önbellek liste: `<appData>/loomen#library/open-library/catalog.TR.json`. Yeni liste getirilemezse
  önbellekteki gösterilmeye devam eder.
- İndirme şeridi: süren kitabın adı, kitap ve bayt ilerlemesi; Durdur / Sürdür / Yeniden dene / Vazgeç.

## Rafa alma ve kayıt
- Rafa yalnız denetimden geçen dosya girer: Rust boyutu ve SHA-256'yı doğrular; `book.ts`
  `checkDownload` ayrıca kimlik (özetin ilk 16 hanesi), boyut ve dosya adının okuyucunun aradığı adla
  aynı olduğuna bakar. Tutmazsa `DownloadRejectedError`, kitap rafa eklenmez.
- `libraryAddDownloaded` (useAppStore): dosya uygulama klasöründe yoksa eklemez; aynı kimlikli kitap
  ikinci kez eklenmez; bozuk kaydın üstüne yazmaz. Mevcut `bookCommit` + `syncBookNote` yolunu kullanır.
- **Kayıtta kaynak alanı** (`Book.origin`, `BookOrigin`): `kind: "open-library"`, katalog anahtarı,
  kaynak kimliği ve adı, lisans (kimlik, ad, https kanıt adresi), isteğe bağlı çekim, kategori, dil.
  Alan yoksa dosyaya yazılmaz; eski kayıt aynı metni üretir, dosya sürümü v:1 kalır. Alan var ama
  bozuksa kayıt bozuk sayılır ve üstüne yazılmaz (kaynak/lisans sessizce silinmesin). Eski bir Loomen
  sürümü kaydı yeniden yazarsa alan düşer.
- Raf kartında ⋯ › "Kitap bilgisi": kaynak, lisans ve kanıt bağlantısı kayıttan okunur, çevrimdışı çalışır.

## Arapça okuma
- EPUB yön kararı `epub.ts` `isRtlEpub`'a taşındı (davranış aynı): spine `page-progression-direction`
  belirleyicidir; yazılmamışsa dil kodu (ar, he, fa, ur, yi, ps, ckb) sağdan sola sayılır. `EpubView`
  bunu kullanır.
- `arabic-reader.test.mjs`: hazırlık aracının ürettiği Arapça EPUB okuyucu çekirdeğinden geçer; dil `ar`,
  yön sağdan sola, bölüm metni harekeleriyle birebir, Arapça paragrafta çizim yeri gidiş-dönüş tutarlı.

## Kod ve testler
- Çekirdek `src/core/openLibrary/`; kayıt `src/store/openLibraryStore.ts` (liste, arama/süzgeç, kuyruk);
  useAppStore'da yalnız `openLibraryOn`, `setOpenLibraryOn`, `libraryAddDownloaded`. Ekranlar
  `src/screens/Library/Discover/` (`DiscoverTab`, `DiscoverBookPage`, `DownloadPlanDialog`,
  `DownloadStrip`, `GeneratedCover`, `BookInfoDialog`, `OriginFields`, `labels`). Çeviriler tr/en/ar.
- Testler: `openLibraryCatalogTest`, `openLibrarySearchTest`, `openLibraryCoverTest`,
  `openLibraryQueueTest`, `openLibraryBookTest`, `openLibraryTextSearchTest`, `openLibraryUiTest`
  (kaynak metni denetimi: ayar kapalıyken çağrı yok, Rust komutlarını yalnız `net.ts` çağırır, Keşfet
  açılışında istek yok, uzak resim yok, üç dilde anahtarlar eşit) — `src/core/__test__/`;
  `scripts/open-library/app-catalog.test.mjs`, `arabic-reader.test.mjs`; Rust
  `cargo test --manifest-path src-tauri/Cargo.toml open_library` (ağsız, yerel sahte sunucu).

## Kapsam dışı / bilinen sınırlar
- Mobilde Keşfet ve indirme; Google Drive yedeği; kitapların depoya yüklenmesi (elle); depo anahtarı ve
  kapalı arşiv; Türkiye dışı ülkeler; indirilmemiş kitapların metninde arama (ayrı dizin gerekir);
  uzak kapak resmi; hukuki uygunluk kararı.
- Sürdürme sunucunun `Range` desteğine bağlı; yoksa indirme baştan alınır. Asıl depoda denenmedi.
- Metin içinde arama PDF'lerde çalışmaz (yalnız EPUB).
- Kitap listesi elle güncellenir; uygulama yeni listeyi ancak "Yenile" ile alır.
