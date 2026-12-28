---
name: LOM-121 — Dil Stüdyosu — sesli İngilizce diyalog ve Anki tekrar entegrasyonu (ilk aşama)
description: Dil Stüdyosu'nun ilk aşaması için mevcut tekrar altyapısıyla uyumlu veri modeli, üç seviyeli tekrarsız Anki aktarımı, sesli diyalog akışı ve taklit sağlayıcı çekirdek katmanda kurulup hedefli testlerle doğrulanacak.
type: project
proje: loomen
kaynak: kart LOM-121 · dal fix/LOM-121 · Loomen@9a055bd360b36a6939059b2cca757989b49109dd · test koşusu bb0c5eb7-7d87-4762-bfe8-e57cdbec8e3c (Excalibur)
guven: dogrulandi
durum: test_gecti
dogrulama_tarihi: 2026-12-28
---

# LOM-121 — Dil Stüdyosu — sesli İngilizce diyalog ve Anki tekrar entegrasyonu (ilk aşama)

## Ne yapıldı

Dil Stüdyosu'nun ilk aşaması için mevcut tekrar altyapısıyla uyumlu veri modeli, üç seviyeli tekrarsız Anki aktarımı, sesli diyalog akışı ve taklit sağlayıcı çekirdek katmanda kurulup hedefli testlerle doğrulanacak.

## Adımlar

- Mevcut tekrar altyapısını (Loomen/src/core/srs/types.ts, lists.ts, listView.ts, store.ts, queue.ts, parser.ts), ses kodlayıcısını (Loomen/src/core/wav.ts), alışkanlık kasa koruma kalıbını (Loomen/src/core/habit/store.ts) ve NOTE_SAFETY_RULES.md kurallarını incele; yeni bağımlılık ekleme, kullanıcı notlarına (.md) hiç dokunma ve hiçbir kodda ya da kayıtta AI imzası bırakma.
- Loomen/src/core/language/types.ts dosyasını yaz: önce Türkçe destekli İngilizce etkin, Arapça ise sağdan sola hazır planlı dil profili olarak tanımlansın; üç seviye (1, 2, 3) ve mevcut LIST_ID_RE kuralına uyan sabit liste kimlikleri (dil-en-seviye-1/2/3), örnek/ses/görsel ek bilgi modeli, ayarlanabilir 15 dakikalık ders ayarları (varsayılan metin gizli, yavaş tekrar hızı, günlük hedef) ve seans/tur/özet/ilerleme/ertesi gün uyarlama veri tipleri kurulsun.
- Loomen/src/core/language/anki.ts dosyasını yaz: Anki düz metin (#separator/#html/#tags/#deck başlıklı, HTML etiketlerini temizleyip [sound:...] ve <img> başvurularını çıkaran), CSV ve :: biçimlerini okuyan ayrıştırıcıyı kur; kelimeleri önce seviye/CEFR etiketine, yoksa sıra/sıklık dengesine göre üç seviyeye ayır; mevcut Tekrar/Listeler/*.txt listeleriyle normalizeKey üzerinden çapraz kontrol yaparak mevcut kayıtları çoğaltmadan ve mevcut SrsState geçmişini bozmadan saveList ile kaydeden, ikinci çalıştırmada sıfır kopya ve sıfır gereksiz yazım yapan aktarım işlevini ekle.
- Loomen/src/core/language/provider.ts ve Loomen/src/core/language/mockProvider.ts dosyalarını yaz: soru üretme, hız ayarlı ses üretme, konuşmayı metne çevirme, kısa Türkçe telaffuz/dilbilgisi geri bildirimi ile aynı yapıda takip sorusu üretme ve bilinmeyen kelimeye örnek/ses/görsel bilgisi getirme arayüzünü tanımla; gerçek ağ veya ücretli servis çağrısı yapmayan, encodeWav ile yavaş tekrarda daha uzun gerçek WAV verisi üreten, çağrı kaydı ve hata benzetimi destekli belirlenimci taklit sağlayıcıyı uygula.
- Loomen/src/core/language/session.ts, Loomen/src/core/language/store.ts ve Loomen/src/core/language/index.ts dosyalarını yaz: tekrar vakti gelen kelimelerle önceki günden zorlanılan kelimeleri seçen ders başlatıcıyı; metin gizli başlayan, Anladın mı Evet/Hayır akışında Hayır seçilince İngilizce ve Türkçeyi açıp yavaş sesli tekrar oynatan, konuşma sonrası kısa Türkçe geri bildirim verip takip sorusunu yine metin gizli başlatan durum makinesini; cümleden kelime seçip mevcut tekrar listesine tekrarsız ekleyen akışı; ayarlanabilir 15 dk süre takibi, seans özeti ve ertesi gün uyarlama hesabını kur; Dil/ klasörüne yazan kasa deposunda bozuk dosya kilidi ve .bozuk yedeği korumalarını uygula.
- Loomen/LoomenWiki/modules/dil-studyosu.md tasarım belgesini yaz: mevcut tekrar altyapısı incelemesini, Tekrar/Listeler ve Dil klasör sınırlarını, üç seviyeli tekrarsız Anki aktarım kurallarını, sesli diyalog akışını, taklit sağlayıcı arayüzünü ve sonraki aşamadaki mobil arayüz ile Arapça yol haritasını özetle.
- Loomen/src/core/__test__/languageAnkiTest.ts ve Loomen/src/core/__test__/languageSessionTest.ts hedefli testlerini yaz ve Loomen/scripts/run-tests.mjs listesine ekle: 1898 kelimelik örnek Anki aktarımı, üç seviye dengesi, mevcut listelerle çakışmada çoğaltmama, ikinci aktarımda değişmeyen dosyaya yazmama, SrsState korunması, metin gizli başlangıç, Hayır yavaş İngilizce/Türkçe tekrar, Türkçe telaffuz/dilbilgisi geri bildirimi, aynı yapıda takip sorusu, bilinmeyen kelimeyi mevcut tekrar listesine örnek/ses/görsel ile tekrarsız ekleme, 15 dk süre bütçesi, seans özeti, ertesi gün uyarlama, Dil/ bozuk dosya koruması, hiç .md dosyasına yazılmaması ve sıfır dış servis çağrısı kontrollerini doğrula.
- Depo kökünde npm run typecheck, npm test ve npm run build komutlarını çalıştırıp tüm yeni ve mevcut testler ile derlemenin hatasız geçtiğini doğrula.

## Dokunulan dosyalar

- `Loomen/src/core/language/types.ts`
- `Loomen/src/core/language/anki.ts`
- `Loomen/src/core/language/provider.ts`
- `Loomen/src/core/language/mockProvider.ts`
- `Loomen/src/core/language/session.ts`
- `Loomen/src/core/language/store.ts`
- `Loomen/src/core/language/index.ts`
- `Loomen/LoomenWiki/modules/dil-studyosu.md`
- `Loomen/src/core/__test__/languageAnkiTest.ts`
- `Loomen/src/core/__test__/languageSessionTest.ts`
- `Loomen/scripts/run-tests.mjs`

## Test

Testler geçti.

> Kokpit zorunlu test komutlarını ajan açmadan doğrudan koştu; hepsi geçti. npm run typecheck: geçti; npm test: geçti; npm run build: geçti

## Kanıt

- Dal: `fix/LOM-121`
- Commit: `Loomen@9a055bd360b36a6939059b2cca757989b49109dd`
- Test koşusu: `bb0c5eb7-7d87-4762-bfe8-e57cdbec8e3c` (Excalibur)

## Durum

Dalda geliştirildi ve testten geçti. `main`'e birleştirilmedi, kullanıcıya yayınlanmadı.
