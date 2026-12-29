---
name: LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)
description: fix/LOM-122 dalındaki iki ağ kanıtı test betiğinde kenar türü ve çıktı boyut denetimini sıkılaştırıp regresyon testlerini ekle; diğer on iki dosyayı koruyarak dört komut ve bağımsız incelemeyle doğrula.
type: project
proje: loomen
kaynak: kart LOM-122 · dal fix/LOM-122 · Loomen@06aceb053a45ce872fc04da2e58e6b6b2152a6bf · test koşusu 1973cab7-9134-4141-b108-05b5e2450a7a (Excalibur)
guven: dogrulandi
durum: test_gecti
dogrulama_tarihi: 2026-12-29
---

# LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)

## Ne yapıldı

fix/LOM-122 dalındaki iki ağ kanıtı test betiğinde kenar türü ve çıktı boyut denetimini sıkılaştırıp regresyon testlerini ekle; diğer on iki dosyayı koruyarak dört komut ve bağımsız incelemeyle doğrula.

## Adımlar

- fix/LOM-122 dalındaki yalnızca iki kanıt betiğini (Loomen/scripts/language-network-proof.mjs ve Loomen/scripts/language-network-proof.test.mjs) oku; ağ koruma betiği ve önceki on bir ürün dosyası dahil diğer on iki dosyanın hiç değiştirilmeyeceğini doğrula.
- Loomen/scripts/language-network-proof.mjs dosyasında her giriş grafiği kenarı için kind alanını zorunlu kıl ve yalnızca esbuild'in gerçek statik import-statement değerini kabul et; eksik, boş, keyfi ya da çözülmemiş kenar türlerini reddet.
- Loomen/scripts/language-network-proof.mjs dosyasında çıktı boyutu ve dosya katkısı denetimini sıkılaştır: output.bytes pozitif güvenli tamsayı, her bytesInOutput negatif olmayan güvenli tamsayı olmalı; güvenli tamsayı toplamı taşmamalı ve output.bytes sınırını aşmamalı; kesirli, geçersiz sayı, negatif, taşan veya toplamı aşan kayıtları reddet.
- Loomen/scripts/language-network-proof.mjs dosyasında mevcut yirmi yerel dosyanın girişten erişilebilirliği, ders testi çıktısında pozitif taklit sağlayıcı boyutu ve Anki testinde kullanılmayan sağlayıcının elenmesi denetimlerinin bozulmadan korunduğunu doğrula; eski Node yedeği veya gerçek ağ çağrısı ekleme.
- Loomen/scripts/language-network-proof.test.mjs dosyasına eksik, boş, keyfi ve çözülmemiş kenar türlerini; ayrıca kesirli, geçersiz sayı, negatif, sıfır, güvenli tamsayı sınırını aşan ve toplamı output.bytes üstüne çıkan bozuk boyut kayıtlarını yakalayan regresyon testlerini ekle.
- Güncel Excalibur Node 26 test ortamında önceki sonuçları yeniden kullanmadan dört zorunlu komutu (npm run typecheck, npm test, npm run build, git diff --name-only refs/kokpit/temel HEAD) çalıştır; yalnızca iki kanıt dosyasının güncellendiğini, toplam on dört dosyalık adayın korunduğunu ve tüm bağımsız inceleme parçalarına hazır olduğunu doğrula.

## Dokunulan dosyalar

- `Loomen/scripts/language-network-proof.mjs`
- `Loomen/scripts/language-network-proof.test.mjs`

## Test

Testler geçti.

> Kokpit zorunlu test komutlarını ajan açmadan doğrudan koştu; hepsi geçti. npm run typecheck: geçti; npm test: geçti; npm run build: geçti; git diff --name-only refs/kokpit/temel HEAD: geçti

## Kanıt

- Dal: `fix/LOM-122`
- Commit: `Loomen@06aceb053a45ce872fc04da2e58e6b6b2152a6bf`
- Test koşusu: `1973cab7-9134-4141-b108-05b5e2450a7a` (Excalibur)

## Durum

Dalda geliştirildi ve testten geçti. `main`'e birleştirilmedi, kullanıcıya yayınlanmadı.
