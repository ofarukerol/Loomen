---
name: LOM-103 — Açık Kitaplık: Loomen'de Keşfet ekranı, toplu indirme ve Arapça okuma
description: Testler kaldı: Kütüphane'ye açık kitaplık için Keşfet sekmesi, tek ve toplu indirme, kaynak/lisans gösterimi ve Arapça okuma eklenir; iş büyük olduğu için dört alt karta bölünmesi önerilir.
type: project
proje: loomen
kaynak: kart LOM-103 · dal fix/LOM-103 · commit yok · test koşusu 721e1688-6070-4e13-b65d-cf5f07d65c0b (iMac)
guven: iddia
durum: gelistirildi
---

# LOM-103 — Açık Kitaplık: Loomen'de Keşfet ekranı, toplu indirme ve Arapça okuma

## Ne yapıldı

Kütüphane'ye açık kitaplık için Keşfet sekmesi, tek ve toplu indirme, kaynak/lisans gösterimi ve Arapça okuma eklenir; iş büyük olduğu için dört alt karta bölünmesi önerilir.

## Adımlar

- Önce durumu gör: dalın fix/LOM-103 olduğunu doğrula ve `git diff --name-only refs/kokpit/temel HEAD` ile dalda önceden yapılmış iş var mı bak. Varsa dosyaları oku, bu planla karşılaştır ve aynı işi yeniden yazma; analiz adımı dalı okuyamadı.
- Değiştirmeden oku: Loomen/AGENTS.md, LoomenWiki/modules/kutuphane.md ve kutuphane-epub.md, scripts/open-library/README.md ve package.mjs, src/core/library altında types.ts, codec.ts, model.ts, store.ts, epub.ts, src/screens/Library/LibraryScreen.tsx ve BookCard.tsx, src-tauri/src/surum.rs ve ai/llm.rs (akış, iptal ve olay kalıbı), src-tauri/tauri.conf.json (güvenlik kuralı).
- Uygulamanın okuyacağı kitap listesi sözleşmesini tanımla (sürüm 1): çekim adı, kategori ağacı, yalnız listedeki kitapların yazarları ve kitaplar. Her kitapta anahtar, ad, yazar kimliği, kategori, dil, kaynak, lisans, kanıt adresi, onaylı ülkeler, isteğe bağlı vefat yılı, dosya (göreli yol, boyut, SHA-256, biçim) ve kapak bilgisi bulunur. Depo adı ve anahtar listede yer almaz.
- scripts/open-library/app-catalog.mjs yaz (yalnız Node yerleşikleri, ağ yok): paket klasöründeki açık kitap listesi, yazarlar ve kategori ağacı ile alım kayıtlarındaki lisans ve kanıtı birleştirir. Ülke onay dosyasında TR onayı olmayan kitabı listeye almaz, kapalı listeyi hiç okumaz, okuyucunun açmadığı biçimleri (epub ve pdf dışı) dışarıda bırakıp sayar, yazarları listedeki kitaplara göre süzer, aynı girdiyle aynı baytı üretir, girdiye yazmaz.
- scripts/open-library altına kurgusal örnek dosyaları (ülke onayı örneği, örnek liste) ve app-catalog.test.mjs ekle: onaysız kitap listede yok, kapalı kitap listede yok, lisans ve kaynak dolu, yazar süzme, biçim eleme, ikinci çalıştırma aynı. README'ye 'Uygulama listesi' bölümü ve Ömer'in yapacağı elle yükleme adımını yaz.
- src/core/openLibrary klasörünü kur (saf, React ve Tauri yok): types.ts; catalog.ts (şüpheci okuma: bilinmeyen sürüm ve eksik alan hata verir, bölge süzgeci yalnız TR onaylı kitabı döndürür); search.ts (ad ve yazarda arama: mevcut foldSearch üstüne Arapça hareke, elif ve tatvil sadeleştirmesi; kategori alt dallarıyla, dil, dönem yüzyılı ve kaynak süzgeçleri; süzgeç sayıları; sayfalama).
- src/core/openLibrary/cover.ts yaz: ad, yazar ve kategoriden kararlı (aynı kitap aynı kapak) SVG kapak üretir; Arapça başlıkta sağdan sola yazar; metni kaçışlar. scripts/open-library/cover.mjs'teki satır bölme mantığını örnek al, dosyayı değiştirme.
- src/core/library/types.ts ve codec.ts: kitap kaydına isteğe bağlı kaynak bilgisi alanı ekle (açık kitaplık anahtarı, kaynak, lisans, kanıt adresi). Alan yoksa dosyaya yazılmaz, dosya sürümü 1 kalır, bozuk alan kaydı bozuk saymaz yalnız düşer. Eski kayıtların aynı metni ürettiğini testle göster.
- src-tauri/src/open_library.rs yaz (yalnız masaüstü derlemesi, yeni bağımlılık yok): adres listesi sabittir ve yalnız https kabul eder. Liste getirme komutu adresleri sırayla dener ve boyut sınırı uygular. İndirme komutu göreli yolu ve hedef adı sıkı kalıptan geçirir, uygulama klasöründeki kitap klasörüne yarım dosya olarak akışla yazar, kaldığı yerden sürdürmeyi dener, ilerleme olayı yollar, boyut ve SHA-256 tutarsa yerine taşır, tutmazsa reddeder. Durdurma komutu yarım dosyayı korur.
- open_library.rs testleri (ağsız, yerel sahte sunucu): yol kaçırma reddi, http reddi, özet tutmayan dosyanın reddi, yarım dosyadan sürdürme, asıl adres hata verince yedeğe geçiş, durdurunca yarım dosyanın kalması. Komutları lib.rs'te yalnız masaüstü listesine ekle; tauri.conf.json ve izin dosyalarına dokunma.
- src/core/openLibrary/net.ts yaz: Rust komutlarını çağıran tek kapı. Açık Kitaplık ayarı kapalıysa hiçbir komut çağrılmaz. Liste, uygulama klasöründe önbelleğe yazılır (geçici dosya + yeniden adlandırma); sonraki açılışlarda önbellekten okunur, kendiliğinden yenilenmez.
- src/core/openLibrary/plan.ts ve queue.ts yaz (saf): yazarın bütün eserleri ya da kategori alt dalı için kitap listesi, toplam boyut ve rafta zaten olanların ayıklanması; indirme kuyruğu durum makinesi (sırada, iniyor, durduruldu, bitti, hata), durdur/sürdür, dosyaya yazılıp okunabilen durum, uygulama yeniden açılınca kaldığı yerden devam.
- src/store/openLibraryStore.ts (ayrı küçük store) kur: liste, arama ve süzgeç durumu, kuyruk ve ilerleme. useAppStore.ts'e yalnız iki ek yap: kalıcı Açık Kitaplık anahtarı (partialize ve merge'de) ve inen dosyayı rafa alan eylem (mevcut kayıt yazma ve not yolunu kullanır; tek indirmede not hemen, toplu indirmede ilk açılışta oluşur; aynı özetli kitap ikinci kez eklenmez). Testlerin aradığı mevcut satırları değiştirme.
- src/screens/Library/Discover klasörünü kur: Keşfet sekmesi (arama kutusu, kategori, dil, dönem, kaynak süzgeçleri, sayfalı sonuç ızgarası, 'Listeyi getir' düğmesi), kitap sayfası (ad, yazar, kategori, dil, kaynak, lisans, boyut, İndir ya da Rafta aç, yazarın bütün eserleri), toplu indirme onay penceresi (kitap sayısı ve toplam boyut), indirme şeridi (ilerleme, durdur, sürdür, vazgeç), üretilmiş kapak bileşeni, raftaki kitap için bilgi penceresi.
- LibraryScreen.tsx'e 'Rafım / Keşfet' sekmelerini ekle: Keşfet yalnız masaüstünde ve ayar açıkken görünür; sekme açılınca kendiliğinden ağ isteği yapılmaz. BookCard.tsx: kapağı olmayan açık kitaplık kitabında üretilmiş kapak ve ⋯ menüsünde 'Kitap bilgisi' (kaynak ve lisans, çevrimdışı çalışır). ModuleDetail.tsx: Kütüphane detayına Açık Kitaplık anahtarı ve kısa açıklama.
- Arapça okuma: EpubView.tsx'teki yön kararını epub.ts içinde saf bir yardımcıya taşı ve görüntüleyicide onu kullan; davranış değişmesin. Hazırlık aracının ürettiği Arapça e-kitabı okuyucu çekirdeğinden geçiren test yaz: dil ar, yön sağdan sola, bölüm metni harekeleriyle birebir, Arapça paragrafta çizim yeri hesabı gidiş-dönüş tutarlı.
- src/core/openLibrary/textSearch.ts yaz: indirilmiş e-kitapların bölüm metnini okuyucu çekirdeğiyle çıkarır, Arapça ve Türkçe sadeleştirmeyle arar, kitap ve bölüm bilgisiyle sonuç döner; sonuçlar Keşfet aramasında 'İndirilenlerin içinde' başlığıyla gösterilir.
- Çevirileri üç dilde (tr, en, ar) aynı anahtarlarla ekle; Arapça metin Arapça harfle. Stilleri app.css sonuna yeni bloklarla ekle: yalnız tema değişkenleri ve mantıksal kenar özellikleri, koyu tema ve sağdan sola düzen bozulmasın.
- Testleri ekle ve scripts/run-tests.mjs listesine yaz: liste okuma ve bölge süzgeci, arama ve süzgeçler, kapak üretimi, toplu plan ve kuyruk, kitap kaydında kaynak alanı, Arapça okuma, metin içi arama, arayüz denetimi (ayar kapalıyken çağrı yok, Rust komutlarını yalnız net.ts çağırıyor, Keşfet açılışında kendiliğinden istek yok, üç dilde anahtarlar eşit).
- Belgeleri güncelle: LoomenWiki/modules/kutuphane-acik-kitaplik.md (yeni: sözleşme, bağlantı kuralı, bölge kuralı, indirme ve kuyruk, sınırlar), kutuphane.md ve mimari.md'ye kısa bölüm. Yerel çalışma ilkesinin tek istisnasının kullanıcının başlattığı indirme olduğunu yaz.
- Hepsini koş ve çıktıyı kanıt olarak ver: `npm run typecheck`, `npm test`, `node --test scripts/open-library/app-catalog.test.mjs`, `cargo test --manifest-path src-tauri/Cargo.toml open_library`. Kırmızı varsa düzeltip yeniden koş. fix/LOM-103 dalına AI imzasız commit et, push etme. Sonuçta gerçek depoya bağlanılmadığını ve adresin henüz yer tutucu olduğunu açıkça yaz.

## Dokunulan dosyalar

- `Loomen/scripts/open-library/app-catalog.mjs`
- `Loomen/scripts/open-library/app-catalog.test.mjs`
- `Loomen/scripts/open-library/app-catalog.example.json`
- `Loomen/scripts/open-library/regions.example.jsonl`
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
- `Loomen/src/core/__test__/openLibraryArabicTest.ts`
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

> İş yarıda durduruldu; testler koşmadı.

## Kanıt

- Dal: `fix/LOM-103`
- Test koşusu: `721e1688-6070-4e13-b65d-cf5f07d65c0b` (iMac)

## Durum

Dalda geliştirildi; testten GEÇMEDİ. Bitmiş iş gibi kullanma.
