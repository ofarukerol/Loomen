import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppStore, ACCENTS, pullPomoFromVault } from "./store/useAppStore";
import { applyDir } from "./i18n";
import { shouldRefreshGcal } from "./core/gcalWindow";
import { useIsMobile } from "./hooks/useIsMobile";
import { Ribbon } from "./components/Ribbon";
import { TopBar } from "./components/TopBar";
import { LeftPanel } from "./components/LeftPanel";
import { RightPanel } from "./components/RightPanel";
import { MobileBar } from "./components/MobileBar";
import { MobileTopBar } from "./components/MobileTopBar";
import { WriteErrorBar } from "./components/WriteErrorBar";
import { VaultOpenErrorBar } from "./components/VaultOpenErrorBar";
import { SyncStaleBar } from "./components/SyncStaleBar";
import { UpdateBanner } from "./components/UpdateBanner";
import { MobileUpdateBanner } from "./components/MobileUpdateBanner";
import { MobileDrawer, MobileTabsSheet } from "./components/MobileDrawer";
import { PlannerScreen } from "./screens/Planner/PlannerScreen";
import { EditorScreen } from "./screens/Editor/EditorScreen";
import { GraphScreen } from "./screens/Graph/GraphScreen";
import { ReportsScreen } from "./screens/Reports/ReportsScreen";
import { DrawScreen } from "./screens/Draw/DrawScreen";
import { NewTabScreen } from "./screens/NewTab/NewTabScreen";
import { SettingsScreen } from "./screens/Settings/SettingsScreen";
import { HelpScreen } from "./screens/Help/HelpScreen";
import { AssistantScreen } from "./screens/Assistant/AssistantScreen";
import { ReviewScreen } from "./screens/Review/ReviewScreen";
import { HabitsScreen } from "./screens/Habits/HabitsScreen";
import { ModulesScreen } from "./screens/Modules/ModulesScreen";
import { LibraryScreen } from "./screens/Library/LibraryScreen";
import { ReaderScreen } from "./screens/Library/ReaderScreen";
import { TaskDetail } from "./screens/Planner/TaskDetail";
import { GitHubDeviceModal } from "./screens/Settings/GitHubSync";
import { SharePickDialog } from "./screens/Library/SharePickDialog";
import { useShareIntake } from "./hooks/useShareIntake";
import { useAutoSync } from "./hooks/useAutoSync";

export default function App() {
  const { i18n } = useTranslation();
  const theme = useAppStore((s) => s.theme);
  const screen = useAppStore((s) => s.screen);
  const lang = useAppStore((s) => s.lang);
  const accent = useAppStore((s) => s.accent);
  const leftCollapsed = useAppStore((s) => s.leftCollapsed);
  const rightCollapsed = useAppStore((s) => s.rightCollapsed);
  const leftWidth = useAppStore((s) => s.leftWidth);
  const activeNote = useAppStore((s) => s.activeNote);
  const activeDraw = useAppStore((s) => s.activeDraw);
  const setScreen = useAppStore((s) => s.setScreen);
  const selectedTask = useAppStore((s) => s.selectedTask);
  const selectTask = useAppStore((s) => s.selectTask);
  const modalLayers = useAppStore((s) => s.modalLayers);
  const platformMobile = useAppStore((s) => s.platformMobile);
  const habitDetailId = useAppStore((s) => s.habitDetailId);
  const habitOpenDetail = useAppStore((s) => s.habitOpenDetail);
  const moduleDetailId = useAppStore((s) => s.moduleDetailId);
  const moduleOpenDetail = useAppStore((s) => s.moduleOpenDetail);
  const libraryCloseReader = useAppStore((s) => s.libraryCloseReader);

  // Mobil (dar ekran / iOS-Android): sol/sağ panel + üst sekme şeridi yerine alt bar + drawer.
  // Gerçek mobil platform her zaman mobil sayılır (tablet/yatay ekranda genişlik eşiği tutmaz).
  const isMobile = useIsMobile() || platformMobile;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tabsOpen, setTabsOpen] = useState(false);
  const [focusSearch, setFocusSearch] = useState(false);

  const bootstrap = useAppStore((s) => s.bootstrap);
  const newNote = useAppStore((s) => s.newNote);
  const newTab = useAppStore((s) => s.newTab);
  const gcalAutoSync = useAppStore((s) => s.gcalAutoSync);
  // Özellik kartı kapalıysa otomatik eşitleme kurulmaz; bağlantı yerinde kalır (LOM-82).
  const gcalOn = useAppStore((s) => s.features.calendar);
  const gcalTokens = useAppStore((s) => s.gcalTokens);
  const gcalSync = useAppStore((s) => s.gcalSync);
  const gcalConnected = !!gcalTokens;
  const gcalPull = useAppStore((s) => s.gcalPull);
  const pomoRunning = useAppStore((s) => s.pomoRunning);
  const tickPomo = useAppStore((s) => s.tickPomo);
  const pomoBreakRunning = useAppStore((s) => s.pomoBreakRunning);
  const tickBreak = useAppStore((s) => s.tickBreak);
  const reloadVault = useAppStore((s) => s.reloadVault);

  // İlk açılışta kasayı yükle (sample veya kayıtlı Tauri kasası).
  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Paylaş menüsünden / Kısayol'dan gelen alıntı (LOM-96): kasa açılınca kitabın notuna düşer.
  useShareIntake();

  // Pomodoro sayacı — App seviyesinde sürer; hangi ekranda olursak olalım durmaz
  // (önceden PomodoroCard'daydı, planner'dan çıkınca kart unmount olup sayaç duruyordu).
  useEffect(() => {
    if (!pomoRunning) return;
    const id = setInterval(() => tickPomo(), 1000);
    return () => clearInterval(id);
  }, [pomoRunning, tickPomo]);

  // Mola sayacı — odaktan bağımsız sürer (başlatılınca).
  useEffect(() => {
    if (!pomoBreakRunning) return;
    const id = setInterval(() => tickBreak(), 1000);
    return () => clearInterval(id);
  }, [pomoBreakRunning, tickBreak]);

  // Pencereye dönünce sayacı hemen tazele: arka planda setInterval kısılır, uykuda hiç
  // ateşlemez. Kalan süre bitiş anından hesaplandığı için tek tick doğru değeri yakalar.
  useEffect(() => {
    const catchUp = () => {
      if (document.visibilityState !== "visible") return;
      if (useAppStore.getState().pomoRunning) tickPomo();
      if (useAppStore.getState().pomoBreakRunning) tickBreak();
    };
    document.addEventListener("visibilitychange", catchUp);
    window.addEventListener("focus", catchUp);
    return () => {
      document.removeEventListener("visibilitychange", catchUp);
      window.removeEventListener("focus", catchUp);
    };
  }, [tickPomo, tickBreak]);

  // Pomodoro kasa eşitlemesi: aktif.json / oturumlar.jsonl'ı ~8 sn'de bir ve pencereye dönünce yokla
  // (başka cihaz — Kokpit ya da öteki Loomen — sayacı başlattıysa aynısı burada görünür).
  useEffect(() => {
    const pull = () => {
      if (document.visibilityState === "visible") void pullPomoFromVault();
    };
    pull();
    const id = setInterval(pull, 8000);
    document.addEventListener("visibilitychange", pull);
    window.addEventListener("focus", pull);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", pull);
      window.removeEventListener("focus", pull);
    };
  }, []);

  // Gün değişimi: "bugün / geciken" kovaları ve sayaçlar yükleme anındaki tarihe göre
  // hesaplanır. Uygulama gece yarısını açık geçirirse (ya da uykudan ertesi gün dönerse)
  // dünün gününü göstermeye devam ederdi — tarih değişince yeniden hesapla.
  useEffect(() => {
    let day = new Date().toDateString();
    const check = () => {
      const now = new Date().toDateString();
      if (now === day) return;
      day = now;
      void reloadVault();
    };
    const id = setInterval(check, 60 * 1000);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [reloadVault]);

  // GitHub otomatik senkronu: açılışta, öne gelince ve açıkken 3 dk'da bir (LOM-105).
  useAutoSync();

  // Google Takvim otomatik senkron: bağlıyken açılışta hemen bir kez, sonra her 5 dk push/pull.
  useEffect(() => {
    if (!gcalOn || !gcalAutoSync || !gcalTokens) return;
    void gcalSync();
    const id = setInterval(() => void gcalSync(), 5 * 60 * 1000);
    return () => clearInterval(id);
  }, [gcalOn, gcalAutoSync, gcalTokens, gcalSync]);

  useEffect(() => {
    if (!gcalOn || !gcalConnected) return;
    void gcalPull();
    const id = setInterval(() => void gcalPull(), 5 * 60 * 1000);
    const onForeground = () => {
      if (document.visibilityState !== "visible") return;
      if (shouldRefreshGcal(useAppStore.getState().gcalLastPullAt, Date.now())) void gcalPull();
    };
    document.addEventListener("visibilitychange", onForeground);
    window.addEventListener("focus", onForeground);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onForeground);
      window.removeEventListener("focus", onForeground);
    };
  }, [gcalOn, gcalConnected, gcalPull]);

  // Dil değişince i18next + <html dir> güncelle (RTL).
  useEffect(() => {
    i18n.changeLanguage(lang);
    applyDir(lang);
  }, [lang, i18n]);

  // Tema ve vurgu rengini <html> üzerine de yaz.
  //
  // Çöp kutusu penceresi ve Explorer bağlam menüsü createPortal ile document.body'ye çiziliyor
  // (mobilde çekmecenin `transform`'una sıkışmasınlar diye). Gövde `.lo-app`'in ALTINDA olmadığı
  // için oradaki `data-theme` ve vurgu değişkenleri bu parçalara MİRAS KALMIYOR: koyu temada
  // beyaz zeminli pencere/menü çıkıyordu. Kökte tanımlanınca gövdeye çizilen her şey doğru
  // temayı ve seçili vurgu rengini alır. `.lo-app` üzerindeki tanım bilerek duruyor (aynı değer).
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    if (accent === ACCENTS[0]) {
      root.style.removeProperty("--accent");
      root.style.removeProperty("--accent-soft");
    } else {
      root.style.setProperty("--accent", accent);
      root.style.setProperty("--accent-soft", accent + "22");
    }
  }, [theme, accent]);

  // Klavye kısayolları: ⌘N yeni not, ⌘O dosyaya git (arama).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      const k = e.key.toLowerCase();
      if (k === "n") {
        e.preventDefault();
        void newNote();
      } else if (k === "o") {
        e.preventDefault();
        newTab();
        setTimeout(() => document.querySelector<HTMLInputElement>(".lo-search input")?.focus(), 50);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newNote, newTab]);

  // Mobilde gezinince (ekran/aktif not değişince) drawer ve sekme sheet'i otomatik kapan.
  useEffect(() => {
    setDrawerOpen(false);
    setTabsOpen(false);
  }, [screen, activeNote, activeDraw]);

  // Sanal klavye yüksekliğini CSS'e taşı (--kb).
  // iOS'ta klavye açılınca GÖRÜNEN alan küçülür ama düzenin viewport'u aynı kalır: alt çubuk,
  // görev detayındaki kaydet satırı ve editörün alt kısmı klavyenin ALTINDA kalıyordu.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const apply = () => {
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty("--kb", `${Math.round(kb)}px`);
    };
    apply();
    vv.addEventListener("resize", apply);
    vv.addEventListener("scroll", apply);
    return () => {
      vv.removeEventListener("resize", apply);
      vv.removeEventListener("scroll", apply);
      document.documentElement.style.setProperty("--kb", "0px");
    };
  }, []);

  /**
   * Android geri tuşu.
   *
   * WebView'da geri, geçmişte kayıt yoksa uygulamayı KAPATIR — kullanıcı çekmeceyi kapatmak
   * isterken uygulamadan çıkıyordu. Yöntem: kapatılabilir her katman (açık ekran, görev
   * penceresi, çekmece, sekme listesi, açık pencereler) için geçmişe bir kayıt itilir; geri
   * basılınca en üstteki katman kapatılır. Kayıt kalmayınca geri tuşu uygulamadan çıkar —
   * Android'in beklediği davranış budur.
   *
   * Pencereler (çöp kutusu, GitHub bağlan) durumlarını kendi içlerinde tuttuğu için
   * `useModalLayer` ile store'daki sayaca kaydoluyor; en üstte oldukları için listenin
   * SONUNA eklenirler. Kapatma yolu Escape: her pencere zaten Escape'i dinliyor.
   */
  const closers: (() => void)[] = [];
  if (screen !== "planner") closers.push(() => setScreen("planner"));
  // Alışkanlık ayrıntısı ekranın üstünde bir katman: geri önce listeye döner.
  if (screen === "habits" && habitDetailId) closers.push(() => habitOpenDetail(null));
  // Modül detayı (LOM-112): geri tuşu önce listeye döner.
  if (screen === "modules" && moduleDetailId) closers.push(() => moduleOpenDetail(null));
  // Okuyucu da bir katman: geri kitabın açıldığı ekrana (raf ya da not) döner (LOM-83).
  if (screen === "reader") closers.push(() => libraryCloseReader());
  if (selectedTask) closers.push(() => selectTask(null));
  if (drawerOpen) closers.push(() => setDrawerOpen(false));
  if (tabsOpen) closers.push(() => setTabsOpen(false));
  for (let i = 0; i < modalLayers; i++) {
    closers.push(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })));
  }
  const closersRef = useRef(closers);
  closersRef.current = closers;
  const depthRef = useRef(0);
  const ignorePops = useRef(0); // programatik history.go ile beklenen popstate sayısı
  // Geçmiş yönetimi yalnız mobilde: masaüstünde donanım geri tuşu yok, davranış değişmesin.
  const mobileRef = useRef(isMobile);
  mobileRef.current = isMobile;

  useEffect(() => {
    const onPop = () => {
      if (!mobileRef.current) return;
      if (ignorePops.current > 0) {
        ignorePops.current--;
        return;
      }
      // Bu geri basışını bir geçmiş kaydı karşıladı.
      depthRef.current = Math.max(0, depthRef.current - 1);
      // Açık pencereler listenin sonunda; ayrı bir ele alma gerekmiyor — her katmanın kendi
      // geçmiş kaydı var, en üstteki kapanır.
      const list = closersRef.current;
      list[list.length - 1]?.();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Geçmiş kayıtlarının sayısını açık katman sayısıyla eşitle (masaüstünde daima 0).
  const layerCount = isMobile ? closers.length : 0;
  useEffect(() => {
    const have = depthRef.current;
    if (layerCount > have) {
      for (let i = have; i < layerCount; i++) window.history.pushState({ lo: i + 1 }, "");
    } else if (layerCount < have) {
      // Katman uygulama içinden kapandı (geri tuşuyla değil): fazla kayıtları sessizce geri al.
      // Tek bir history.go() kaç kayıt geriye giderse gitsin TEK popstate üretir — sayaç 1 artar.
      ignorePops.current += 1;
      window.history.go(layerCount - have);
    }
    depthRef.current = layerCount;
  }, [layerCount]);

  const explorerEligible = ["planner", "editor", "graph", "reports", "draw", "newtab", "assistant", "library"].includes(screen);
  const showExplorer = explorerEligible && !leftCollapsed;
  const rightEligible = ["planner", "editor", "graph", "draw"].includes(screen);
  const showRight = rightEligible && !rightCollapsed;

  // Vurgu rengini kök seviyede override et (varsayılan dışı seçilirse).
  // --left-w (LOM-80): açık sol panelin kayıtlı genişliği; sağ panelin dar pencere formülü
  // orta sütuna yer bırakmak için bunu düşer. Panel kapalıysa ya da mobilde 0.
  const appVars = {
    ...(accent === ACCENTS[0] ? {} : { "--accent": accent, "--accent-soft": accent + "22" }),
    "--left-w": !isMobile && showExplorer ? `${leftWidth}px` : "0px",
  } as React.CSSProperties;

  return (
    <div className={"lo-app" + (isMobile ? " is-mobile" : "")} data-theme={theme} style={appVars}>
      {/* Masaüstü sol menü — mobilde gizli (yerine alt bar + drawer). */}
      {!isMobile && <Ribbon />}
      {!isMobile && showExplorer && <LeftPanel />}
      {/* Ana sütun: sekme çubuğu (masaüstü) + ekran */}
      <div className="lo-maincol">
        {!isMobile && <TopBar />}
        {isMobile && (
          <MobileTopBar
            onMenu={() => {
              setFocusSearch(false);
              setDrawerOpen(true);
            }}
          />
        )}
        {/* Kasaya yazılamıyor uyarısı: her ekranda, tek şerit (LOM-20). */}
        <WriteErrorBar />
        {/* Kasa açılamadı uyarısı: pencere yerine tek şerit (LOM-23). */}
        <VaultOpenErrorBar />
        {/* Senkron uzun süredir olmadı / yapılamıyor uyarısı (LOM-105). */}
        <SyncStaleBar />
        {/* Yeni sürüm şeridi: yalnız masaüstü; App Store/mobil derlemede güncelleme yok (LOM-31). */}
        <UpdateBanner enabled={!platformMobile} />
        <div className="lo-main">
          {screen === "planner" && <PlannerScreen />}
          {screen === "editor" && <EditorScreen />}
          {screen === "graph" && <GraphScreen />}
          {screen === "draw" && <DrawScreen />}
          {screen === "newtab" && <NewTabScreen />}
          {screen === "reports" && <ReportsScreen />}
          {screen === "settings" && <SettingsScreen />}
          {screen === "help" && <HelpScreen />}
          {screen === "assistant" && <AssistantScreen />}
          {screen === "review" && <ReviewScreen />}
          {screen === "habits" && <HabitsScreen />}
          {screen === "modules" && <ModulesScreen />}
          {screen === "library" && <LibraryScreen />}
          {screen === "reader" && <ReaderScreen />}
        </div>
      </div>
      {!isMobile && showRight && <RightPanel />}

      {/* Mobil: alt toolbar + sol drawer + sekme sheet */}
      {isMobile && (
        <>
          <MobileBar
            onSearch={() => {
              setFocusSearch(true);
              setDrawerOpen(true);
            }}
            onTabs={() => setTabsOpen(true)}
            onMenu={() => {
              setFocusSearch(false);
              setDrawerOpen(true);
            }}
          />
          {/* Mağazada yeni sürüm: alt çubuğun üstünde küçük şerit (LOM-32). isMobile değil
              platformMobile — dar masaüstü penceresinde çıkmasın. Geri tuşu katmanına girmez. */}
          {platformMobile && <MobileUpdateBanner />}
          <MobileDrawer open={drawerOpen} focusSearch={focusSearch} onClose={() => setDrawerOpen(false)} />
          <MobileTabsSheet open={tabsOpen} onClose={() => setTabsOpen(false)} />
        </>
      )}

      {/* Görev detay modalı — global */}
      <TaskDetail />
      {/* GitHub bağlan (device flow) modalı — global */}
      <GitHubDeviceModal />
      {/* Paylaşılan alıntının kitabını seçtiren pencere (LOM-96) — global */}
      <SharePickDialog />
    </div>
  );
}
