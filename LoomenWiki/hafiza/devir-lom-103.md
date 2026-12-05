---
name: LOM-103 — Açık Kitaplık: Loomen'de Keşfet ekranı, toplu indirme ve Arapça okuma
description: Testler kaldı: Kütüphane'ye açık kitaplık için Keşfet sekmesi, tek ve toplu indirme, kaynak/lisans gösterimi ve Arapça okuma eklenir; dalda kanıtlı bitmiş iş bulunamadığı için plan baştan geçerli, iş dört alt karta bölünmeli.
type: project
proje: loomen
kaynak: kart LOM-103 · dal fix/LOM-103 · commit yok · test koşusu 42839956-d665-4602-90c1-53f01f324def (iMac)
guven: iddia
durum: gelistirildi
---

# LOM-103 — Açık Kitaplık: Loomen'de Keşfet ekranı, toplu indirme ve Arapça okuma

## Ne yapıldı

Kütüphane'ye açık kitaplık için Keşfet sekmesi, tek ve toplu indirme, kaynak/lisans gösterimi ve Arapça okuma eklenir; dalda kanıtlı bitmiş iş bulunamadığı için plan baştan geçerli, iş dört alt karta bölünmeli.

## Adımlar

- Önce durumu gör: dalın fix/LOM-103 olduğunu doğrula; `git status --short` ve `git diff --name-only refs/kokpit/temel HEAD` ile önceki yarım kalan turdan dosya kalmış mı bak. Kalan dosya varsa oku, bu planla karşılaştır, sağlam olanı koru ve aynı işi yeniden yazma; analiz adımı dalda hiçbir iş bulamadı.
- Değiştirmeden oku: Loomen/AGENTS.md, LoomenWiki/modules/kutuphane.md ve kutuphane-epub.md, scripts/open-library/README.md, package.mjs, reader-check.mjs ve arabic-epub.mjs, src/core/library altında types.ts, codec.ts, model.ts, store.ts, epub.ts, src/screens/Library/LibraryScreen.tsx ve BookCard.tsx, src-tauri/src/surum.rs ve ai/llm.rs (akış, iptal kaydı ve olay kalıbı), src-tauri/tauri.conf.json (güvenlik kuralı).
- Uygulamanın okuyacağı kitap listesi sözleşmesini tanımla (sürüm 1): çekim adı, kategori ağacı, yalnız listedeki kitapların yazarları ve kitaplar. Her kitapta anahtar, ad, yazar kimliği, kategori, dil, kaynak, lisans, kanıt adresi, onaylı ülkeler, isteğe bağlı vefat yılı, dosya (göreli yol, boyut, SHA-256, biçim) bulunur. Depo adı, anahtar ve kapalı arşive ait hiçbir bilgi listede yer almaz.
- scripts/open-library/app-catalog.mjs yaz (yalnız Node yerleşikleri, ağ yok): paket klasöründeki açık kitap listesi, yazarlar ve kategori ağacı ile alım kayıtlarındaki lisans ve kanıtı birleştirir. Ülke onay dosyasında (satır başına kitap anahtarı, ülke, onaylayan) TR onayı olmayan kitabı listeye almaz; TR onayı başka ülkeye onay sayılmaz. Kapalı listeyi hiç okumaz, okuyucunun açmadığı biçimleri (epub ve pdf dışı) dışarıda bırakıp sayar, yazarları listedeki kitaplara göre süzer, aynı girdiyle aynı baytı üretir, girdiye yazmaz.
- scripts/open-library altına kurgusal örnek dosyaları (regions.example.jsonl, app-catalog.example.json) ve app-catalog.test.mjs ekle: onaysız kitap listede yok, yalnız başka ülke onayı olan kitap listede yok, kapalı kitap listede yok, lisans ve kaynak dolu, yazar süzme, biçim eleme, depo adı çıktıda geçmiyor, ikinci çalıştırma aynı bayt. README'ye 'Uygulama listesi' bölümünü ve Ömer'in elle yapacağı yükleme adımını yaz.
- src/core/openLibrary klasörünü kur (saf; React ve Tauri yok): types.ts; catalog.ts (şüpheci okuma: bilinmeyen sürüm ve eksik alan hata verir; bölge süzgeci yalnız TR onaylı kitabı döndürür); search.ts (ad ve yazarda arama: src/core/search/search.ts içindeki foldSearch üstüne Arapça hareke, elif ve tatvil sadeleştirmesi; kategori alt dallarıyla, dil, dönem yüzyılı ve kaynak süzgeçleri; süzgeç sayıları; sayfalama). catalog.ts testi scripts/open-library/app-catalog.example.json dosyasını da okuyup sözleşmenin iki tarafta aynı olduğunu göstersin.
- src/core/openLibrary/cover.ts yaz: ad, yazar ve kategoriden kararlı (aynı kitap aynı kapak) SVG kapak üretir; Arapça başlıkta sağdan sola yazar; metni kaçışlar. scripts/open-library/cover.mjs'teki satır bölme mantığını örnek al, o dosyayı değiştirme.
- src/core/library/types.ts ve codec.ts: kitap kaydına isteğe bağlı kaynak bilgisi alanı ekle (açık kitaplık anahtarı, kaynak, lisans, kanıt adresi). Alan yoksa dosyaya yazılmaz, dosya sürümü 1 kalır; bozuk alan kaydı bozuk saymaz, yalnız düşer. Eski kayıtların aynı metni ürettiğini testle göster.
- src-tauri/src/open_library.rs yaz (yalnız masaüstü derlemesi; yeni bağımlılık yok, reqwest akışı ve sha2 zaten var): adres listesi Rust sabitidir ve yalnız https içerir. Liste getirme komutu adresleri sırayla dener, boyut sınırı uygular. İndirme komutu yalnız göreli yol, beklenen boyut, SHA-256 ve biçim alır; göreli yolu parça parça denetler (.., boş parça, ters eğik çizgi, denetim karakteri yok) ve adresi kendisi kurar; hedef dosya adını arayüzden almaz, SHA-256'nın ilk 16 hanesi ile biçimden kendisi üretir. Uygulama klasöründeki loomen#library içine yarım dosya (.part) olarak akışla yazar, kaldığı yerden sürdürmeyi dener (sunucu desteklemezse baştan alır), ilerleme olayı yollar, boyut ve SHA-256 tutarsa yerine taşır, tutmazsa yarım dosyayı reddeder. Durdurma komutu ai/llm.rs'teki iptal kaydı kalıbını kullanır ve yarım dosyayı korur.
- open_library.rs testleri (ağsız; std::net ile yerel sahte sunucu, tauri::async_runtime::block_on): yol kaçırma reddi, sabit adreslerin hepsinin https olması, özet tutmayan dosyanın reddi, yarım dosyadan sürdürme, sürdürmeyi desteklemeyen sunucuda baştan indirme, ilk adres hata verince yedeğe geçiş, durdurunca yarım dosyanın kalması. İndirme çekirdeğini adres listesi ve ilerleme geri çağrısı parametreli iç işleve ayır; http yalnız test derlemesinde yerel adres için kabul edilsin. Komutları lib.rs'te yalnız masaüstü listesine ekle; tauri.conf.json ve izin dosyalarına dokunma.
- src/core/openLibrary/net.ts yaz: Rust komutlarını çağıran tek kapı. Açık Kitaplık ayarı kapalıysa hiçbir komut çağrılmaz (ayar dışarıdan verilir, çekirdek store'u içe almaz). Liste uygulama klasöründe önbelleğe yazılır (geçici dosya + yeniden adlandırma); sonraki açılışlarda önbellekten okunur, kendiliğinden yenilenmez.
- src/core/openLibrary/plan.ts ve queue.ts yaz (saf): yazarın bütün eserleri ya da kategori alt dalı için kitap listesi, toplam boyut ve rafta zaten olanların ayıklanması; indirme kuyruğu durum makinesi (sırada, iniyor, durduruldu, bitti, hata), durdur/sürdür, dosyaya yazılıp okunabilen durum, uygulama yeniden açılınca kaldığı yerden devam (kendiliğinden başlamaz, kullanıcı Sürdür'e basar).
- src/store/openLibraryStore.ts (ayrı küçük store) kur: liste, arama ve süzgeç durumu, kuyruk ve ilerleme. useAppStore.ts'e yalnız iki ek yap: kalıcı Açık Kitaplık anahtarı (merge ve partialize'da; varsayılan açık) ve inen dosyayı rafa alan eylem (mevcut bookCommit ve syncBookNote yolunu kullanır; tek indirmede not hemen, toplu indirmede ilk açılışta oluşur; aynı özetli kitap ikinci kez eklenmez; kayda kaynak bilgisi yazılır). featuresTest ve modulesTest'in aradığı mevcut satırları değiştirme.
- src/screens/Library/Discover klasörünü kur: Keşfet sekmesi (arama kutusu, kategori, dil, dönem, kaynak süzgeçleri, sayfalı sonuç ızgarası, 'Listeyi getir' düğmesi, adres ayarlı değilse 'henüz ayarlanmadı' bilgisi), kitap sayfası (ad, yazar, kategori, dil, kaynak, lisans, boyut, İndir ya da Rafta aç, yazarın bütün eserleri), toplu indirme onay penceresi (kitap sayısı ve toplam boyut), indirme şeridi (ilerleme, durdur, sürdür, vazgeç), üretilmiş kapak bileşeni, raftaki kitap için bilgi penceresi. Keşfet'te uzak adresten kapak resmi yüklenmez; yalnız üretilmiş kapak gösterilir (kullanıcı basmadan internete çıkmama kuralı).
- LibraryScreen.tsx'e 'Rafım / Keşfet' sekmelerini ekle: Keşfet yalnız masaüstünde ve ayar açıkken görünür; sekme açılınca kendiliğinden ağ isteği yapılmaz. BookCard.tsx: kapağı olmayan açık kitaplık kitabında üretilmiş kapak ve ⋯ menüsünde 'Kitap bilgisi' (kaynak ve lisans, çevrimdışı çalışır). ModuleDetail.tsx: Kütüphane detayına Açık Kitaplık anahtarı ve kısa açıklama.
- Arapça okuma: EpubView.tsx satır 879'daki yön kararını epub.ts içinde saf bir yardımcıya taşı ve görüntüleyicide onu kullan; davranış değişmesin. scripts/open-library/arabic-reader.test.mjs yaz (reader-check.mjs'teki esbuild derleme kalıbıyla; o dosyayı değiştirme): arabic-epub.mjs'in ürettiği Arapça e-kitap okuyucu çekirdeğinden geçer; dil ar, yön sağdan sola, bölüm metni harekeleriyle birebir, Arapça paragrafta çizim yeri hesabı gidiş-dönüş tutarlı.
- src/core/openLibrary/textSearch.ts yaz: indirilmiş e-kitapların bölüm metnini okuyucu çekirdeğiyle çıkarır, Arapça ve Türkçe sadeleştirmeyle arar, kitap ve bölüm bilgisiyle sonuç döner; sonuçlar Keşfet aramasında 'İndirilenlerin içinde' başlığıyla gösterilir.
- Çevirileri üç dilde (tr, en, ar) aynı anahtarlarla ekle; Arapça metin Arapça harfle. Stilleri app.css sonuna yeni bloklarla ekle: yalnız tema değişkenleri ve mantıksal kenar özellikleri; koyu tema ve sağdan sola düzen bozulmasın.
- Testleri ekle ve scripts/run-tests.mjs listesine yaz: liste okuma ve bölge süzgeci, arama ve süzgeçler, kapak üretimi, toplu plan ve kuyruk, kitap kaydında kaynak alanı, metin içi arama, Arapça okuma, app-catalog testi ve kaynak metni denetimi (ayar kapalıyken komut çağrısı yok, Rust komutlarını yalnız net.ts çağırıyor, Keşfet açılışında kendiliğinden istek yok, Discover klasöründe uzak adresli resim yok, üç dilde anahtarlar eşit).
- Belgeleri güncelle: LoomenWiki/modules/kutuphane-acik-kitaplik.md (yeni: sözleşme, bağlantı kuralı, bölge kuralı, indirme ve kuyruk, sınırlar), kutuphane.md ve mimari.md'ye kısa bölüm. Yerel çalışma ilkesinin tek istisnasının kullanıcının başlattığı liste getirme ve indirme olduğunu yaz.
- Hepsini koş ve çıktıyı kanıt olarak ver: `npm run typecheck`, `npm test`, `cargo test --manifest-path src-tauri/Cargo.toml open_library`. Kırmızı varsa düzeltip yeniden koş. fix/LOM-103 dalına AI imzasız commit et, push etme. Sonuçta asıl kitaplık adresine hiç bağlanılmadığını, adres sabitinin henüz boş olduğunu ve Türkiye onay listesinin kurgusal örnek olduğunu açıkça yaz.

## Dokunulan dosyalar

- `Loomen/scripts/open-library/app-catalog.mjs`
- `Loomen/scripts/open-library/app-catalog.test.mjs`
- `Loomen/scripts/open-library/app-catalog.example.json`
- `Loomen/scripts/open-library/regions.example.jsonl`
- `Loomen/scripts/open-library/arabic-reader.test.mjs`
- `Loomen/scripts/open-library/README.md`
- `Loomen/scripts/run-tests.mjs`
- `Loomen/src/core/openLibrary`
- `Loomen/src/core/library/types.ts`
- `Loomen/src/core/library/codec.ts`
- `Loomen/src/core/library/epub.ts`
- `Loomen/src/core/__test__/openLibraryCatalogTest.ts`
- `Loomen/src/core/__test__/openLibrarySearchTest.ts`
- `Loomen/src/core/__test__/openLibraryCoverTest.ts`
- `Loomen/src/core/__test__/openLibraryQueueTest.ts`
- `Loomen/src/core/__test__/openLibraryBookTest.ts`
- `Loomen/src/core/__test__/openLibraryTextSearchTest.ts`
- `Loomen/src/core/__test__/openLibraryUiTest.ts`
- `Loomen/src-tauri/src/open_library.rs`
- `Loomen/src-tauri/src/lib.rs`
- `Loomen/src/store/useAppStore.ts`
- `Loomen/src/store/openLibraryStore.ts`
- `Loomen/src/screens/Library/Discover`
- `Loomen/src/screens/Library/LibraryScreen.tsx`
- `Loomen/src/screens/Library/BookCard.tsx`
- `Loomen/src/screens/Library/views/EpubView.tsx`
- `Loomen/src/screens/Modules/ModuleDetail.tsx`
- `Loomen/src/i18n/locales/tr/translation.json`
- `Loomen/src/i18n/locales/en/translation.json`
- `Loomen/src/i18n/locales/ar/translation.json`
- `Loomen/src/styles/app.css`
- `Loomen/LoomenWiki/modules/kutuphane-acik-kitaplik.md`
- `Loomen/LoomenWiki/modules/kutuphane.md`
- `Loomen/LoomenWiki/modules/mimari.md`

## Test

Testler KALDI; iş doğrulanmadı.

> Tip denetimi hatasız geçti (npm run typecheck ve npx tsc --noEmit -p tsconfig.json). npm test ile 85 test dosyasının tümü geçti. Rust'ta open_library testlerinin 21'i de geçti. Değişen dosya listesi alındı (çıkış kodu 0). Canlı doğrulama insana kaldı.

## Kanıt

- Dal: `fix/LOM-103`
- Test koşusu: `42839956-d665-4602-90c1-53f01f324def` (iMac)

## Durum

Dalda geliştirildi; testten GEÇMEDİ. Bitmiş iş gibi kullanma.
