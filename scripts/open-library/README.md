# Açık kitaplık: iMac üzerinde çevrimdışı hazırlık

Bu araç yalnız yerel dosyalarla çalışır. Ağ bağlantısı, yükleme, uzak silme,
erişim izni değiştirme, sunucu oluşturma ve Drive bağlantısı içermez.
Mevcut depo adları devir kaydında bulunmadığı için örnek ayar yer tutucudur;
gerçek adların veya açık/kapalı erişimin doğrulandığı anlamına gelmez.

## Kullanım

iMac'te Node.js 20 veya üzeri yeterlidir; ek paket kurulmaz (yalnız yirmi kitap kontrolündeki PDF denemesi depoda `npm install` ile gelen pdfjs-dist ve onun istediği Node 22.13+ ister). Repo kökünden:

```sh
node --test scripts/open-library/prepare.test.mjs
node scripts/open-library/prepare.mjs prepare scripts/open-library/layout.example.json /yerel/kitap-girdisi /yerel/kitap-ciktisi 2026-11-12-01
node scripts/open-library/prepare.mjs verify /yerel/kitap-ciktisi/2026-11-12-01
```

Deneme çalışması da aynı komuttur: her çalışma çevrimdışıdır. Örnek ayarı
ayrı bir yerel dosyaya kopyalayıp mevcut iki depo adını yazabilirsin; anahtar,
parola veya bağlantı bilgisi gerekmez. Açık ve kapalı hedef aynı depo olamaz.
Bu ayrım bir erişim izni kontrolü değildir; gerçek erişim sonraki işte doğrulanır.

Girdi düzeni `kaynak/public/dosya` veya `kaynak/private/dosya` biçimindedir:

```text
kitap-girdisi/
  openiti/private/original.txt
  gutenberg/public/book.epub
  standard-ebooks/public/book.epub
  wikisource/public/book.txt
```

Kaynaklar ayardaki sırayla, dosyalar tek tek işlenir. Olmayan kaynak klasörleri
atlanır; bilinmeyen kaynak, yanlış erişim bölümü, boş girdi ve sembolik bağlantı
reddedilir. Dosya ve klasör adlarında Türkçe/Arapça dahil Unicode harfler,
rakamlar, birleştirme işaretleri, boşluk, nokta, alt çizgi ve tire kabul edilir;
ilk karakter harf veya rakamdır. Adlar değiştirilmeden korunur. Geçersiz yol
hatasında ilgili yol gösterilir. Normal `.DS_Store` ve `._` ile başlayan Mac
yardımcı dosyaları atlanır ve sayıları bildirilir; diğer gizli dosyalar veya
bağlantılar sessizce atlanmaz. Kaynak, depo ve çekim adları yine ASCII kullanır. Girdi ile çıktı ayrı, iç içe olmayan klasörlerdir.

## Çıktı ve devam

Her çekim ayrı klasördür. `manifest.json` kaynağı, erişim bölümünü, dosya yolunu,
bayt boyutunu ve SHA-256 değerini saklar. `files/` altında doğrulanmış kopyalar,
`uploads.json` içinde her kopyanın yerel yolu, hedef depo adı ve nesne yolu bulunur.
Nesne yolu `<önek>/snapshots/<çekim>/<kaynak>/<public|private>/<dosya>` biçimindedir.
Yeni çekimde yeni ad kullanılır; eski çekimle aynı ad verilirse işlem durur.
Kayıtlar ve tamamlanan kopyalar yeniden yazılmaz. Büyük dosyaların özeti akışla
hesaplanır; tüm kitap belleğe alınmaz. Çıktı için kitapların toplam boyutu kadar
ve en büyük dosya için geçici boş alan gerekir. Çıktı diski sabit bağlantı
(hard link) desteklemelidir; macOS'un APFS diski uygundur. exFAT/FAT gibi bunu
desteklemeyen disklerde hazırlık çalışmaz; çıktıyı destekleyen yerel diske al.
Girdi diski için bu şart yoktur. Hazırlık testleri `npm test` içinde de çalışır.

Kesinti sonrası aynı girdiyi ve ayarı kullan:

```sh
node scripts/open-library/prepare.mjs prepare scripts/open-library/layout.example.json /yerel/kitap-girdisi /yerel/kitap-ciktisi 2026-11-12-01 --resume
```

Devam, ilk kayıttaki dosyaları yeniden doğrular, sağlam kopyalara dokunmaz ve
eksikleri tamamlar. Sonradan eklenen girdiler o çekime girmez; yeni çekim gerekir.
Değişen veya eksik kaynak, bozulmuş çıktı ve farklı ayar işlemi durdurur.
`uploads.json` yalnız tüm kopyalar tamamlanınca yayımlanır; tüketici her zaman önce
`verify` çalıştırmalıdır. Liste dosyasının varlığı tek başına başarı kanıtı değildir.
Kayıt yazılmadan kesilmiş boş çekim klasörü devam ettirilemez; yeni çekim adı seçilir.
Kesintiden kalan rastgele adlı `.partial` dosyaları yükleme listesine girmez ve
otomatik silinmez. Güvenilir, yalnız bu iş için ayrılmış yerel klasörler kullan;
çalışma sırasında dosya ve klasörleri başka bir işlemle değiştirme.

## Kaynak alma

`intake.mjs` kitapları açık kaynaklardan alır ve lisansa göre üç bölüme ayırır.
Bu araç yayımlamaz ve hiçbir yere yüklemez. `sources.example.json` içindeki lisans
tablosu yalnız aday ayırır; **yayın kararı değildir**, hangi lisansın yayımlanacağına
Ömer karar verir.

Kaynak sırası sabittir ve kurallardan gelir: OpenITI, Standard Ebooks, Gutenberg,
Vikikaynak, Hindawi, Şamile. Her kaynak için liste klasöründe bir `<kaynak>.jsonl`
dosyası olur; listesi olmayan kaynak atlanır, sırada olmayan kaynak adı işlemi
durdurur. Her satır bir kitaptır:

```json
{"id":"kitap-1","title":"Örnek","url":"https://…","ext":"epub","license":"Public Domain","evidenceUrl":"https://…","verified":false}
```

`url` yerine `localPath` (yerel dosya) verilebilir. Kimlik ASCII harf, rakam,
nokta, alt çizgi ve tire içerir; aynı kimlik iki kez geçerse liste reddedilir.
Bütün listeler indirmeden önce denetlenir.

```sh
node scripts/open-library/intake.mjs run scripts/open-library/sources.example.json /yerel/listeler /yerel/alim
node scripts/open-library/intake.mjs status /yerel/alim
```

Üç bölüm:

- **Açık aday** `input/<kaynak>/public/`: lisans açık listede ve kanıt adresi var.
- **Kapalı arşiv** `input/<kaynak>/private/`: lisans kısıtlı listede ya da kaynak her zaman kapalı.
- **Bekleyen** `held/<kaynak>/`: lisans yazılmamış, tabloda yok ya da kanıtı eksik.
  Bekleyenler hazırlık girdisinin dışındadır; hiçbir çekime girmez.

Şamile kitapları üzerinde açık lisans yazsa bile kapalı arşive gider ve yalnız
yerel dosyadan alınır; adresli Şamile maddesi reddedilir. Hindawi kitabı lisans adı,
kanıt adresi ve elle verilmiş `"verified": true` olmadan bekler.

Ağ yalnız https'tir (yönlendirme sonrası da); kaynak başına istekler arası bekleme,
üç deneme ve zaman aşımı vardır. Her kitap için `records/` altında lisans, kanıt,
karar, gerekçe, boyut ve SHA-256 kaydı, `ledger.jsonl` defterinde bir satır tutulur.

Kesintiden sonra aynı komut yeniden çalıştırılır: kaydı ve sağlam dosyası olan kitap
yeniden indirilmez. Kaydı olup dosyası eksik ya da bozuk kitapta, ya da kurallar
değişince bölümü değişecek kitapta işlem durur; dosyalar taşınmaz, üstüne yazılmaz.
Yarım indirmeler `partial/` klasöründe kalır, çıktıya girmez ve kendiliğinden silinmez.

Alımdan sonra `input` klasörü hazırlık aracına verilir:

```sh
node scripts/open-library/prepare.mjs prepare scripts/open-library/layout.example.json /yerel/alim/input /yerel/kitap-ciktisi 2026-11-12-01
```

## Ayıklama

`curate.mjs` alınan kitapları yükleme hazırlığından önce elden geçirir. Çevrimdışıdır;
ağ, yükleme ve silme yoktur. Bekleyen (held) kitaplara dokunmaz.

```sh
node scripts/open-library/curate.mjs run scripts/open-library/sources.example.json /yerel/alim /yerel/ayiklanmis
```

Çıktı klasörü alım klasörüyle iç içe olamaz. İçinde:

- `input/<kaynak>/<public|private>/` kitap dosyaları, kapaklar (`<id>.cover.<uzantı>`) ve
  hazırlık aracının girdisi. Dönüştürülen Arapça kitap `<id>.epub` olur.
- `books/<kaynak>/<id>.json` her kitabın kaydı: başlık, yazar, dil, bölüm, dosya, boyut,
  SHA-256, kaynak dosyanın özeti, dönüştürüldü mü, kapak dosyası ve türü (hazır / üretildi).
- `reports/broken.json` bozuk dosyalar ve gerekçeleri; `reports/duplicates.json` elenen
  tekrarlar ve kalan kopya; `reports/editions.json` aynı adlı ama içeriği farklı baskılar.

**Bozuk dosya:** kesik ya da açılmayan e-kitap, yanlış işaretli e-kitap, okuma sırasında eksik
dosyası olan e-kitap, şifreli (DRM) e-kitap, geçersiz UTF-8 metin, web hata sayfası, başlığı ya da
sonu olmayan PDF ve tanınmayan biçim. Bunlar çıktıya girmez, nedeniyle raporlanır.

**Tekrar kuralı:** yalnız dosyası birebir aynı (aynı SHA-256) olan kitaplardan biri kalır;
metin benzerliği ya da başlık eşleşmesi eleme sebebi değildir. Önce açık aday kapalıdan, sonra kaynak sırasında öndeki, sonra
küçük kimlik kalır. Aynı adlı ama içeriği farklı baskılar ve çeviriler elenmez, yalnız
`editions.json`'da gruplanır. Harekeli ve harekesiz metin farklı baskıdır.

**Arapça:** harflerinin çoğu Arapça olan `.txt` dosyası sağdan sola EPUB 3'e çevrilir (dil `ar`,
`page-progression-direction="rtl"`). OpenITI başlığı, sayfa ve kilometre taşı işaretleri atılır;
harekeler ve metnin kendisi değiştirilmez. Başlık sırası: alım kaydı, metindeki başlık, kimlik.
Özgün `.txt` alım klasöründe kalır; çıktıya yalnız e-kitap girer. Diğer metinler çevrilmez.

**Kapak:** e-kitabın içinde kapak varsa o, yanına ayrı dosya olarak konur (e-kitabın içine
dokunulmaz). Yoksa başlık ve yazarlı sade bir SVG şablon kapak üretilir; yazı tipi gömülmez.
Kapaklar `prepare.mjs` için sıradan dosyadır; kitap ile kapağı ayırmak için `books/` kaydı kullanılır.

**Kesintiden devam:** aynı komut yeniden çalıştırılır. Kaydı ve sağlam dosyası olan kitap atlanır,
dosyalara dokunulmaz. Çıktıda dosya eksik ya da bozuksa, ya da yayımlanmış bir kitap sonradan
tekrar çıkıyorsa (örneğin yeni alınan bir kitap onu geride bıraktıysa) işlem durur; hiçbir şey
taşınmaz ya da silinmez, yeni çıktı klasörü kullanılır. Raporlar her çalışmada baştan yazılır.

Sonra hazırlık aracına `çıktı/input` verilir:

```sh
node scripts/open-library/prepare.mjs prepare scripts/open-library/layout.example.json /yerel/ayiklanmis/input /yerel/kitap-ciktisi 2026-11-12-01
```

## Yazarlar ve kategoriler

`catalog.mjs` ayıklanmış kitapları yazarlara ve Türkçe kategorilere bağlar. Çevrimdışıdır;
ağ ve yükleme yoktur, girdi klasörlerine hiçbir şey yazılmaz ya da silinmez.

```sh
node scripts/open-library/catalog.mjs run scripts/open-library/catalog.example.json /yerel/ayiklanmis /yerel/katalog --hints /yerel/ipuclari --decisions /yerel/kararlar
```

**Girdi:** `ayıklanmış klasör` (yalnız `books/<kaynak>/<id>.json` okunur); isteğe bağlı
`--hints` klasöründe `<kaynak>.jsonl` (satır: `id`, `subjects`, `sourceCategory`); isteğe bağlı
`--decisions` klasöründe `suggestions.jsonl` ve `approvals.jsonl`. Ayar dosyası için
`catalog.example.json` örnektir. Çıktı klasörü girdilerle iç içe olamaz.

**Çıktı** (her çalışmada baştan, aynı girdi aynı baytı verir): `authors.json`, `catalog.json`,
`reports/author-review.json`, `reports/pending-suggestions.json`, `reports/uncategorized.json`,
`reports/summary.json` (kategori başına açık ve kapalı kitap sayısı ayrı). Kapalı arşiv kitabı `catalog.json` içinde `decision: "private"` ile işaretli kalır;
sayımda açık kitaplarla karışmaz.

**Yazarlar:** harf büyüklüğü, aksan, noktalama, "Soyad, Ad" sırası, Arapçada hareke ve elif
biçimi farkı tek yazar sayılır. Başka hiçbir benzerlik birleştirmez. **Emin olunmayan yazar
birleştirilmez, `author-review.json` gözden geçir listesine düşer:** bir iki harf farkı, baş harf
kısaltması, el-/al-/ibn/bin farkı, ى/ي ve ة/ه farkı, bir adın ötekinin içinde geçmesi, vefat
tarihi eki, birden çok yazarlı görünen ad. Yazarı boş kitap hiçbir yazara bağlanmaz.

**Eş ad tablosu:** iki yazımın aynı kişi olduğunu bildiğinde (örneğin Latin ve Arapça yazım)
ayar dosyasındaki `authorAliases` listesine `{ "id": "sabit-kimlik", "name": "Görünen ad",
"variants": ["Yazım 1", "Yazım 2"] }` satırı ekle. `id` bir kez yazılır ve değişmez. İki ayrı
kişi olduğunu biliyorsan çifti `separate` listesine yaz; listeye bir daha düşmez.

**Kategoriler:** ağaç `categories.tr.json` dosyasındadır; adlar koddan bağımsız değiştirilebilir
(`id` ASCII ve benzersiz kalır). İslami Eserler dalı Şamile'nin tasnifini rehber alır ve her
düğümde Arapça başlığı `shamela` alanında taşır; bu başlıklar elle yazılmıştır, Şamile'den
çekilmemiştir. Birden çok başlık `/` ile ayrılır. Gerçek toplu çalıştırmadan önce listeyi Şamile'nin güncel kategori listesiyle bir kez yan yana koy; eşleşmeyen başlıkla gelen kitap `uncategorized.json` listesine düşer. Kitap şu sırayla yerleşir: ayardaki elle atama (`overrides`), ipucundaki Şamile
başlığı, kaynak başına konu kuralı (`subjectRules`). Tahmin ya da başlıktan çıkarım yoktur;
eşleşmeyen kitap `uncategorized.json` listesinde kalır (yapay zekâya verilecek liste budur).

**Yapay zekâ önerisi:** araç yapay zekâyı çağırmaz; öneriyi `suggestions.jsonl` dosyasından
okur (`{ "key": "kaynak:id", "category": "kategori-id", "by": "kim", "note": "..." }`). **Onaysız
öneri yayına ve sayıma girmez;** kitabın kategorisi boş kalır, öneri `pending-suggestions.json`
listesinde bekler. Onay vermek için `approvals.jsonl` dosyasına satır eklenir:
`{ "key": "kaynak:id", "category": "kategori-id", "approvedBy": "ad" }`. Onay öneriden farklı
kategori gösteriyorsa onay geçerlidir. Bilinmeyen kitap, ağaçta olmayan kategori ve aynı kitaba
iki onay hata verir; kuralla zaten yerleşmiş kitaba gelen satır uyarıyla yok sayılır.

## Yükleme paketi ve rapor

`package.mjs` ayıklanmış kitapları ve kataloğu yüklemeye hazır pakete çevirir ve kaynak bazında
sonuç raporu yazar. Ağ, yükleme ve silme yoktur; girdi klasörlerine hiçbir şey yazılmaz.

```sh
node scripts/open-library/package.mjs run <düzen.json> <kurallar.json> <alım> <ayıklanmış> <katalog> <çıktı> <çekim> --mode sample|full [--seed <değer>] [--resume]
```

**Girdiler:** düzen (`layout.example.json`), kurallar (`sources.example.json`), `intake.mjs` çalışma
klasörü (alım), `curate.mjs` çıktısı (ayıklanmış), `catalog.mjs` çıktısı (katalog). `--mode` zorunludur,
varsayılanı yoktur. Çıktı klasörü girdilerle iç içe olamaz. Önce hiçbir şey yazmadan tutarlılık
denetimi yapılır: katalogdaki kitaplar ile kitap kayıtları birebir aynı mı, her kitabın açık/kapalı
kararı katalogda, kitap kaydında ve alım kaydında aynı mı, her kitap ve kapak dosyası kayıttaki boyut ve
SHA-256 ile uyuşuyor mu, ayıklanmış girdide kitaba ya da kapağa ait olmayan dosya var mı. Biri tutmazsa
araç durur ve hiçbir şey yazmaz (eski bir katalogla yeni ayıklamayı karıştırmak bu yüzden durur).
Sonra `prepare.mjs` ile çekim üretilir, doğrulanır ve yükleme listesi kitap kayıtlarıyla karşılaştırılır.

**Paket klasörü:** `<çıktı>/<çekim>/package/`
- `books.public.json`, `books.private.json`: kitap başına anahtar, başlık, yazar kimliği, kategori,
  dil, kitap dosyasının ve kapağın depo adı, nesne yolu, boyutu ve SHA-256'sı. Kapalı kitap açık
  listede ve açık depoda hiçbir durumda yer almaz (çapraz denetim bunu yazımdan önce doğrular).
- `authors.json` (katalogdan olduğu gibi kopya) ve `categories.tr.json` (kategori ağacı).
  Dikkat: `authors.json` kapalı arşivdeki kitapların yazarlarını da içerir; açık depoya olduğu gibi
  yüklenmemeli, yükleme işinde açık kitaplara göre süzülmeli.
- `report.<kip>.json` / `report.<kip>.md` ve `reader-check.<kip>.json`.

Var olan bir dosyanın üstüne sessizce yazılmaz: baytlar aynıysa geçilir, farklıysa durulur. Aynı
çekim adıyla yeniden çalıştırmak için `--resume` gerekir; sonuç aynı baytlardır.

**Rapor:** kaynak sırasıyla her kaynak için gelen kitap, açık / kapalı / bekleyen, bekleme
gerekçeleri, bozuk (gerekçesiyle), tekrar elenen ve pakete giren sayısı; toplamda açık ve kapalı
için ayrı yazarı belli ve kategorisi belli kitap oranı, onay bekleyen öneri ve kategorisiz kitap
sayısı. Sayım kitap kayıtlarından yapılır; kapak dosyaları kitap sayılmaz. Onaysız öneri sayıma girmez.

**Örnek / gerçek kip:** rapor iki sabit bölüm taşır, "Örnek deneme" ve "Gerçek toplu işlem".
`--mode sample` yalnız ilkini doldurur, başa "Bu bir örnek denemedir; tam koleksiyonun sonucu
değildir." uyarısı konur; öteki bölüm "henüz çalıştırılmadı" yazar. `--mode full` tersini yapar.
Dosya adı kipi taşır, bir kip öteki kipin raporunu değiştirmez. Örnek denemeyi ve gerçek işlemi
ayrı çekim adlarıyla çalıştır; küçük örneği tam koleksiyonun sonucu gibi sunma.

**Yirmi kitap kontrolü:** pakete giren kitaplardan tohumlu rastgele 20 tanesi seçilir (tohum
`--seed`, verilmezse çekim adı; raporda yazılır, aynı tohum aynı seçimi verir). EPUB'lar Loomen
okuyucusunun kendi kodundan geçirilir (`src/core/library/zip.ts` ve `epub.ts`: arşiv, kitap yapısı,
okuma sırasındaki ilk bölümün metni); PDF'ler pdf.js ile açılıp ilk sayfası alınır. Okuyucunun
açmadığı biçim (düz metin gibi) "açılmadı" sayılır ve nedeni yazılır; pakette bu biçimde kaç kitap
olduğu da raporda görünür. Pakette 20'den az kitap varsa hepsi denenir ve rapor bunun 20 kitap
kontrolü olmadığını açıkça yazar. Bu kontrol **uygulama ekranında elle açmanın yerini tutmaz**.
Okuyucu kodu TypeScript olduğundan esbuild ile derlenir; bu kontrol için depoda `npm install`
yapılmış olmalıdır (diğer araçlar paket istemez). PDF kontrolü ayrıca pdfjs-dist'i ve onun istediği Node 22.13+ (ya da 24+) sürümünü gerektirir; bunlar yoksa araç kitabı "açılmadı" diye suçlamaz, eksik ortamı söyleyen bir hatayla durur.

## Uygulama listesi

`app-catalog.mjs` Loomen'in Keşfet ekranında okuyacağı kitap listesini (sözleşme sürüm 1) üretir.
Çevrimdışıdır; ağ, yükleme ve silme yoktur, paket ve alım klasörlerine hiçbir şey yazılmaz.

```sh
node --test scripts/open-library/app-catalog.test.mjs
node scripts/open-library/app-catalog.mjs build /yerel/kitap-ciktisi/2026-11-12-01/package /yerel/alim /yerel/ulke-onaylari.jsonl /yerel/uygulama/catalog.TR.json [--region TR] [--periods /yerel/donemler.jsonl]
```

**Girdiler:** `package.mjs`'in `package/` klasörü, `intake.mjs` çalışma klasörü (alım; lisans ve kanıt
buradaki kayıtlardan okunur) ve ülke onay dosyası. Çıktı dosyası paket ya da alım klasörünün içinde olamaz.
`--region` verilmezse `TR` kullanılır.

**Ülke onay dosyası** (`regions.example.jsonl` kurgusal örnektir): satır başına bir kitap ve bir ülke.

```json
{"key":"gutenberg:kitap-1","region":"TR","decision":"allow","by":"Onaylayanın adı","at":"2026-11-20","note":"isteğe bağlı"}
```

`decision` `allow` ya da `deny` olur; `by` zorunludur, `at` (YYYY-AA-GG) ve `note` isteğe bağlıdır.
Ülke iki büyük harfli koddur; "tümü" gibi toplu onay yazılamaz. Aynı kitap-ülke çifti iki kez yazılırsa
araç durur. Onay dosyası araçta kural üretmez: hangi kitabın hangi ülkede paylaşılabileceğine onaylayan karar verir.

**Listeye ne girer:** yalnız açık listede olan, alım kaydında açık kararlı ve https kanıtlı, okuyucunun
açtığı biçimde (EPUB ya da PDF) olan ve onay dosyasında **tam o ülke için** `allow` satırı bulunan kitap.
Türkiye onayı başka ülkeye, başka ülkenin onayı Türkiye'ye sayılmaz. Onayı olmayan ya da `deny` yazılan
(izni belirsiz) kitap listeye girmez. Kapalı arşiv kitabına yazılmış onay kullanılmaz ve ekranda bildirilir.
Onay dosyası boşsa liste boş çıkar ve Keşfet boş görünür. Açık listedeki kitabın alım kaydı yoksa, kayıtta
kapalı/bekleyen görünüyorsa ya da kanıtı yoksa araç durur ve hiçbir şey yazmaz.

**Listenin içeriği:** `version`, `region`, `snapshot`; kitabı olan kaynaklar (`id`, görünen ad), kitabı olan
kategoriler (ağaç, Türkçe adlarla), listedeki kitapların yazarları (ad, diğer yazımlar, vefat yılı) ve kitaplar.
Her kitapta anahtar, başlık, yazar kimliği, kategori, dil (`tr`, `ar` gibi), kaynak, biçim, lisans (kimlik, görünen
ad, kanıt adresi), dosyanın açık bölümdeki yolu, boyutu ve SHA-256'sı ile kapak bulunur. SVG kapak listeye girmez
(`cover: null`); uygulama kapağı kendisi üretir. `app-catalog.example.json` kurgusal örnektir. **Depo adı
yazılmaz**: dosya yolu (`books/snapshots/<çekim>/<kaynak>/public/<dosya>`) açık bölümün kök adresine eklenir;
kapalı arşivin yolu ve yazarları listede hiç yer almaz. Zaman damgası yoktur; aynı girdi aynı baytı verir.

**Dönem (isteğe bağlı):** `--periods` dosyasında satır başına `{"authorId":"yazar-kimliği","deathYear":870}`
(miladi vefat yılı). Yılı yazılmamış yazarda `deathYear: null` olur; uygulama bunu "Bilinmiyor" diye gösterir.

### Elle yükleme

Araç yükleme yapmaz; yükleme açık bölümün sahibi tarafından elle yapılır:

1. Çekimi doğrula: `node scripts/open-library/prepare.mjs verify /yerel/kitap-ciktisi/<çekim>`.
2. `uploads.json` içindeki **yalnız açık** satırları (`visibility: "public"`) açık bölüme aynı nesne yoluyla yükle.
   Listedeki her kitabın dosyası açık bölümde olmalı; yüklenmemiş kitap Keşfet'te iner gibi görünüp hata verir.
3. Uygulama listesini üret (yukarıdaki komut); araç sonunda SHA-256'yı ve önerilen nesne yolunu yazar.
4. Listeyi açık bölüme `app/v1/catalog.TR.json` yoluyla yükle (ülke başına ayrı dosya). Kapalı arşiv, depo
   anahtarı ve `books.private.json` açık bölüme yüklenmez.
5. Tarayıcıda açık adresten listeyi indirip SHA-256'sını araçtaki değerle karşılaştır.

## Sonraki işe teslim

Kaynak alma `intake.mjs`, bozuk ve tekrar ayıklama, Arapça EPUB dönüştürme ve
kapaklar (2/4) `curate.mjs` ile, yazar ve kategori eşleme (3/4) `catalog.mjs` ile,
yükleme paketi ve kaynak raporu (4/4) `package.mjs` ile bitti. Testler yalnız kurgusal
örnekle koştu. Kalan iş: gerçek toplu çalıştırma (iMac'te, elle; paket, rapor ve yirmi kitap
kontrolü orada çalıştırılıp sonuçlara bakılır), gerçek yükleme ve depo adları ile erişim
düzeninin doğrulanması (yer tutucular değiştirilmeli, çekim yeniden doğrulanmalı). Bu araçlar
yayın hakkına karar vermez. Gerçek yükleme, Keşfet ekranı, Drive yedeği ve aylık görev bu
parçaya dahil değildir.
SHA-256 yerel bozulmayı bulur; imza veya kötü niyetli kayıt değişikliğine karşı
özgünlük kanıtı değildir. Girdi ve tamamlanmış çekim birlikte korunmalıdır.
