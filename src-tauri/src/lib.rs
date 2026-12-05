// Modüller:
//  - github      : OAuth device flow + repo yönetimi (reqwest) — tüm platformlar
//  - github_api  : GitHub REST (Git Data API) senkronu (reqwest) — tüm platformlar (mobil dahil)
//  - github_git  : git2/libgit2 senkron — YALNIZ masaüstü (openssl mobilde derlenmez)
//  - google      : Google Takvim OAuth + API
//  - ai          : AI asistanı (LLM sağlayıcı köprüsü + anahtar deposu) — opsiyonel modül
//  - surum       : loomen.org sürüm dosyası (mobil güncelleme uyarısı)
//  - open_library: Açık Kitaplık listesi ve kitap indirme — YALNIZ masaüstü (mobil sonraki kart)
mod ai;
mod github;
mod github_api;
#[cfg(desktop)]
mod github_git;
mod google;
mod secrets;
mod sync_merge;
mod updater;
#[cfg(target_os = "macos")]
mod macos_bookmark;
mod surum;
#[cfg(desktop)]
mod open_library;

use tauri_plugin_fs::FsExt;

/// Kasa klasörünü fs eklentisinin çalışma zamanı kapsamına alır.
///
/// Statik kapsam (capabilities/default.json) yalnız `$HOME` ve `$APPDATA` altını kapsar;
/// kullanıcı kasayı harici disk gibi başka bir yere koyduğunda ya da macOS kum havuzunda
/// `$HOME` konteynere işaret ettiğinde okuma/yazma "forbidden path" ile reddedilir.
/// Bu yüzden kasa yolu seçildiği ve yer imi çözüldüğü anda kapsama eklenir.
fn allow_vault(app: &tauri::AppHandle, path: &str) -> Result<(), String> {
    if path.is_empty() {
        return Ok(());
    }
    let yol = dogrula_kasa_yolu(path)?;
    let kapsam = app.fs_scope();
    kapsam
        .allow_directory(&yol, true)
        .map_err(|e| format!("kasa kapsama alınamadı: {e}"))?;
    // Kapsam eşleşmesi metin üzerinden yapılır. canonicalize sembolik bağları çözer
    // (macOS'ta /tmp → /private/tmp) ve Windows'ta yolun başına `\\?\` ekler; arayüz ise
    // dosyaları ham yoldan okur ve "forbidden path" alırdı. Doğrulama çözülmüş hedefte
    // yapıldı, `..` da reddedildi — ham yol aynı yere çıkıyor, onu da kapsama alıyoruz.
    if std::path::Path::new(path) != yol {
        kapsam
            .allow_directory(path, true)
            .map_err(|e| format!("kasa kapsama alınamadı: {e}"))?;
    }
    Ok(())
}

/// Kapsama alınacak yolu doğrular.
///
/// Uygulamanın kendi komutları Tauri v2'de ACL ile sınırlanmıyor: webview'deki
/// herhangi bir betik `invoke("vault_allow", { path: "/" })` diyerek statik
/// kapsamı tamamen kaldırabilirdi. `csp: null` olduğu için not içeriğinden
/// gelen bir betik gerçek bir ihtimal. Bu yüzden yol burada elenir:
///
/// - göreli yol ve `..` yok (gerçek konum belirsiz kalmasın),
/// - gerçekten var olan bir KLASÖR olmalı (canonicalize),
/// - kök ve ev klasörünün kendisi reddedilir (tüm diski açmak demek).
fn dogrula_kasa_yolu(path: &str) -> Result<std::path::PathBuf, String> {
    let ham = std::path::Path::new(path);
    if !ham.is_absolute() {
        return Err("Kasa yolu tam yol olmalı".into());
    }
    if ham.components().any(|c| c == std::path::Component::ParentDir) {
        return Err("Kasa yolunda `..` olamaz".into());
    }
    let yol = ham
        .canonicalize()
        .map_err(|e| format!("Kasa klasörü bulunamadı: {e}"))?;
    if !yol.is_dir() {
        return Err("Kasa yolu bir klasör olmalı".into());
    }
    if yol.parent().is_none() {
        return Err("Kök klasör kasa olarak açılamaz".into());
    }
    if let Some(ev) = dirs_ev() {
        if yol == ev {
            return Err("Ev klasörünün tamamı kasa olarak açılamaz".into());
        }
    }
    Ok(yol)
}

/// Ev klasörü (ortam değişkeninden; yeni bağımlılık eklemeden).
fn dirs_ev() -> Option<std::path::PathBuf> {
    let ham = std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE"))?;
    std::path::PathBuf::from(ham).canonicalize().ok()
}

/// Kayıtlı kasa yolunu fs kapsamına alır — macOS dışı platformlarda (yer imi yok) açılışta
/// ve kasa değiştirildiğinde arayüz bunu çağırır.
#[tauri::command]
fn vault_allow(app: tauri::AppHandle, path: String) -> Result<(), String> {
    allow_vault(&app, &path)
}

/// Kasa açılamadığında klasörün gerçekten yerinde olup olmadığı (LOM-24).
///
/// Windows, silinmiş ya da adı değişmiş klasör için de "forbidden path" döndürüyor; arayüz
/// bunu izin sorunu sanıp "izin düşmüş olabilir" diyordu. Açma hatasından bağımsız bakılır:
/// - "missing": yol yok ya da klasör değil,
/// - "present": klasör yerinde,
/// - "unknown": göreli yol ya da bakılamadı (ör. izin yok) — arayüz ilk sebebi korur.
fn kasa_yolu_durumu(path: &str) -> &'static str {
    let yol = std::path::Path::new(path);
    if path.is_empty() || !yol.is_absolute() {
        return "unknown";
    }
    match std::fs::metadata(yol) {
        Ok(m) if m.is_dir() => "present",
        Ok(_) => "missing",
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => "missing",
        Err(_) => "unknown",
    }
}

#[tauri::command]
fn vault_path_state(path: String) -> &'static str {
    kasa_yolu_durumu(&path)
}

/// Frontend'in platforma göre davranması için (mobilde yerel kasa + API sync).
#[tauri::command]
fn app_is_mobile() -> bool {
    cfg!(mobile)
}

/// Hedef platform ("ios" | "android" | "macos" | "windows" | "linux") — Google mobil OAuth'ta
/// platforma özel client id seçmek için.
#[tauri::command]
fn app_platform() -> String {
    if cfg!(target_os = "ios") {
        "ios".into()
    } else if cfg!(target_os = "android") {
        "android".into()
    } else if cfg!(target_os = "macos") {
        "macos".into()
    } else if cfg!(target_os = "windows") {
        "windows".into()
    } else {
        "linux".into()
    }
}


/// Uygulama macOS kum havuzunda (sandbox) mı çalışıyor?
///
/// Mac App Store sürümünde true döner. Sandbox'ta kullanıcı klasör seçicisiz de kasa
/// oluşturabilmelidir (uygulamanın kendi konteyneri) — arayüz bu bilgiye göre seçenek sunar.
#[tauri::command]
fn app_is_sandboxed() -> bool {
    #[cfg(target_os = "macos")]
    {
        std::env::var_os("APP_SANDBOX_CONTAINER_ID").is_some()
    }
    #[cfg(not(target_os = "macos"))]
    {
        false
    }
}

/// Kasa klasörü için security-scoped bookmark üretir (macOS sandbox / App Store).
/// Diğer platformlarda sandbox yoktur; boş döner ve çağıran taraf yok sayar.
#[tauri::command]
fn bookmark_create(app: tauri::AppHandle, path: String) -> Result<String, String> {
    // Kasa az önce seçildi: hangi platform olursa olsun kapsama al.
    allow_vault(&app, &path)?;
    #[cfg(target_os = "macos")]
    {
        macos_bookmark::bookmark_create(path)
    }
    #[cfg(not(target_os = "macos"))]
    {
        Ok(String::new())
    }
}

/// Bookmark'ı çözer ve klasöre erişimi başlatır (macOS sandbox).
#[tauri::command]
fn bookmark_resolve(app: tauri::AppHandle, data: String) -> Result<serde_json::Value, String> {
    #[cfg(target_os = "macos")]
    {
        let r = macos_bookmark::bookmark_resolve(data)?;
        // Yer imi erişimi açtı; fs eklentisinin kapsamı ayrı bir katman, onu da aç.
        allow_vault(&app, &r.path)?;
        Ok(serde_json::json!({ "path": r.path, "stale": r.stale }))
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, data);
        Err("unsupported-platform".into())
    }
}

/// Klasöre erişimi bırakır — çağrılmazsa çekirdek kaynağı sızar (macOS sandbox).
#[tauri::command]
fn bookmark_release(path: String) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        macos_bookmark::bookmark_release(path)
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = path;
        Ok(())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_deep_link::init());

    // Uygulama içi güncelleme: yalnız masaüstü + `updater` özelliği (App Store derlemesinde yok).
    #[cfg(all(desktop, feature = "updater"))]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());

    // Masaüstü: git2 tabanlı git_sync dahil hepsi.
    #[cfg(desktop)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        app_is_mobile,
        app_platform,
        app_is_sandboxed,
        vault_allow,
        vault_path_state,
        bookmark_create,
        bookmark_resolve,
        bookmark_release,
        github::github_device_start,
        github::github_device_poll,
        github::github_user,
        github::github_list_repos,
        github::github_create_repo,
        github_api::github_api_sync,
        github_git::git_sync,
        google::google_login,
        google::google_refresh,
        google::google_userinfo,
        google::google_list_calendars,
        google::google_list_events,
        google::google_upsert_event,
        google::google_delete_event,
        google::google_auth_url,
        google::google_exchange,
        google::google_refresh_pkce,
        ai::keys::ai_key_set,
        ai::keys::ai_key_delete,
        ai::keys::ai_key_has,
        secrets::secret_set,
        secrets::secret_get,
        secrets::secret_delete,
        ai::llm::ai_chat_stream,
        ai::llm::ai_chat_cancel,
        ai::llm::ai_provider_test,
        ai::stt::ai_transcribe,
        ai::ocr::ai_ocr_image,
        updater::app_update_supported,
        updater::update_check,
        updater::update_install,
        surum::surum_kontrol,
        open_library::open_library_configured,
        open_library::open_library_catalog,
        open_library::open_library_download,
        open_library::open_library_cancel,
    ]);

    // Mobil: git_sync YOK (git2 derlenmez); senkron github_api ile.
    #[cfg(mobile)]
    let builder = builder.invoke_handler(tauri::generate_handler![
        app_is_mobile,
        app_platform,
        app_is_sandboxed,
        vault_allow,
        vault_path_state,
        bookmark_create,
        bookmark_resolve,
        bookmark_release,
        github::github_device_start,
        github::github_device_poll,
        github::github_user,
        github::github_list_repos,
        github::github_create_repo,
        github_api::github_api_sync,
        google::google_login,
        google::google_refresh,
        google::google_userinfo,
        google::google_list_calendars,
        google::google_list_events,
        google::google_upsert_event,
        google::google_delete_event,
        google::google_auth_url,
        google::google_exchange,
        google::google_refresh_pkce,
        ai::keys::ai_key_set,
        ai::keys::ai_key_delete,
        ai::keys::ai_key_has,
        secrets::secret_set,
        secrets::secret_get,
        secrets::secret_delete,
        ai::llm::ai_chat_stream,
        ai::llm::ai_chat_cancel,
        ai::llm::ai_provider_test,
        ai::stt::ai_transcribe,
        ai::ocr::ai_ocr_image,
        updater::app_update_supported,
        surum::surum_kontrol,
    ]);

    // macOS: yerel menü çubuğu. KRİTİK — sistem "Start Dictation" (sesli yazma) ve
    // "Emoji & Symbols" öğelerini otomatik olarak DÜZEN (Edit) menüsüne ekler. Uygulamanın
    // Edit menüsü yoksa dikte klavye kısayolu hiç aktifleşmez (metin alanı odakta olsa bile).
    #[cfg(target_os = "macos")]
    let builder = builder.setup(|app| {
        use tauri::menu::{MenuBuilder, SubmenuBuilder};

        let app_menu = SubmenuBuilder::new(app, "Loomen")
            .about(None)
            .separator()
            .hide()
            .separator()
            .quit()
            .build()?;

        let edit_menu = SubmenuBuilder::new(app, "Edit")
            .undo()
            .redo()
            .separator()
            .cut()
            .copy()
            .paste()
            .select_all()
            .build()?;

        let menu = MenuBuilder::new(app).items(&[&app_menu, &edit_menu]).build()?;
        app.set_menu(menu)?;
        Ok(())
    });

    // Kapanışta security-scoped erişimleri bırak. Bırakılmazsa çekirdek kaynağı sızar
    // (bkz macos_bookmark modül belgesi).
    #[cfg(target_os = "macos")]
    let builder = builder.on_window_event(|_window, event| {
        if matches!(event, tauri::WindowEvent::Destroyed) {
            macos_bookmark::release_all();
        }
    });

    // Panik yerine okunur hata + çıkış kodu: çökme raporu yerine anlaşılır bir mesaj.
    if let Err(e) = builder.run(tauri::generate_context!()) {
        eprintln!("Loomen başlatılamadı: {e}");
        std::process::exit(1);
    }
}

/// Kasa yolu kilidinin testleri: `vault_allow` ACL ile sınırlanmaz, kilit gevşerse
/// dosya kapsamı sessizce tüm diske açılır.
#[cfg(test)]
mod tests {
    use super::{dirs_ev, dogrula_kasa_yolu, kasa_yolu_durumu};

    #[test]
    fn goreli_yol_reddedilir() {
        assert!(dogrula_kasa_yolu("kasa").is_err());
        assert!(dogrula_kasa_yolu("./kasa").is_err());
    }

    #[test]
    fn ust_klasor_reddedilir() {
        let d = std::env::temp_dir().join("loomen_kasa_testi_ust");
        std::fs::create_dir_all(&d).unwrap();
        let yol = format!("{}/../..", d.display());
        assert!(dogrula_kasa_yolu(&yol).is_err());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn kok_ve_ev_klasoru_reddedilir() {
        let kok = if cfg!(windows) { "C:\\" } else { "/" };
        assert!(dogrula_kasa_yolu(kok).is_err());
        let ev = dirs_ev().expect("ev klasörü");
        assert!(dogrula_kasa_yolu(ev.to_str().unwrap()).is_err());
    }

    #[test]
    fn olmayan_yol_ve_dosya_reddedilir() {
        let yok = std::env::temp_dir().join("loomen_kesinlikle_olmayan_kasa");
        assert!(dogrula_kasa_yolu(yok.to_str().unwrap()).is_err());
        let f = std::env::temp_dir().join("loomen_kasa_testi.txt");
        std::fs::write(&f, b"x").unwrap();
        assert!(dogrula_kasa_yolu(f.to_str().unwrap()).is_err());
        let _ = std::fs::remove_file(&f);
    }

    #[test]
    fn gercek_klasor_kabul_edilir() {
        let d = std::env::temp_dir().join("loomen_kasa_testi_klasor");
        std::fs::create_dir_all(&d).unwrap();
        let yol = dogrula_kasa_yolu(d.to_str().unwrap()).expect("kabul edilmeli");
        assert_eq!(yol, std::fs::canonicalize(&d).unwrap());
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn durum_olmayan_klasor_missing() {
        let yok = std::env::temp_dir().join("loomen_kesinlikle_olmayan_kasa_durum");
        assert_eq!(kasa_yolu_durumu(yok.to_str().unwrap()), "missing");
        let f = std::env::temp_dir().join("loomen_kasa_durum_testi.txt");
        std::fs::write(&f, b"x").unwrap();
        assert_eq!(kasa_yolu_durumu(f.to_str().unwrap()), "missing");
        let _ = std::fs::remove_file(&f);
    }

    #[test]
    fn durum_var_olan_klasor_present() {
        let d = std::env::temp_dir().join("loomen_kasa_durum_klasor");
        std::fs::create_dir_all(&d).unwrap();
        assert_eq!(kasa_yolu_durumu(d.to_str().unwrap()), "present");
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn durum_goreli_ya_da_bos_yol_unknown() {
        assert_eq!(kasa_yolu_durumu(""), "unknown");
        assert_eq!(kasa_yolu_durumu("kasa"), "unknown");
    }
}
