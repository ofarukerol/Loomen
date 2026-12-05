//! Açık Kitaplık indirme motoru (LOM-103) — yalnız masaüstü.
//!
//! Kitap listesi ve kitap dosyaları webview'den değil buradan çekilir: CSP dış adrese `fetch`
//! izni vermez, ayrıca uygulamanın kendi komutları ACL ile sınırlanmaz (bkz. lib.rs
//! `dogrula_kasa_yolu`). Bu yüzden arayüzden gelen hiçbir şey adres ya da dosya adı olarak
//! kullanılmaz:
//!  - adresler yalnız `ADRESLER` sabitinden gelir ve https olmak zorundadır,
//!  - kitabın göreli yolu parça parça denetlenir, adres burada kurulur,
//!  - hedef dosya adını arayüz vermez; SHA-256'nın ilk 16 hanesi + biçimden üretilir
//!    (kütüphanenin kitap kimliği kuralıyla aynı: aynı dosya her cihazda aynı kayda düşer).
//!
//! Ağa yalnız bu komutlar çağrılınca çıkılır; arayüz onları yalnız kullanıcı düğmeye basınca
//! çağırır. İnen dosya önce `<id>.<biçim>.part` olarak yazılır, boyut ve özet tutunca yerine
//! taşınır. Durdurulan ya da kopan indirme bir sonraki çağrıda kaldığı yerden sürer (sunucu
//! aralık isteğini desteklemezse baştan alınır). Asıl adres yanıt vermezse yedekler sırayla
//! denenir; dosya özetle doğrulandığı için hangi adresten geldiği fark etmez.

use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::{HashMap, HashSet};
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// Açık bölümün adresleri: ilki asıl, sonrakiler yedek. Yalnız https.
/// Gerçek adres henüz belli değil; boş listede komutlar ağa çıkmaz, `AYARLANMADI` döner.
const ADRESLER: &[&str] = &[];
/// Uygulamanın okuyacağı kitap listesi, adresin köküne göre. Ülke başına ayrı dosya; ilk yayın
/// yalnız Türkiye (bkz. scripts/open-library/README.md "Elle yükleme").
const KATALOG_YOLU: &[&str] = &["app", "v1", "catalog.TR.json"];
const KATALOG_SINIRI: u64 = 32 * 1024 * 1024;
const KITAP_SINIRI: u64 = 1024 * 1024 * 1024;
const YOL_SINIRI: usize = 1024;
/// Uygulama klasöründeki kitap klasörü (src/core/library/types.ts `LIBRARY_FILES_DIR`).
const KLASOR: &str = "loomen#library";
const UA: &str = "Loomen-App";
const BAGLANTI_ZAMAN_ASIMI: Duration = Duration::from_secs(15);
/// Sunucu bu kadar süre tek bayt göndermezse adres bırakılır, yedeğe geçilir.
const OKUMA_ZAMAN_ASIMI: Duration = Duration::from_secs(30);
/// Arayüzü olaya boğmamak için ilerleme bu kadar baytta bir yollanır (sonda her zaman).
const ILERLEME_ADIMI: u64 = 256 * 1024;
const ILERLEME_OLAYI: &str = "open-library:progress";
const AYARLANMADI: &str = "Açık Kitaplık adresi henüz ayarlanmadı";

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct KitapIstegi {
    /// Katalogdaki göreli yol (adresin köküne göre), ör. `books/snapshots/s1/x.epub`.
    pub path: String,
    /// Beklenen boyut (bayt).
    pub size: u64,
    /// Beklenen SHA-256 (64 onaltılık hane).
    pub sha256: String,
    /// "pdf" | "epub"
    pub format: String,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct IndirmeSonucu {
    /// Kitap kimliği: SHA-256'nın ilk 16 hanesi.
    pub id: String,
    /// Kitap klasörüne göre dosya adı (`<id>.pdf|epub`, BookFileStore adıyla aynı).
    pub file: String,
    pub size: u64,
    /// Bu çağrıda ağdan inen bayt.
    pub received: u64,
    /// Önceki yarım dosyanın üstüne devam edildi.
    pub resumed: bool,
    /// Dosya zaten tam ve sağlamdı; ağa çıkılmadı.
    pub already: bool,
    /// Kullanıcı durdurdu; yarım dosya korunur, sonraki çağrı oradan sürer.
    pub cancelled: bool,
}

#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct KatalogSonucu {
    /// Listenin ham metni; sürüm ve alan denetimi arayüzde (src/core/openLibrary).
    pub body: String,
    /// Asıl adres yanıt vermedi, yedekten geldi.
    pub mirror: bool,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct IlerlemeOlayi<'a> {
    request_id: &'a str,
    received: u64,
    total: u64,
}

// ---------------------------------------------------------------- iptal kaydı

fn registry() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    static R: OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = OnceLock::new();
    R.get_or_init(|| Mutex::new(HashMap::new()))
}

fn register(request_id: &str) -> Arc<AtomicBool> {
    let flag = Arc::new(AtomicBool::new(false));
    if let Ok(mut m) = registry().lock() {
        m.insert(request_id.to_string(), flag.clone());
    }
    flag
}

fn unregister(request_id: &str) {
    if let Ok(mut m) = registry().lock() {
        m.remove(request_id);
    }
}

/// Süren indirmeyi durdurur; yarım dosya kalır. Bilinmeyen kimlik sessizce yok sayılır.
#[tauri::command]
pub fn open_library_cancel(request_id: String) {
    if let Ok(m) = registry().lock() {
        if let Some(flag) = m.get(&request_id) {
            flag.store(true, Ordering::Relaxed);
        }
    }
}

// ---------------------------------------------------------------- aynı kitaba tek indirme

/// İki indirme aynı `.part` dosyasına yazmasın diye inmekte olan kimlikler.
fn inenler() -> &'static Mutex<HashSet<String>> {
    static S: OnceLock<Mutex<HashSet<String>>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(HashSet::new()))
}

struct Mesgul(String);

impl Drop for Mesgul {
    fn drop(&mut self) {
        if let Ok(mut s) = inenler().lock() {
            s.remove(&self.0);
        }
    }
}

fn mesgul_al(id: &str) -> Result<Mesgul, String> {
    let mut s = inenler().lock().map_err(|_| "indirme kaydı kilitlenemedi".to_string())?;
    if !s.insert(id.to_string()) {
        return Err("Bu kitap zaten iniyor".into());
    }
    Ok(Mesgul(id.to_string()))
}

// ---------------------------------------------------------------- adres ve yol denetimi

/// Sabit adresi doğrular: https, makine adı var, kullanıcı/sorgu/çapa yok.
fn adres_kabul(adres: &str) -> Result<reqwest::Url, String> {
    let url = reqwest::Url::parse(adres).map_err(|e| format!("Açık Kitaplık adresi geçersiz: {e}"))?;
    let temiz = url.host_str().is_some()
        && url.username().is_empty()
        && url.password().is_none()
        && url.query().is_none()
        && url.fragment().is_none();
    if temiz && (url.scheme() == "https" || yerel_test_adresi(&url)) {
        Ok(url)
    } else {
        Err(format!("Açık Kitaplık adresi https olmalı: {adres}"))
    }
}

/// Testlerdeki yerel sahte sunucu için http; uygulama derlemesinde hiçbir zaman.
#[cfg(test)]
fn yerel_test_adresi(url: &reqwest::Url) -> bool {
    url.scheme() == "http" && url.host_str() == Some("127.0.0.1")
}

#[cfg(not(test))]
fn yerel_test_adresi(_url: &reqwest::Url) -> bool {
    false
}

/// Göreli yolu parçalarına ayırır. Boş parça (baştaki `/` dahil), `.`, `..`, ters eğik
/// çizgi, denetim karakteri ve `%` reddedilir — adresi parçalardan biz kodlayarak kurarız,
/// önceden kodlanmış `%2e%2e` gibi bir kaçış girmesin.
fn yol_parcalari(yol: &str) -> Result<Vec<&str>, String> {
    if yol.is_empty() || yol.len() > YOL_SINIRI {
        return Err("Kitap yolu geçersiz".into());
    }
    yol.split('/')
        .map(|p| {
            let kotu = p.is_empty()
                || p == "."
                || p == ".."
                || p.chars().any(|c| c == '\\' || c == '%' || c.is_control());
            if kotu {
                Err(format!("Kitap yolu geçersiz: {yol}"))
            } else {
                Ok(p)
            }
        })
        .collect()
}

fn adres_kur(taban: &str, parcalar: &[&str]) -> Result<reqwest::Url, String> {
    let mut url = adres_kabul(taban)?;
    url.path_segments_mut()
        .map_err(|_| format!("Açık Kitaplık adresi geçersiz: {taban}"))?
        .pop_if_empty()
        .extend(parcalar);
    Ok(url)
}

/// İstekten hedefi kurar; arayüzden gelen hiçbir değer doğrudan dosya adı olmaz.
struct Hedef {
    id: String,
    dosya: String,
    son: PathBuf,
    yarim: PathBuf,
    size: u64,
    sha256: String,
}

fn hedef_kur(klasor: &Path, istek: &KitapIstegi) -> Result<Hedef, String> {
    let sha256 = istek.sha256.to_ascii_lowercase();
    if sha256.len() != 64 || !sha256.bytes().all(|b| b.is_ascii_hexdigit()) {
        return Err("Kitabın özeti geçersiz".into());
    }
    let bicim = match istek.format.as_str() {
        "pdf" | "epub" => istek.format.as_str(),
        _ => return Err(format!("Desteklenmeyen kitap biçimi: {}", istek.format)),
    };
    if istek.size == 0 || istek.size > KITAP_SINIRI {
        return Err("Kitabın boyutu geçersiz".into());
    }
    let id = sha256[..16].to_string();
    let dosya = format!("{id}.{bicim}");
    Ok(Hedef {
        son: klasor.join(&dosya),
        yarim: klasor.join(format!("{dosya}.part")),
        id,
        dosya,
        size: istek.size,
        sha256,
    })
}

// ---------------------------------------------------------------- yardımcılar

fn istemci() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(UA)
        .connect_timeout(BAGLANTI_ZAMAN_ASIMI)
        .read_timeout(OKUMA_ZAMAN_ASIMI)
        .build()
        .map_err(|e| format!("http istemcisi kurulamadı: {e}"))
}

fn dosya_ozeti(yol: &Path) -> std::io::Result<String> {
    let mut f = std::fs::File::open(yol)?;
    let mut h = Sha256::new();
    let mut tampon = vec![0u8; 64 * 1024];
    loop {
        let n = f.read(&mut tampon)?;
        if n == 0 {
            break;
        }
        h.update(&tampon[..n]);
    }
    Ok(h.finalize().iter().map(|b| format!("{b:02x}")).collect())
}

fn uzunluk(yol: &Path) -> u64 {
    std::fs::metadata(yol).map(|m| m.len()).unwrap_or(0)
}

/// `Content-Range: bytes 100-199/200` → 100.
fn aralik_basi(basliklar: &reqwest::header::HeaderMap) -> Option<u64> {
    let v = basliklar.get(reqwest::header::CONTENT_RANGE)?.to_str().ok()?;
    let geri = v.trim().strip_prefix("bytes ")?;
    geri.split('-').next()?.trim().parse().ok()
}

// ---------------------------------------------------------------- kitap listesi

async fn katalog_cek(
    istemci: &reqwest::Client,
    adresler: &[&str],
    sinir: u64,
) -> Result<KatalogSonucu, String> {
    if adresler.is_empty() {
        return Err(AYARLANMADI.into());
    }
    let mut son_hata = String::new();
    for (sira, taban) in adresler.iter().enumerate() {
        match katalog_adresten(istemci, taban, sinir).await {
            Ok(body) => return Ok(KatalogSonucu { body, mirror: sira > 0 }),
            Err(e) => son_hata = e,
        }
    }
    Err(format!("Açık Kitaplığa ulaşılamadı: {son_hata}"))
}

async fn katalog_adresten(istemci: &reqwest::Client, taban: &str, sinir: u64) -> Result<String, String> {
    let url = adres_kur(taban, KATALOG_YOLU)?;
    // Ara önbellek eski listeyi verirse yeni kitaplar görünmez.
    let res = istemci
        .get(url)
        .header(reqwest::header::CACHE_CONTROL, "no-cache")
        .send()
        .await
        .map_err(|e| format!("bağlanılamadı: {e}"))?;
    if !res.status().is_success() {
        return Err(format!("liste alınamadı (HTTP {})", res.status().as_u16()));
    }
    if res.content_length().is_some_and(|n| n > sinir) {
        return Err("liste beklenenden büyük".into());
    }
    let mut govde = Vec::new();
    let mut akis = res.bytes_stream();
    while let Some(parca) = akis.next().await {
        let parca = parca.map_err(|e| format!("liste yarım geldi: {e}"))?;
        if govde.len() as u64 + parca.len() as u64 > sinir {
            return Err("liste beklenenden büyük".into());
        }
        govde.extend_from_slice(&parca);
    }
    let metin = String::from_utf8(govde).map_err(|_| "liste metin değil".to_string())?;
    // Giriş sayfası gibi JSON olmayan bir yanıt gelirse yedeğe geçilsin.
    serde_json::from_str::<serde_json::Value>(&metin).map_err(|e| format!("liste okunamadı: {e}"))?;
    Ok(metin)
}

#[tauri::command]
pub fn open_library_configured() -> bool {
    !ADRESLER.is_empty()
}

#[tauri::command]
pub async fn open_library_catalog() -> Result<KatalogSonucu, String> {
    katalog_cek(&istemci()?, ADRESLER, KATALOG_SINIRI).await
}

// ---------------------------------------------------------------- kitap indirme

enum Deneme {
    Tamam,
    Iptal,
    /// Yarım dosya bozuk çıktı ve silindi; aynı adresten baştan denenir.
    Yeniden,
    Hata(String),
}

#[derive(Default)]
struct Durum {
    received: u64,
    resumed: bool,
}

async fn indir(
    istemci: &reqwest::Client,
    adresler: &[&str],
    klasor: &Path,
    istek: &KitapIstegi,
    iptal: &AtomicBool,
    ilerleme: &mut (dyn FnMut(u64, u64) + Send),
) -> Result<IndirmeSonucu, String> {
    let parcalar = yol_parcalari(&istek.path)?;
    let h = hedef_kur(klasor, istek)?;
    let _kilit = mesgul_al(&h.id)?;
    let sonuc = |d: &Durum, already: bool, cancelled: bool| IndirmeSonucu {
        id: h.id.clone(),
        file: h.dosya.clone(),
        size: h.size,
        received: d.received,
        resumed: d.resumed,
        already,
        cancelled,
    };
    let mut durum = Durum::default();

    // Kitap zaten inmişse ağa hiç çıkılmaz.
    if uzunluk(&h.son) == h.size && dosya_ozeti(&h.son).is_ok_and(|o| o == h.sha256) {
        ilerleme(h.size, h.size);
        return Ok(sonuc(&durum, true, false));
    }
    if adresler.is_empty() {
        return Err(AYARLANMADI.into());
    }
    std::fs::create_dir_all(klasor).map_err(|e| format!("Kitap klasörü açılamadı: {e}"))?;

    let mut son_hata = String::new();
    for taban in adresler {
        let url = match adres_kur(taban, &parcalar) {
            Ok(u) => u,
            Err(e) => {
                son_hata = e;
                continue;
            }
        };
        // Yarım dosya bozuk çıkarsa aynı adresten bir kez baştan.
        for _ in 0..2 {
            if iptal.load(Ordering::Relaxed) {
                return Ok(sonuc(&durum, false, true));
            }
            match bir_adresten(istemci, &url, &h, iptal, ilerleme, &mut durum).await {
                Deneme::Tamam => return Ok(sonuc(&durum, false, false)),
                Deneme::Iptal => return Ok(sonuc(&durum, false, true)),
                Deneme::Yeniden => continue,
                Deneme::Hata(e) => {
                    son_hata = e;
                    break;
                }
            }
        }
    }
    Err(format!("Kitap indirilemedi: {son_hata}"))
}

/// Tek adresten bir deneme. Kopan bağlantıda yarım dosya kalır (yedek adres oradan sürer);
/// boyutu ya da özeti tutmayan dosya silinir.
async fn bir_adresten(
    istemci: &reqwest::Client,
    url: &reqwest::Url,
    h: &Hedef,
    iptal: &AtomicBool,
    ilerleme: &mut (dyn FnMut(u64, u64) + Send),
    durum: &mut Durum,
) -> Deneme {
    let mut var = uzunluk(&h.yarim);
    if var > h.size {
        let _ = std::fs::remove_file(&h.yarim);
        var = 0;
    }
    // Bu denemedeki dosyada önceden kalan bayt var mı: bozuksa baştan denemeye değer.
    let mut onceden = var > 0;
    let bozuk = |onceden: bool, neden: &str| {
        let _ = std::fs::remove_file(&h.yarim);
        if onceden {
            Deneme::Yeniden
        } else {
            Deneme::Hata(neden.to_string())
        }
    };

    if var < h.size {
        let mut istek = istemci.get(url.clone());
        if var > 0 {
            istek = istek.header(reqwest::header::RANGE, format!("bytes={var}-"));
        }
        let res = match istek.send().await {
            Ok(r) => r,
            Err(e) => return Deneme::Hata(format!("bağlanılamadı: {e}")),
        };
        let st = res.status();
        let ekle = if st == reqwest::StatusCode::PARTIAL_CONTENT && var > 0 {
            if aralik_basi(res.headers()) != Some(var) {
                return bozuk(true, "sunucu yanlış aralık gönderdi");
            }
            true
        } else if st == reqwest::StatusCode::RANGE_NOT_SATISFIABLE && var > 0 {
            return bozuk(true, "");
        } else if st == reqwest::StatusCode::OK {
            false
        } else {
            return Deneme::Hata(format!("dosya alınamadı (HTTP {})", st.as_u16()));
        };
        if !ekle {
            // Sunucu aralığı desteklemedi ya da yarım dosya yoktu: baştan.
            var = 0;
            onceden = false;
            if res.content_length().is_some_and(|n| n > h.size) {
                return bozuk(false, "dosya beklenenden büyük");
            }
        }
        let acilis = if ekle {
            std::fs::OpenOptions::new().append(true).open(&h.yarim)
        } else {
            std::fs::File::create(&h.yarim)
        };
        let mut f = match acilis {
            Ok(f) => f,
            Err(e) => return Deneme::Hata(format!("yarım dosya yazılamadı: {e}")),
        };
        durum.resumed |= ekle;
        ilerleme(var, h.size);
        let mut bildirilen = var;
        let mut akis = res.bytes_stream();
        while let Some(parca) = akis.next().await {
            if iptal.load(Ordering::Relaxed) {
                let _ = f.flush();
                return Deneme::Iptal;
            }
            let parca = match parca {
                Ok(p) => p,
                Err(e) => {
                    let _ = f.flush();
                    return Deneme::Hata(format!("bağlantı koptu: {e}"));
                }
            };
            if var + parca.len() as u64 > h.size {
                drop(f);
                return bozuk(onceden, "dosya beklenenden büyük");
            }
            if let Err(e) = f.write_all(&parca) {
                return Deneme::Hata(format!("yarım dosya yazılamadı: {e}"));
            }
            var += parca.len() as u64;
            durum.received += parca.len() as u64;
            if var - bildirilen >= ILERLEME_ADIMI || var == h.size {
                ilerleme(var, h.size);
                bildirilen = var;
            }
        }
        if let Err(e) = f.sync_all() {
            return Deneme::Hata(format!("yarım dosya yazılamadı: {e}"));
        }
        drop(f);
        if var < h.size {
            return Deneme::Hata("dosya eksik indi".into());
        }
    }

    match dosya_ozeti(&h.yarim) {
        Ok(o) if o == h.sha256 => {}
        Ok(_) => return bozuk(onceden, "dosyanın özeti tutmuyor"),
        Err(e) => return Deneme::Hata(format!("yarım dosya okunamadı: {e}")),
    }
    match std::fs::rename(&h.yarim, &h.son) {
        Ok(()) => Deneme::Tamam,
        Err(e) => Deneme::Hata(format!("kitap yerine taşınamadı: {e}")),
    }
}

/// Kitabı `<appData>/loomen#library/<id>.<biçim>` olarak indirir. İlerleme
/// `open-library:progress` olayıyla gelir; durdurulunca `cancelled: true` döner.
#[tauri::command]
pub async fn open_library_download(
    app: AppHandle,
    request_id: String,
    book: KitapIstegi,
) -> Result<IndirmeSonucu, String> {
    let klasor = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Uygulama klasörü bulunamadı: {e}"))?
        .join(KLASOR);
    let istemci = istemci()?;
    let iptal = register(&request_id);
    let mut bildir = |received: u64, total: u64| {
        let _ = app.emit(
            ILERLEME_OLAYI,
            IlerlemeOlayi { request_id: &request_id, received, total },
        );
    };
    let sonuc = indir(&istemci, ADRESLER, &klasor, &book, &iptal, &mut bildir).await;
    unregister(&request_id);
    sonuc
}

// ---------------------------------------------------------------- testler (ağsız)

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::BufRead;
    use std::net::{TcpListener, TcpStream};

    #[derive(Clone, Copy)]
    enum Davranis {
        /// Aralık isteğini destekler (206).
        Aralikli,
        /// Aralık başlığını yok sayar, hep tam dosya (200).
        Araliksiz,
        Hata500,
        /// Aralıklı; gövdenin ilk yarısını yollar, bekler, sonra kalanını.
        Yavas,
    }

    struct Sunucu {
        taban: String,
        /// Her istek için "yol | Range başlığı".
        kayit: Arc<Mutex<Vec<String>>>,
    }

    fn sunucu(govde: Vec<u8>, davranis: Davranis) -> Sunucu {
        let dinleyici = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = dinleyici.local_addr().unwrap().port();
        let kayit = Arc::new(Mutex::new(Vec::new()));
        let k = kayit.clone();
        std::thread::spawn(move || {
            for akis in dinleyici.incoming().flatten() {
                cevapla(akis, &govde, davranis, &k);
            }
        });
        Sunucu { taban: format!("http://127.0.0.1:{port}/kitaplik"), kayit }
    }

    fn cevapla(mut akis: TcpStream, govde: &[u8], davranis: Davranis, kayit: &Mutex<Vec<String>>) {
        let mut okuyucu = std::io::BufReader::new(akis.try_clone().unwrap());
        let mut ilk = String::new();
        if okuyucu.read_line(&mut ilk).is_err() {
            return;
        }
        let yol = ilk.split_whitespace().nth(1).unwrap_or("").to_string();
        let mut aralik = String::new();
        loop {
            let mut satir = String::new();
            if okuyucu.read_line(&mut satir).unwrap_or(0) == 0 || satir == "\r\n" {
                break;
            }
            if let Some((ad, deger)) = satir.split_once(':') {
                if ad.eq_ignore_ascii_case("range") {
                    aralik = deger.trim().to_string();
                }
            }
        }
        kayit.lock().unwrap().push(format!("{yol} | {aralik}"));
        let bas: usize = aralik
            .strip_prefix("bytes=")
            .and_then(|r| r.trim_end_matches('-').parse().ok())
            .unwrap_or(0);
        let (durum, parca, ek) = match davranis {
            Davranis::Hata500 => ("500 Internal Server Error", &govde[..0], String::new()),
            Davranis::Araliksiz => ("200 OK", govde, String::new()),
            Davranis::Aralikli | Davranis::Yavas if bas > 0 && bas < govde.len() => (
                "206 Partial Content",
                &govde[bas..],
                format!("Content-Range: bytes {bas}-{}/{}\r\n", govde.len() - 1, govde.len()),
            ),
            Davranis::Aralikli | Davranis::Yavas if bas >= govde.len() && bas > 0 => {
                ("416 Range Not Satisfiable", &govde[..0], String::new())
            }
            _ => ("200 OK", govde, String::new()),
        };
        let baslik = format!(
            "HTTP/1.1 {durum}\r\nContent-Length: {}\r\n{ek}Connection: close\r\n\r\n",
            parca.len()
        );
        let _ = akis.write_all(baslik.as_bytes());
        if matches!(davranis, Davranis::Yavas) {
            let yari = parca.len() / 2;
            let _ = akis.write_all(&parca[..yari]);
            let _ = akis.flush();
            std::thread::sleep(Duration::from_millis(300));
            let _ = akis.write_all(&parca[yari..]);
        } else {
            let _ = akis.write_all(parca);
        }
        let _ = akis.flush();
    }

    /// Kapalı bir yerel adres (bağlantı reddedilir).
    fn kapali_adres() -> String {
        let d = TcpListener::bind("127.0.0.1:0").unwrap();
        let port = d.local_addr().unwrap().port();
        drop(d);
        format!("http://127.0.0.1:{port}/kitaplik")
    }

    fn govde(tohum: u8, n: usize) -> Vec<u8> {
        (0..n).map(|i| (i as u8).wrapping_mul(31).wrapping_add(tohum)).collect()
    }

    fn ozet(b: &[u8]) -> String {
        Sha256::digest(b).iter().map(|x| format!("{x:02x}")).collect()
    }

    fn istek(g: &[u8]) -> KitapIstegi {
        KitapIstegi {
            path: "books/snapshots/s1/openiti/0256Bukhari.Sahih.epub".into(),
            size: g.len() as u64,
            sha256: ozet(g),
            format: "epub".into(),
        }
    }

    fn klasor(ad: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("loomen_open_library_{ad}_{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        d
    }

    fn calistir(
        adresler: &[&str],
        klasor: &Path,
        istek: &KitapIstegi,
        iptal: &AtomicBool,
        ilerleme: &mut (dyn FnMut(u64, u64) + Send),
    ) -> Result<IndirmeSonucu, String> {
        let c = istemci().unwrap();
        tauri::async_runtime::block_on(indir(&c, adresler, klasor, istek, iptal, ilerleme))
    }

    fn hedef(d: &Path, g: &[u8]) -> (PathBuf, PathBuf) {
        let id = &ozet(g)[..16];
        (d.join(format!("{id}.epub")), d.join(format!("{id}.epub.part")))
    }

    #[test]
    fn sabit_adreslerin_hepsi_https() {
        for a in ADRESLER {
            let url = adres_kabul(a).expect("geçerli adres");
            assert_eq!(url.scheme(), "https", "{a}");
        }
        assert!(adres_kabul("http://ornek.org/kitaplik").is_err());
        assert!(adres_kabul("ftp://ornek.org/kitaplik").is_err());
        assert!(adres_kabul("https://kim:sifre@ornek.org/").is_err());
        assert!(adres_kabul("https://ornek.org/?x=1").is_err());
        assert!(adres_kabul("https://ornek.org/kitaplik").is_ok());
    }

    #[test]
    fn uygulama_derlemesinde_http_kabul_edilmez() {
        // Test derlemesindeki http istisnası yalnız 127.0.0.1 için; başka makine yine reddedilir.
        assert!(adres_kabul("http://localhost:8080/").is_err());
        assert!(adres_kabul("http://10.0.0.1/").is_err());
    }

    #[test]
    fn yol_kacirma_reddedilir() {
        for kotu in [
            "",
            "../gizli.epub",
            "books/../../gizli.epub",
            "/etc/passwd",
            "books//x.epub",
            "books/./x.epub",
            "books\\..\\x.epub",
            "books/%2e%2e/x.epub",
            "books/x\n.epub",
            "books/",
        ] {
            assert!(yol_parcalari(kotu).is_err(), "{kotu:?} reddedilmeliydi");
        }
        assert!(yol_parcalari(&"a/".repeat(600)).is_err());
        assert_eq!(yol_parcalari("books/s1/x.epub").unwrap(), vec!["books", "s1", "x.epub"]);
    }

    #[test]
    fn adres_parcalardan_kodlanarak_kurulur() {
        let u = adres_kur("https://ornek.org/kitaplik/", &["a b", "ç?#.epub"]).unwrap();
        assert_eq!(u.as_str(), "https://ornek.org/kitaplik/a%20b/%C3%A7%3F%23.epub");
        let u = adres_kur("https://ornek.org", &["x.epub"]).unwrap();
        assert_eq!(u.as_str(), "https://ornek.org/x.epub");
    }

    #[test]
    fn hedef_adi_ozetten_uretilir() {
        let d = Path::new("/tmp/kutuphane");
        let mut i = istek(b"kitap");
        i.sha256 = i.sha256.to_ascii_uppercase();
        let h = hedef_kur(d, &i).unwrap();
        assert_eq!(h.id, ozet(b"kitap")[..16]);
        assert_eq!(h.dosya, format!("{}.epub", h.id));
        assert_eq!(h.son, d.join(&h.dosya));
        assert_eq!(h.yarim, d.join(format!("{}.part", h.dosya)));

        let mut kotu = istek(b"kitap");
        kotu.sha256 = "../../x".into();
        assert!(hedef_kur(d, &kotu).is_err());
        kotu.sha256 = "g".repeat(64);
        assert!(hedef_kur(d, &kotu).is_err());
        let mut kotu = istek(b"kitap");
        kotu.format = "exe".into();
        assert!(hedef_kur(d, &kotu).is_err());
        let mut kotu = istek(b"kitap");
        kotu.size = 0;
        assert!(hedef_kur(d, &kotu).is_err());
        kotu.size = KITAP_SINIRI + 1;
        assert!(hedef_kur(d, &kotu).is_err());
    }

    #[test]
    fn tam_indirme_yerine_tasinir() {
        let g = govde(1, 700_000);
        let s = sunucu(g.clone(), Davranis::Aralikli);
        let d = klasor("tam");
        let mut son = (0, 0);
        let r = calistir(&[s.taban.as_str()], &d, &istek(&g), &AtomicBool::new(false), &mut |a, b| son = (a, b))
            .expect("inmeli");
        let (dosya, yarim) = hedef(&d, &g);
        assert_eq!(std::fs::read(&dosya).unwrap(), g);
        assert!(!yarim.exists());
        assert_eq!(r.file, dosya.file_name().unwrap().to_str().unwrap());
        assert_eq!((r.received, r.resumed, r.already, r.cancelled), (g.len() as u64, false, false, false));
        assert_eq!(son, (g.len() as u64, g.len() as u64));
        assert_eq!(
            s.kayit.lock().unwrap().as_slice(),
            ["/kitaplik/books/snapshots/s1/openiti/0256Bukhari.Sahih.epub | "]
        );
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn ozet_tutmayan_dosya_reddedilir() {
        let g = govde(2, 50_000);
        let mut bozuk = g.clone();
        bozuk[100] ^= 0xff;
        let s = sunucu(bozuk, Davranis::Aralikli);
        let d = klasor("ozet");
        let e = calistir(&[s.taban.as_str()], &d, &istek(&g), &AtomicBool::new(false), &mut |_, _| {})
            .expect_err("reddedilmeli");
        assert!(e.contains("özeti tutmuyor"), "{e}");
        let (dosya, yarim) = hedef(&d, &g);
        assert!(!dosya.exists());
        assert!(!yarim.exists());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn boyutu_buyuk_dosya_reddedilir() {
        let g = govde(3, 50_000);
        let mut buyuk = g.clone();
        buyuk.extend_from_slice(b"fazla");
        let s = sunucu(buyuk, Davranis::Araliksiz);
        let d = klasor("buyuk");
        assert!(calistir(&[s.taban.as_str()], &d, &istek(&g), &AtomicBool::new(false), &mut |_, _| {}).is_err());
        let (dosya, yarim) = hedef(&d, &g);
        assert!(!dosya.exists());
        assert!(!yarim.exists());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn yarim_dosyadan_surer() {
        let g = govde(4, 400_000);
        let s = sunucu(g.clone(), Davranis::Aralikli);
        let d = klasor("surer");
        std::fs::create_dir_all(&d).unwrap();
        let (dosya, yarim) = hedef(&d, &g);
        std::fs::write(&yarim, &g[..150_000]).unwrap();
        let r = calistir(&[s.taban.as_str()], &d, &istek(&g), &AtomicBool::new(false), &mut |_, _| {}).unwrap();
        assert!(r.resumed);
        assert_eq!(r.received, 250_000);
        assert_eq!(std::fs::read(&dosya).unwrap(), g);
        assert!(!yarim.exists());
        assert!(s.kayit.lock().unwrap()[0].ends_with("| bytes=150000-"));
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn araligi_desteklemeyen_sunucuda_bastan_iner() {
        let g = govde(5, 300_000);
        let s = sunucu(g.clone(), Davranis::Araliksiz);
        let d = klasor("araliksiz");
        std::fs::create_dir_all(&d).unwrap();
        let (dosya, yarim) = hedef(&d, &g);
        std::fs::write(&yarim, &g[..100_000]).unwrap();
        let r = calistir(&[s.taban.as_str()], &d, &istek(&g), &AtomicBool::new(false), &mut |_, _| {}).unwrap();
        assert!(!r.resumed);
        assert_eq!(r.received, g.len() as u64);
        assert_eq!(std::fs::read(&dosya).unwrap(), g);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn bozuk_yarim_dosya_silinip_bastan_iner() {
        let g = govde(6, 200_000);
        let s = sunucu(g.clone(), Davranis::Aralikli);
        let d = klasor("bozukyarim");
        std::fs::create_dir_all(&d).unwrap();
        let (dosya, yarim) = hedef(&d, &g);
        std::fs::write(&yarim, vec![0u8; 80_000]).unwrap();
        calistir(&[s.taban.as_str()], &d, &istek(&g), &AtomicBool::new(false), &mut |_, _| {}).unwrap();
        assert_eq!(std::fs::read(&dosya).unwrap(), g);
        let kayit = s.kayit.lock().unwrap();
        assert_eq!(kayit.len(), 2);
        assert!(kayit[0].ends_with("| bytes=80000-"));
        assert!(kayit[1].ends_with("| "));
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn asil_adres_yanit_vermeyince_yedege_gecer() {
        let g = govde(7, 120_000);
        let hata = sunucu(Vec::new(), Davranis::Hata500);
        let yedek = sunucu(g.clone(), Davranis::Aralikli);
        let kapali = kapali_adres();
        let d = klasor("yedek");
        let adresler = [kapali.as_str(), hata.taban.as_str(), yedek.taban.as_str()];
        calistir(&adresler, &d, &istek(&g), &AtomicBool::new(false), &mut |_, _| {}).unwrap();
        assert_eq!(std::fs::read(hedef(&d, &g).0).unwrap(), g);
        assert_eq!(hata.kayit.lock().unwrap().len(), 1);
        assert_eq!(yedek.kayit.lock().unwrap().len(), 1);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn hicbir_adres_yanit_vermezse_hata_doner() {
        let g = govde(8, 1_000);
        let hata = sunucu(Vec::new(), Davranis::Hata500);
        let d = klasor("hepsihata");
        let e = calistir(&[hata.taban.as_str()], &d, &istek(&g), &AtomicBool::new(false), &mut |_, _| {})
            .expect_err("hata dönmeli");
        assert!(e.contains("HTTP 500"), "{e}");
        assert!(!hedef(&d, &g).0.exists());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn durdurunca_yarim_dosya_kalir_ve_sonra_surer() {
        let g = govde(9, 600_000);
        let s = sunucu(g.clone(), Davranis::Yavas);
        let d = klasor("durdur");
        let iptal = AtomicBool::new(false);
        let r = calistir(&[s.taban.as_str()], &d, &istek(&g), &iptal, &mut |a, _| {
            if a > 0 {
                iptal.store(true, Ordering::Relaxed);
            }
        })
        .unwrap();
        assert!(r.cancelled);
        let (dosya, yarim) = hedef(&d, &g);
        assert!(!dosya.exists());
        let kalan = uzunluk(&yarim);
        assert!(kalan > 0 && kalan < g.len() as u64, "yarım dosya {kalan}");

        let r = calistir(&[s.taban.as_str()], &d, &istek(&g), &AtomicBool::new(false), &mut |_, _| {}).unwrap();
        assert!(r.resumed && !r.cancelled);
        assert_eq!(r.received, g.len() as u64 - kalan);
        assert_eq!(std::fs::read(&dosya).unwrap(), g);
        assert!(!yarim.exists());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn inmis_kitap_icin_aga_cikilmaz() {
        let g = govde(10, 5_000);
        let d = klasor("inmis");
        std::fs::create_dir_all(&d).unwrap();
        let (dosya, _) = hedef(&d, &g);
        // Adres listesi boş: ağa çıkmaya kalksa hata verirdi.
        let e = calistir(&[], &d, &istek(&g), &AtomicBool::new(false), &mut |_, _| {}).expect_err("adres yok");
        assert_eq!(e, AYARLANMADI);
        std::fs::write(&dosya, &g).unwrap();
        let r = calistir(&[], &d, &istek(&g), &AtomicBool::new(false), &mut |_, _| {}).unwrap();
        assert!(r.already);
        assert_eq!(r.received, 0);
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn ayni_kitap_ayni_anda_iki_kez_inmez() {
        let g = govde(11, 5_000);
        let d = klasor("mesgul");
        let _kilit = mesgul_al(&ozet(&g)[..16]).unwrap();
        let e = calistir(&["https://ornek.org"], &d, &istek(&g), &AtomicBool::new(false), &mut |_, _| {})
            .expect_err("meşgul");
        assert!(e.contains("zaten iniyor"), "{e}");
    }

    #[test]
    fn durdurma_kaydi_bayragi_kaldirir() {
        let bayrak = register("ol-test-1");
        open_library_cancel("ol-test-1".into());
        assert!(bayrak.load(Ordering::Relaxed));
        open_library_cancel("bilinmeyen".into());
        unregister("ol-test-1");
        assert!(registry().lock().unwrap().get("ol-test-1").is_none());
    }

    fn katalog(adresler: &[&str], sinir: u64) -> Result<KatalogSonucu, String> {
        let c = istemci().unwrap();
        tauri::async_runtime::block_on(katalog_cek(&c, adresler, sinir))
    }

    #[test]
    fn katalog_asil_adresten_gelir() {
        let s = sunucu(br#"{"version":1,"books":[]}"#.to_vec(), Davranis::Aralikli);
        let k = katalog(&[s.taban.as_str()], KATALOG_SINIRI).unwrap();
        assert_eq!(k.body, r#"{"version":1,"books":[]}"#);
        assert!(!k.mirror);
        assert_eq!(s.kayit.lock().unwrap()[0], format!("/kitaplik/{} | ", KATALOG_YOLU.join("/")));
    }

    #[test]
    fn katalog_json_olmayan_yanitta_yedege_gecer() {
        let giris = sunucu(b"<html>giris</html>".to_vec(), Davranis::Aralikli);
        let yedek = sunucu(br#"{"version":1}"#.to_vec(), Davranis::Aralikli);
        let kapali = kapali_adres();
        let k = katalog(&[kapali.as_str(), giris.taban.as_str(), yedek.taban.as_str()], KATALOG_SINIRI).unwrap();
        assert!(k.mirror);
        assert_eq!(k.body, r#"{"version":1}"#);
    }

    #[test]
    fn katalog_boyut_siniri_asilmaz() {
        let s = sunucu(br#"{"version":1,"books":[1,2,3]}"#.to_vec(), Davranis::Aralikli);
        assert!(katalog(&[s.taban.as_str()], 10).is_err());
    }

    #[test]
    fn katalog_adres_yoksa_aga_cikmaz() {
        assert_eq!(katalog(&[], KATALOG_SINIRI).unwrap_err(), AYARLANMADI);
    }
}
