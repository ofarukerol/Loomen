---
name: LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)
description: fix/LOM-122 dalındaki yalnızca iki test dosyasına son bağımsız incelemenin istediği üç kontrolü ekleyip diğer on iki dosyayı koruyarak dört komut ve bağımsız incelemeyle doğrula.
type: project
proje: loomen
kaynak: kart LOM-122 · dal fix/LOM-122 · Loomen@c57b197ce63cbcaad6a1fffef66040bbd00f5bb1 · test koşusu dfd2ba83-3033-4d48-9c91-aed8e0282ddd (Excalibur)
guven: dogrulandi
durum: test_gecti
dogrulama_tarihi: 2026-12-29
---

# LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)

## Ne yapıldı

fix/LOM-122 dalındaki yalnızca iki test dosyasına son bağımsız incelemenin istediği üç kontrolü ekleyip diğer on iki dosyayı koruyarak dört komut ve bağımsız incelemeyle doğrula.

## Adımlar

- fix/LOM-122 dalındaki yalnızca iki hedef test dosyasını (Loomen/scripts/language-network-proof.test.mjs ve Loomen/src/core/__test__/languageSessionTest.ts) oku; üretim kodu, ağ koruma betiği, kanıt betiği, test çalıştırıcı, Anki testi ve modül belgesi dahil diğer on iki dosyanın hiç değiştirilmeyeceğini doğrula.
- Loomen/scripts/language-network-proof.test.mjs dosyasında geçerli yerel bağımlılık grafiği üzerinde MOCK_PROVIDER imports listesine ANKI_MODULE hedefli, kind alanı import-statement ve external alanı false olan bir kenar ekleyip assertLanguageGraph çağrısının hata vermediğini doğrula; ardından yalnızca aynı kenarın external değerini true yapıp /Unexpected external language import/ hatasıyla reddedildiğini sına ve mevcut bozuk grafik testlerini koru.
- Loomen/scripts/language-network-proof.test.mjs dosyasındaki izin argümanları testinde tüm --allow- argümanlarını tek bir dizide toplayıp exact deepEqual ile yalnızca --allow-fs-read=${join("/fixture", "scripts", "language-network-guard.mjs")} ve --allow-fs-read=/fixture/bundle.mjs değerlerini kabul et; joker karakterli ya da fazladan herhangi bir iznin reddedildiğini doğrula ve mevcut --permission, --import ve env kontrollerini koru.
- Loomen/src/core/__test__/languageSessionTest.ts dosyasında hiçbir ders senaryosu başlamadan önce process.permission varlığını, --allow-net desteğini ve net, child, worker ile fs.write izinlerinin hepsinin kapalı (false) olduğunu denetle; izin eksikse ya da bu izinlerden biri açıksa açık bir hata fırlatarak korumasız çalıştırmanın başarısız olmasını sağla.
- Loomen/src/core/__test__/languageSessionTest.ts dosyasında yerel fetch gözlemcisinin etiketini "Taklit sağlayıcıda sıfır fetch çağrısı ve sıfır .md yazımı" olarak düzelt, hata simülasyonu etiketinde de yalnızca fetch kapsamını doğru ifade et ve mevcut tüm diğer doğrulamaları bozmadan koru.
- Excalibur'daki yerleşik Node 26 izin destekli ortamda dört zorunlu komutu (npm run typecheck, npm test, npm run build, git diff --name-only refs/kokpit/temel HEAD) taze olarak çalıştır; korumasız ders paketinin açık hatayla başarısız olduğunu, korumalı Anki, ders ve kanıt testlerinin geçtiğini, yalnızca iki test dosyasının güncellendiğini ve on dört dosyalık adayın korunduğunu doğrula.

## Dokunulan dosyalar

- `Loomen/scripts/language-network-proof.test.mjs`
- `Loomen/src/core/__test__/languageSessionTest.ts`

## Test

Testler geçti.

> Kokpit zorunlu test komutlarını ajan açmadan doğrudan koştu; hepsi geçti. npm run typecheck: geçti; npm test: geçti; npm run build: geçti; git diff --name-only refs/kokpit/temel HEAD: geçti

## Kanıt

- Dal: `fix/LOM-122`
- Commit: `Loomen@c57b197ce63cbcaad6a1fffef66040bbd00f5bb1`
- Test koşusu: `dfd2ba83-3033-4d48-9c91-aed8e0282ddd` (Excalibur)

## Durum

Dalda geliştirildi ve testten geçti. `main`'e birleştirilmedi, kullanıcıya yayınlanmadı.
