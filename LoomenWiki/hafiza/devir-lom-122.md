---
name: LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)
description: fix/LOM-122 dalındaki mevcut on dört dosyalık Dil Stüdyosu çalışmasını ve önceki kanıtları koruyarak, yalnızca izin verilen yedi mevcut dosyadaki yedi açık inceleme bulgusunu kalıcı testlerle düzelt ve dört zorunlu komutla doğrula.
type: project
proje: loomen
kaynak: kart LOM-122 · dal fix/LOM-122 · Loomen@8906e0913d6e6650caca66ef75b30773b87297b4 · test koşusu d6277416-b5a4-413c-ac8e-a6f95b005bc3 (Excalibur)
guven: dogrulandi
durum: test_gecti
dogrulama_tarihi: 2026-12-30
---

# LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)

## Ne yapıldı

fix/LOM-122 dalındaki mevcut on dört dosyalık Dil Stüdyosu çalışmasını ve önceki kanıtları koruyarak, yalnızca izin verilen yedi mevcut dosyadaki yedi açık inceleme bulgusunu kalıcı testlerle düzelt ve dört zorunlu komutla doğrula.

## Adımlar

- fix/LOM-122 dalındaki c57b197 tabanında yalnızca izin verilen yedi mevcut dosyayı (Loomen/scripts/language-network-proof.mjs, Loomen/scripts/language-network-proof.test.mjs, Loomen/src/core/__test__/languageSessionTest.ts, Loomen/src/core/__test__/languageAnkiTest.ts, Loomen/src/core/language/anki.ts, Loomen/src/core/language/mockProvider.ts, Loomen/src/core/language/session.ts) oku; diğer yedi korunan dosyanın hiç değiştirilmeyeceğini ve on dört dosyalık mevcut sınırın korunacağını doğrula.
- Windows ortamında gerçek esbuild metafile çıktısındaki kanonik yol davranışını ölç. Loomen/scripts/language-network-proof.mjs dosyasında POSIX sistemlerde gerçek dosya adı parçası olabilen ters eğik çizgiyi koşulsuz düz eğik çizgiye çevirmeyi kaldır; güvenli kanonik esbuild yol eşleştirmesi uygula ve bilinmeyen ya da takma yolları fail-closed olarak reddet. Loomen/scripts/language-network-proof.test.mjs dosyasında önceki tüm kontrolleri koruyarak gerçek Mac/Windows metafile kanıtı ile input anahtarı, import edge, entryPoint ve output input alias negatif regresyon testlerini ekle.
- Loomen/src/core/language/anki.ts dosyasında Türkçe büyük İ/İngilizce başlığını ve İLERİ seviye etiketini doğru normalleştir; tırnağı kapanmamış CSV kaydını sessiz bölme ya da kelime kaydı yapmadan reddet; tanınmayan '#AI :: yapay zekâ' ilk satırını başlık saymadan kelime olarak koru; HTML temizliğinin '2 < 3 ve 5 > 4' gibi düz karşılaştırma metinlerini bozmasını engelle. Loomen/src/core/__test__/languageAnkiTest.ts dosyasında bu dört düzeltmeye regresyon testleri ekle ve 633/633/632 dağılımını kasaya gerçekten kaydedilen üç liste dosyasını yeniden okuyarak tam kelime-seviye eşitliği ile sına; ayrıca kelimelerin seviyeler arasında yer değiştirdiği negatif testte bunun yakalandığını doğrula.
- Loomen/src/core/language/anki.ts ve Loomen/src/core/language/session.ts dosyalarında yalnızca listVault verilen durumda taze liste, ham metin (raw) ve bozuk dosya (broken) bilgilerini tek bir tutarlı okumadan kullan; eski opts bilgisiyle diskteki bozuk liste dosyalarının asla ezilmemesini sağla. İlgili test dosyalarında yarış, eski durum (stale) ve bozuk dosya negatif regresyon testlerini ekle.
- Loomen/src/core/language/mockProvider.ts dosyasında boşluklu veya boş hedef kelime girişlerini kırpma (trim) ve geçerli yedek kelime (fallback) ile soru metninde ve target listesinde aynı gerçek kelimeye bağla; yanıt değerlendirmesinin olumsuz örnekte eksik kelimeyi saptadığını sağla ve Loomen/src/core/__test__/languageSessionTest.ts dosyasına regresyon testleri ekle.
- Loomen/src/core/language/session.ts dosyasında NaN konuşma süresinde başlangıç 10 ve aynı 6 sözcüklü konuşma metni fallback 4 ile gerçek geçen sürenin kesin 14 olmasını sağla; ayrı bir başlangıçta bütçe−1 durumundan yapılan Infinity gönderiminin sonradan geçen süreye elle dokunmadan bütçeyi doğal olarak aşmasını ve advanceToNextTurn çağrısının yeni tur ya da sağlayıcı çağrısı üretmemesini sağla. Aynı dosyada advanceToNextTurn aşama doğrulamasıyla anlama, konuşma veya geri bildirim atlamasını engelle (mevcut geçerli akışı ve bütçeyi koruyarak) ve struggled seçiminde frozen/deferred kart filtresinin atlanmamasını sağla. Loomen/src/core/__test__/languageSessionTest.ts dosyasında önceki tüm Node 26 izin ve sıfır çağrı kontrollerini koruyarak bu bulguların tamamı için regresyon testlerini ekle.
- Excalibur'daki yerleşik Node >= 26 izin destekli ortamda yalnızca sentetik test verileriyle, hiçbir gerçek sağlayıcıya, ağa ya da kullanıcı kasasına dokunmadan dört zorunlu komutu (npm run typecheck, npm test, npm run build, git diff --name-only refs/kokpit/temel HEAD) taze olarak çalıştır; hiçbir önceki testin gevşetilmediğini, yalnızca yedi hedef dosyanın güncellendiğini, toplam farkın tam on dört dosya kaldığını ve bağımsız son inceleme on beş parçayı tamamlamadan ana dala alınmadığını doğrula.

## Dokunulan dosyalar

- `Loomen/scripts/language-network-proof.mjs`
- `Loomen/scripts/language-network-proof.test.mjs`
- `Loomen/src/core/__test__/languageSessionTest.ts`
- `Loomen/src/core/__test__/languageAnkiTest.ts`
- `Loomen/src/core/language/anki.ts`
- `Loomen/src/core/language/mockProvider.ts`
- `Loomen/src/core/language/session.ts`

## Test

Testler geçti.

> Kokpit zorunlu test komutlarını ajan açmadan doğrudan koştu; hepsi geçti. npm run typecheck: geçti; npm test: geçti; npm run build: geçti; git diff --name-only refs/kokpit/temel HEAD: geçti

## Kanıt

- Dal: `fix/LOM-122`
- Commit: `Loomen@8906e0913d6e6650caca66ef75b30773b87297b4`
- Test koşusu: `d6277416-b5a4-413c-ac8e-a6f95b005bc3` (Excalibur)

## Durum

Dalda geliştirildi ve testten geçti. `main`'e birleştirilmedi, kullanıcıya yayınlanmadı.
