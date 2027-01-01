---
name: LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)
description: fix/LOM-122 dalını 14 dosyalık Dil Stüdyosu kapsamını koruyarak tam 8be6121 kaydının üstüne taşı, son bağımsız incelemedeki üç açığı kaynaklarında testleriyle kapat ve dört zorunlu komutla Node 26 ortamında doğrula.
type: project
proje: loomen
kaynak: kart LOM-122 · dal fix/LOM-122 · Loomen@9d03b2a61dc57ec1d0f4b6cdc252a3c447a98ac4 · test koşusu 30655833-4620-4cda-a70c-f43bc9784997 (Excalibur)
guven: dogrulandi
durum: test_gecti
dogrulama_tarihi: 2027-01-01
---

# LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)

## Ne yapıldı

fix/LOM-122 dalını 14 dosyalık Dil Stüdyosu kapsamını koruyarak tam 8be6121 kaydının üstüne taşı, son bağımsız incelemedeki üç açığı kaynaklarında testleriyle kapat ve dört zorunlu komutla Node 26 ortamında doğrula.

## Adımlar

- Loomen deposunda geçerli dalın fix/LOM-122 olduğunu ve mevcut 14 dosyalık çalışmanın (son kayıt 0bdaf49) bulunduğunu doğrula; ardından uzak kayıtları güncellemek için git fetch origin çalıştır.
- 8be6121..origin/main aralığındaki kayıtları incele: origin/main daha ilerideyse bu kayıtların yalnızca LoomenWiki veya hafıza not kayıtları olduğunu doğrula; başka herhangi bir kod veya test değişikliği girmişse işlemi hemen durdur ve bildir. Dalın hedefini origin/main yerine kesin olarak 8be6121 olarak koru.
- fix/LOM-122 dalını git rebase --autostash 8be6121 komutuyla tam 8be6121 üstüne taşı. Çakışma çıkarsa (örneğin Loomen/scripts/run-tests.mjs içinde) iki tarafın değişikliklerini de eksiksiz koruyarak çöz ve rebase işlemini tamamla; 8be6121 sonrası not kayıtlarının dala girmediğini ve merge-base değerinin 8be6121 olduğunu doğrula.
- Loomen/scripts/language-network-proof.mjs (yaklaşık 55-58 ve 159-164. satırlar) ile Loomen/scripts/language-network-proof.test.mjs (yaklaşık 335-337. satırlar) dosyalarını kaynağında incele: girdi boyutu 0 olduğu hâlde import kaydı veya pozitif çıktı katkısı (bytesInOutput > 0) taşıyan çelişkili kayıtları reddet, bunun için negatif test ekle ve singleExceedsOutput test örneğini çıktı boyutuna eşit olan 4096 yerine sınırı gerçekten bir fazla aşan değere güncelle.
- Loomen/src/core/language/anki.ts (yaklaşık 144-149 ve 182-185. satırlar) dosyasını kaynağında incele: kapanış tırnağından sonra metin gelen bozuk satırların ("cat"fish -> catfish gibi) kelimeye eklenip kaydedilmesini engelleyip satırı reddet; geçerli tırnaklı satırları bozmadan Loomen/src/core/__test__/languageAnkiTest.ts dosyasına bu durum için regresyon testi ekle. Başka hiçbir ürün davranışını veya 14 dosyalık kapsamı değiştirme.
- Excalibur üzerindeki yerleşik Node 26 ortamında dört zorunlu komutu (npm run typecheck, npm test, npm run build, git diff --name-only refs/kokpit/temel HEAD) taze olarak çalıştır ve 8be6121 kaydına karşı farkın tam 14 dosyada kaldığını doğrula. Uzak sunucuya push yapma, ana dala birleştirme, gerçek ses sağlayıcısı veya ağ çağrısı ekleme; bağımsız son incelemede kalan 12-17. bölümlerin de okunacağını not düşerek işi teslim et.

## Dokunulan dosyalar

- `Loomen/scripts/run-tests.mjs`
- `Loomen/scripts/language-network-proof.mjs`
- `Loomen/scripts/language-network-proof.test.mjs`
- `Loomen/src/core/language/anki.ts`
- `Loomen/src/core/__test__/languageAnkiTest.ts`

## Test

Testler geçti.

> Kokpit zorunlu test komutlarını ajan açmadan doğrudan koştu; hepsi geçti. npm run typecheck: geçti; npm test: geçti; npm run build: geçti; git diff --name-only refs/kokpit/temel HEAD: geçti

## Kanıt

- Dal: `fix/LOM-122`
- Commit: `Loomen@9d03b2a61dc57ec1d0f4b6cdc252a3c447a98ac4`
- Test koşusu: `30655833-4620-4cda-a70c-f43bc9784997` (Excalibur)

## Durum

Dalda geliştirildi ve testten geçti. `main`'e birleştirilmedi, kullanıcıya yayınlanmadı.
