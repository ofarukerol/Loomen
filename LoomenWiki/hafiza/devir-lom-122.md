---
name: LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)
description: fix/LOM-122 dalındaki yalnız üç ağ kanıtı betiğini Node 26 yerleşik ağ reddi ve eksiksiz derleme grafiği denetimiyle sıkılaştır; diğer on bir dosyayı koruyup on dört dosyalık farkı dört komut ve bağımsız incelemeyle doğrula.
type: project
proje: loomen
kaynak: kart LOM-122 · dal fix/LOM-122 · Loomen@32d0c9b727fcd4e1c67249ea78b68e1a1089d806 · test koşusu 0f89bf3f-7e2d-442a-bae7-2e4f761040e3 (Excalibur)
guven: dogrulandi
durum: test_gecti
dogrulama_tarihi: 2026-12-28
---

# LOM-122 — Dil Stüdyosu: güvenli ağ testleriyle tamamla (LOM-121 devamı)

## Ne yapıldı

fix/LOM-122 dalındaki yalnız üç ağ kanıtı betiğini Node 26 yerleşik ağ reddi ve eksiksiz derleme grafiği denetimiyle sıkılaştır; diğer on bir dosyayı koruyup on dört dosyalık farkı dört komut ve bağımsız incelemeyle doğrula.

## Adımlar

- fix/LOM-122 dalındaki yalnız üç ağ kanıtı betiğini (scripts/language-network-guard.mjs, scripts/language-network-proof.mjs ve scripts/language-network-proof.test.mjs) oku; diğer on bir dosyanın ve mevcut ürün davranışının hiç değiştirilmeyeceğini doğrula.
- Ağ koruma betiğindeki eski Node sürümleri için taklit ağ engeli yedeğini kaldır; yerleşik ağ izin desteği yoksa testin doğrudan başarısız olmasını sağla. Gerçek Node 26 ortamında hiçbir ağ kancası kurulmadan yerel loopback TCP ve DNS Resolver sınamalarının ERR_ACCESS_DENIED ile reddedildiğini, global fetch ve WebSocket denemelerinin yakalanmaya devam ettiğini doğrula.
- Ağ kanıtı betiğindeki esbuild metafile doğrulamasını sıkılaştır: tam 20 yerel girdi düğümünün girişten erişilebilirliğini, tüm girdi ve çıktı imports dizilerini ve gerçek çözülmüş kenarları zorunlu kıl; eksik, bozuk, dış veya bağlantısız veriyi reddet. Çıktı girdi bilgisinin geçerli olmasını, ders testi çıktısında gerçek mockProvider bytesInOutput değerinin sıfırdan büyük olmasını ve Anki testinde kullanılmayan sağlayıcının elenmesinin geçerli sayılmasını sağla.
- Ağ kanıtı test dosyasına bağlantısız, eksik, sıfır boyutlu ve bozuk çıktı senaryolarını yakalayan olumsuz testleri ekle; eski Node sürümü için hiçbir güvenlik gevşetmesi yapma.
- Depo kökünde tip kontrolü, tüm testler, derleme ve temel dala göre değişen dosya listesi komutlarını çalıştır; yalnız üç ağ kanıtı betiğinin güncellendiğini, diğer on bir dosyanın değişmediğini ve toplam on dört dosyalık farkın bağımsız incelemeye hazır olduğunu kanıtla.

## Dokunulan dosyalar

- `Loomen/scripts/language-network-guard.mjs`
- `Loomen/scripts/language-network-proof.mjs`
- `Loomen/scripts/language-network-proof.test.mjs`

## Test

Testler geçti.

> Kokpit zorunlu test komutlarını ajan açmadan doğrudan koştu; hepsi geçti. npm run typecheck: geçti; npm test: geçti; npm run build: geçti; git diff --name-only refs/kokpit/temel HEAD: geçti

## Kanıt

- Dal: `fix/LOM-122`
- Commit: `Loomen@32d0c9b727fcd4e1c67249ea78b68e1a1089d806`
- Test koşusu: `0f89bf3f-7e2d-442a-bae7-2e4f761040e3` (Excalibur)

## Durum

Dalda geliştirildi ve testten geçti. `main`'e birleştirilmedi, kullanıcıya yayınlanmadı.
