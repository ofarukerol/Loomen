---
name: LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)
description: fix/LOM-122 dalındaki mevcut 8906e091 tabanını ve on dört dosyalık sınırı koruyarak, yalnızca izin verilen üç dosyadaki son bağımsız inceleme bulgularını kapatıp dört zorunlu komutla doğrula.
type: project
proje: loomen
kaynak: kart LOM-122 · dal fix/LOM-122 · Loomen@26f890eca2218fb1fa429a36c234ac2c689c619a · test koşusu 94498fb0-5d50-42b8-9832-affa8a37d9ca (Excalibur)
guven: dogrulandi
durum: test_gecti
dogrulama_tarihi: 2026-12-30
---

# LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)

## Ne yapıldı

fix/LOM-122 dalındaki mevcut 8906e091 tabanını ve on dört dosyalık sınırı koruyarak, yalnızca izin verilen üç dosyadaki son bağımsız inceleme bulgularını kapatıp dört zorunlu komutla doğrula.

## Adımlar

- fix/LOM-122 dalında çalışma kopyasının temiz ve HEAD kaydının beklenen 8906e091 olduğunu doğrula; temizlik veya beklenen HEAD doğrulanamazsa hiçbir değişiklik yapmadan dur (HOLD). Yalnızca izin verilen üç mevcut dosyayı (Loomen/scripts/language-network-proof.mjs, Loomen/scripts/language-network-proof.test.mjs, Loomen/src/core/__test__/languageAnkiTest.ts) oku; üretim Anki ayrıştırıcısı (Loomen/src/core/language/anki.ts) dahil diğer on bir korunan dosyanın ve Kokpit kapsamı dışındaki değişikliklerin kesinlikle dokunulmadan kalacağını güvenceye al.
- Loomen/scripts/language-network-proof.mjs dosyasında kanonik esbuild girdi düğümlerindeki bytes alanını zorunlu ve negatif olmayan güvenli tamsayı (0 geçerli) olarak denetle; eksik, NaN, sonsuz, kesirli, metin (string), null, negatif veya güvenli olmayan tamsayı değerlerini reddet. Aynı dosyada çıktı adlarının boş olmamasını ve NUL karakteri içermemesini zorunlu kıl; mevcut geçerli yol, grafik ve çıktı boyutu davranışlarını koru.
- Loomen/scripts/language-network-proof.test.mjs dosyasında mevcut tüm testleri koruyarak bytes=0 geçerli kabulü ile eksik, NaN, sonsuz, kesirli, string, null, negatif ve güvenli olmayan bytes reddi testlerini ekle; boş ve NUL içeren çıktı adlarının reddedildiğini doğrula. Dinamik içe aktarma testinde gerçek kind:"dynamic-import" ile geçerli yerel hedef için external:false ve external:true durumlarını ayrı ayrı test et; yerel reddin dış ağ veya bozuk grafik hatasıyla karışmaması için her birinde nedene özgü hata doğrulaması kullan.
- Loomen/src/core/__test__/languageAnkiTest.ts dosyasında üretim Anki ayrıştırıcısına hiç dokunmadan, Anki NUL testini gerçek kaynakla tüm alan değerlerini birebir ve skippedCount=0 olarak doğrulayacak biçimde güçlendir; önceki tüm Anki regresyon kontrollerini koru.
- Mevcut 8906e091 tabanı üzerinde farkın yalnızca bu üç dosya olduğunu (referans kabul edilen izole patch davranışı ve toplam on dört dosyalık dal sınırıyla uyumlu biçimde) doğrula; ardından Excalibur'daki yerleşik Node >= 26 izin destekli ortamda yalnızca sentetik test verileriyle, sıfır ağ çağrısı altında dört doğrudan komutu (npm run typecheck, npm test, npm run build, git diff --name-only refs/kokpit/temel HEAD) taze olarak çalıştırıp 13/13 ağ kanıtı, 32/32 korumalı Anki ve 45/45 korumalı oturum sonuçlarını teyit et; bağımsız nihai inceleme ve korumalı onay kapısı tamamlanmadan birleştirme yapma.

## Dokunulan dosyalar

- `Loomen/scripts/language-network-proof.mjs`
- `Loomen/scripts/language-network-proof.test.mjs`
- `Loomen/src/core/__test__/languageAnkiTest.ts`

## Test

Testler geçti.

> Kokpit zorunlu test komutlarını ajan açmadan doğrudan koştu; hepsi geçti. npm run typecheck: geçti; npm test: geçti; npm run build: geçti; git diff --name-only refs/kokpit/temel HEAD: geçti

## Kanıt

- Dal: `fix/LOM-122`
- Commit: `Loomen@26f890eca2218fb1fa429a36c234ac2c689c619a`
- Test koşusu: `94498fb0-5d50-42b8-9832-affa8a37d9ca` (Excalibur)

## Durum

Dalda geliştirildi ve testten geçti. `main`'e birleştirilmedi, kullanıcıya yayınlanmadı.
