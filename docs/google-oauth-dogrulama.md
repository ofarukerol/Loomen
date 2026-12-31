# Google OAuth Doğrulaması: Yönelge

Bu belge, Loomen'in Google Takvim bağlantısında çıkan **"Google bu uygulamayı doğrulamadı"**
uyarısının neden göründüğünü ve doğrulama başvurusunun nasıl yapılacağını anlatır.

## Durum (31 Aralık 2026, Google Auth Platform ekranından okundu)

| Konu | Durum |
|---|---|
| Yayın durumu | In production, External |
| Doğrulama başvurusu | **Yapılmamış** |
| Data Access (izin listesi) | **Boş.** Uygulama takvim izni istiyor ama Google'a bildirilmemiş |
| Marka (Branding) | Doğrulanmamış. Ana sayfa ve gizlilik adresi loomen.org yerine datha.com.tr'yi gösteriyor |
| `loomen.org` sahipliği (Search Console) | Eklenmemiş |
| Kullanıcı sınırı | 1 / 100. Sınır projenin ömrü boyunca geçerlidir, sıfırlanmaz |

Takvim izni Google'ın "sensitive" (hassas) sınıfındadır, "restricted" değildir. Bu yüzden ücretli
güvenlik denetimi istenmez. Google inceleme için 10 güne kadar süre veriyor.

Google Cloud'daki proje adı "Datha"dır; bu ad kullanıcıya görünmez. Onay projeye verilir: Loomen'in
bütün istemcileri (masaüstü, iOS, Android) bu projede olduğu için başvuru da bu projeden yapılır.
Loomen'i Datha Yazılım ve Teknoloji Geliştirme Ltd. geliştirir. Uygulama adı "Loomen", geliştirici
Datha olarak kalır. Ana sayfa ve gizlilik adresi loomen.org olmalı, çünkü Google bu sayfaların
uygulamayı anlatmasını istiyor; datha.com.tr'nin gizlilik politikası yalnız Datha Bite'ı kapsıyor.
Aynı projedeki "Connect Admin" istemcisi başka bir ürüne aitse kendi projesine taşınmalı.

## Uygulamanın istediği izinler

Kaynak: `src/core/google.ts` → `GOOGLE_SCOPE`. Data Access listesi bununla **birebir aynı** olmalı.

| İzin | Ne için |
|---|---|
| `https://www.googleapis.com/auth/calendar.events` | Etkinlikleri okuma, görevleri etkinlik olarak yazma, güncelleme ve silme |
| `https://www.googleapis.com/auth/calendar.calendarlist.readonly` | Ayarlar'daki takvim seçimi |
| `openid`, `email`, `profile` | Bağlı hesabın adı, e-postası ve resmi |

Eski sürümler `auth/calendar` (bütün takvimi silme ve paylaşma dahil) istiyordu. O sürümlerden
bağlananlar, doğrulama bitse de uygulamayı güncelleyip yeniden bağlanana kadar eski izinle kalır.

## Başvuruda kullanılacak sabit bilgiler

| Alan | Değer |
|---|---|
| Proje numarası | `246428543418` |
| Uygulama adı | `Loomen` |
| Ana sayfa | `https://loomen.org` |
| Gizlilik politikası | `https://loomen.org/gizlilik.html` |
| Authorized domains | `loomen.org` eklenir, var olan alan adları silinmez |

## Adımlar

1. **Alan adı:** Search Console → Mülk ekle → Alan adı → `loomen.org`. Verilen TXT kaydını
   Cloudflare DNS'e ekle, sonra Doğrula'ya bas. Projenin sahibi olan Google hesabıyla yapılır.
2. **Branding:** Yukarıdaki adresleri yaz, kaydet, **Verify branding**, sonuç olumluysa 7 gün
   içinde **Publish branding**.
3. **Data Access:** Yukarıdaki iki takvim iznini ve üç hesap iznini ekle, gerekçeleri yapıştır.
4. **Video:** Aşağıdaki senaryoyla çek, YouTube'a **Unlisted** yükle, bağlantısını ekle.
5. **Verification Center:** Başvuruyu gönder. Beyanlar uygulama sahibine aittir.
6. Google'ın sorularını destek ve geliştirici e-postalarından takip et.

Projede hazır olmayan ya da kullanılmayan istemci varsa başvurudan önce Clients sayfasından ayıkla.

## İzin gerekçeleri (forma yapıştırılacak)

**calendar.events**

> Loomen is a local-first notes and planning app for desktop and mobile. When the user connects
> Google Calendar, Loomen (1) creates, updates and deletes calendar events that mirror the user's
> own dated tasks, (2) reads events from the one calendar the user selected and shows them in the
> in-app calendar and agenda, and (3) when the user ticks or renames a checklist item that comes
> from an event description, writes that change back to the same event. Read-only scopes are not
> sufficient because the sync is two-way. calendar.events.owned is not sufficient because users can
> select a shared calendar they can edit but do not own. calendar.app.created is not sufficient
> because users sync with their existing calendars. Data moves directly between the user's device
> and Google. We operate no backend and never receive it.

**calendar.calendarlist.readonly**

> Used only to show the names of the user's writable calendars in Settings, so the user can choose
> which single calendar Loomen syncs with. Loomen never adds, removes or changes calendars.
> calendar.events does not grant access to the calendar list, so this read-only scope is needed.

## Tanıtım videosu (yaklaşık 2 dakika, İngilizce arayüz)

Kişisel veri görünmesin: boş bir deneme Google hesabı ve örnek kasa kullan. Uygulamanın dilini
ve Google hesabının dilini **English** yap. Yeni izinleri isteyen sürümle çek. Kasada başlangıçta
tarihli görev olmasın; bağlanınca görevler hemen ana takvime yazılır.

1. Show loomen.org, then open Loomen. Say: "This is Loomen, a local-first notes and planning app."
2. Settings → Google Calendar → **Connect**. The browser opens.
3. Pause on the consent screen. The app name "Loomen" and the requested permissions must be
   readable, and the address bar must show the `client_id`. Click the address bar so it is visible.
4. Tick both calendar boxes, allow access and return to Loomen.
5. Settings → Google Calendar: open the calendar list and pick one calendar.
   Say: "The calendar list permission is used only here."
6. Add two tasks with dates in Loomen (one stays open until the end), press **Sync now**, then show both events in Google Calendar.
7. Change the date of one task, sync, show the moved event. Complete that task, sync, show that its
   event is removed.
8. Create an event for tomorrow in Google Calendar with `- [ ] Buy paper` in its description, sync, show it in Loomen's
   agenda. Tick "Buy paper" in Loomen and show the change in the event description.
9. Press **Disconnect**. Say: "Data stays between the device and Google. We have no server."

## Masaüstüne özgü not (client secret)

`VITE_GOOGLE_CLIENT_SECRET` derleme sırasında uygulamaya gömülür ve paketten çıkarılabilir.
Google'a göre masaüstü uygulamalarında bu değer gizli sayılmaz, güvenliği PKCE sağlar. `.env`
yine de asla commit'lenmez.

## Kaynaklar

- https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification
- https://developers.google.com/identity/protocols/oauth2/production-readiness/brand-verification
- https://support.google.com/cloud/answer/13464321
- https://support.google.com/cloud/answer/7454865
