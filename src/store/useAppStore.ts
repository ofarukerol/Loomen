import { useEffect } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getVaultBase, withVaultBase } from "../core/sync/vaultBase";
import i18n from "../i18n";
import type { TaskGroup, Task } from "../data/sampleVault";
import type { ParsedTask, VaultBackend, VaultNote } from "../core/vault/types";
import { isExpired, type TrashEntry } from "../core/vault/trash";
import { createInFlight } from "../core/vault/inFlight";
import {
  createSampleBackend,
  createTauriBackend,
  isTauri,
  pickVaultFolder,
  loadVaultData,
  todayISO,
  todayDailyPath,
  dailyPathFor,
  watchVaultRoot,
  ensureDailyNote,
  ensureTemplates,
  renderDailyTemplate,
  migrateDailyContent,
  templatePathFor,
  TEMPLATES_DIR,
  DRAW_DIR,
  AUDIO_DIR,
  DAILY_DIR,
  TODO_HEADING,
} from "../core/vault";
import { addDaysISO, localISO, isoToLocalDate, dailyDateOfPath } from "../core/vault/dayNav";
import { migrateMobileVaults, rebaseMobileVaultPath, joinPath } from "../core/vault/mobileVaultPath";
import { rewriteWikiLinks } from "../core/markdown/links";
import { AUTO_NAME_BASE, autoNameTarget, freeName, isAutoName } from "../core/markdown/autoTitle";
import { reconcileDraft, conflictCopyPath, conflictStamp } from "../core/vault/draftSync";
import {
  classifyWriteError,
  errorDetail,
  messageKeyFor,
  recordWriteError,
  type WriteErrorKind,
  type WriteErrorState,
} from "../core/vault/writeError";
import {
  classifyOpenError,
  openErrorDetail,
  decideRepick,
  shouldRunQueuedRetry,
  vaultLabel,
  recordOpenError,
  refineOpenErrorCode,
  type VaultOpenError,
} from "../core/vault/openError";
import {
  groupTasks,
  focusCounts,
  taskSortVal,
  taskOrderKey,
  orderForNewTask,
} from "../core/vault/grouping";
import { parseTasks, parseTaskLine } from "../core/markdown/taskParser";
import { playChime } from "../core/sound";
import {
  createBookmark,
  resolveBookmark,
  releaseBookmark,
  appIsSandboxed,
  allowVaultPath,
  vaultPathState,
} from "../core/bookmark";
import { gh, appIsMobile, appPlatform, type DeviceStart, type GhUser, type GhRepo } from "../core/github";
import {
  gcal,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  mobileClientId,
  localTimeZone,
  taskToEventPayload,
  type GoogleTokens,
  type GUser,
  type GCalendar,
  type GEvent,
} from "../core/google";
import { secretSet, secretGet, secretDelete, encodeGoogle, decodeGoogle, type SecretName } from "../core/secrets";
import { hasGcalEventScope, isGcalAuthError, gcalStatusAfterPull, gcalSyncStatus, shouldSkipOrphanDelete } from "../core/gcalSyncState";
import { gcalEventTasks, gcalEventIdOf, isGcalTaskFile, patchDescriptionItem } from "../core/gcalItems";
import { gcalPullWindow, gcalTaskEvents, type GcalMonth } from "../core/gcalWindow";
import { chatStream, cancelChat, testProvider, aiKeys } from "../core/ai/llm";
import { newProviderId, DEFAULT_MODEL, type AiProvider, type AiMessage, type ProviderKind } from "../core/ai/types";
import { retrieve, resetIndex, isExcluded } from "../core/ai/retrieve";
import { libraryPromptContext } from "../core/ai/library";
import { ocrImage, OcrEmptyError } from "../core/ai/ocr";
import { buildContext, buildSystemPrompt } from "../core/ai/context";
import { transcribe } from "../core/ai/stt";
import { splitProposals, appendText, uniquePath, type ProposalState } from "../core/ai/proposal";
import { toggleTaskInContent, buildTaskLine, insertTaskUnderHeading, applyTaskPatch, taskLineMatches, setTaskChildren, getSubtasks, getTaskNotes, rescheduleTasksInContent, type TaskPatch } from "../core/markdown/taskParser";
import { planRescheduleBatches } from "../core/vault/planDay";
import { noteDateOf, planDate } from "../core/vault/planDate";
import { clampRightWidth, RIGHT_PANEL_DEFAULT } from "../core/layout/rightPanel";
import { clampLeftWidth, LEFT_PANEL_DEFAULT } from "../core/layout/leftPanel";
import {
  DEFAULT_SIDE_CARD_ORDER,
  moveSideCard,
  normalizeSideCardOrder,
  type SideCardId,
} from "../core/layout/sideCards";
import { DEFAULT_FEATURES, normalizeFeatures, type FeatureFlags, type FeatureId } from "../core/settings/features";
import {
  normalizeModulesInstalled,
  normalizeModulesView,
  type ModulesInstalled,
  type ModulesView,
} from "../core/settings/modules";
import {
  DEFAULT_SETTINGS as SRS_DEFAULTS,
  PRESETS as SRS_PRESETS,
  appendLog,
  apply as srsApply,
  avgSeconds,
  balanceDays,
  buildQueue,
  decodeList,
  dropListStates,
  futureLoad,
  isoDay,
  isListFile,
  listIdOf,
  listNewCaps,
  listPath,
  loadLists,
  loadLog,
  loadStates,
  migratePath,
  removeList,
  saveList,
  readSettings,
  rebuildSrs,
  resolveSettingsRead,
  saveSettings,
  saveStates,
  schedule as srsSchedule,
  spreadBacklog,
  twinId,
  type DayCount,
  type ListVault,
  type Grade,
  type QueueItem,
  type ReviewList,
  type SrsCard,
  type SrsLog,
  type SrsSettings,
  type SrsState,
} from "../core/srs";
import {
  dayKey as habitDayKey,
  editHabit as habitEditFields,
  isFinished as habitIsFinished,
  isHistoryFilter,
  isSealed as habitIsSealed,
  loadHabits,
  newHabit,
  newRound as habitNextRound,
  quitHabit,
  removeHabit,
  restart as habitRestartRound,
  saveHabit,
  setExcused as habitSetExcused,
  toggleDay as habitToggle,
  type Habit,
  type HabitHistoryFilter,
  type HabitVault,
  type NewHabitInput,
  type EditHabitInput,
  applyReading as habitApplyReading,
  dwellFinish as readingDwellFinish,
  dwellStep as readingDwellStep,
  settleNewUnit as readingSettleNewUnit,
  normalizeReadingLog,
  pageUnit as readingPageUnit,
  type Dwell as ReadingDwell,
  type ReadingLog,
  type SettledUnit as ReadingSettled,
} from "../core/habit";
import {
  LARGE_BOOK_BYTES,
  addHighlight as bookAddHighlight,
  applyKindleBook,
  applyMeta as bookApplyMeta,
  baseName as bookBaseName,
  bookFileName,
  bookIdFromHash,
  bookNoteTemplate,
  coverFileName,
  addInkStroke,
  clearInkPage,
  inkForPage,
  restoreInkPage,
  inkImagePath,
  insertInkBlock,
  inkBlockState,
  newInkStrokeId,
  removeInkBlock,
  undoInkStroke,
  createMemoryBookFiles,
  createTauriBookFiles,
  detectFormat,
  freeNotePath,
  groupClippings,
  hasBookFile,
  kindleBookHash,
  parseClippings,
  applyKoreaderBook,
  koreaderBookHash,
  parseKoreaderFile,
  applyKoboBook,
  koboBookHash,
  parseKoboDatabase,
  blockState,
  insertHighlightBlock,
  isShelfFilter,
  loadBooks,
  locateBookNote,
  markOpened as bookMarkOpened,
  newBook,
  newerPosition,
  newHighlightId,
  normalizeReaderPrefs,
  parseBookLink,
  positionOfAnchor,
  removeBook,
  removeHighlight as bookRemoveHighlight,
  removeHighlightBlock,
  saveBook,
  setPosition as bookSetPosition,
  setStatus as bookSetStatus,
  sha256Hex,
  addHighlightRow,
  bookListId,
  newBookReviewList,
  shouldKeepPendingPosition,
  updateHighlight as bookUpdateHighlight,
  updateHighlightBlock,
  applySharedQuote,
  matchBooks,
  parseSharedText,
  parseShareUrl,
  sharedBookHash,
  findSharedDuplicate,
  applyPhotoQuote,
  cleanOcrText,
  paperBookHash,
  type Book,
  type BookFileStore,
  type BookPosition,
  type BookStatus,
  type Highlight,
  type HighlightPatch,
  type InkPoint,
  type InkStroke,
  type LibraryVault,
  type NewHighlightInput,
  type NoteLabels,
  type ParsedShare,
  type ReaderPrefs,
  type ShelfFilter,
} from "../core/library";
import {
  adoptPatch, dailyFocusCounts, deviceName, hasNearTwin, importLocalHistory, mergeHistory, mergeSessions,
  preserveTask, sessionId, shouldAdopt, timerSignature, toActive, type LocalTimer, type PomoSession,
} from "../core/pomodoro/pomoSync";
import { appendSessions, readActive, readSessions, writeActive } from "../core/pomodoro/pomoVaultIO";
import { findKindleClippings, readClippingsText } from "../core/library/kindleDevice";
import {
  clockFinish as readClockFinish,
  clockStep as readClockStep,
  normalizeStats as normalizeReadingStats,
  pruneStats as pruneReadingStats,
  statsAdd as readingStatsAdd,
  type ReadClock,
  type ReadingStats,
} from "../core/library/stats";
import { findKoboDatabase, readKoboDatabase } from "../core/library/koboDevice";
import type { BookMeta, ReaderTarget } from "../screens/Library/readerTypes";

/**
 * Paylaş menüsünden gelen, kitabı henüz seçilmemiş alıntı (LOM-96). `candidates` seçim
 * penceresinde sunulacak kitaplar (birden çok eşleşme varsa yalnız onlar, yoksa bütün raf);
 * `canCreate` başlık tanındıysa "Yeni kayıt" seçeneği.
 */
export interface PendingShare {
  parsed: ParsedShare;
  candidates: string[];
  canCreate: boolean;
}

export type Theme = "light" | "dark";
export type Screen = "planner" | "editor" | "graph" | "reports" | "settings" | "draw" | "newtab" | "help" | "assistant" | "review" | "habits" | "library" | "reader" | "modules";
export type PlannerLayout = "timeline" | "board";
export type Lang = "tr" | "en" | "ar";
export type EditorTab = "daily" | "proje" | "fikirler";

/** Ayarlardan seçilebilen vurgu renkleri (bkz docs 08 §2). */
export const ACCENTS = ["#C2603A", "#2E8B7F", "#6C5CE0", "#A4261F"] as const;

export interface EditorSettings {
  livePreview: boolean;
  lineNumbers: boolean;
  spellCheck: boolean;
  /** LOM-90: not içeriği orta sütunun tamamını kullanır (760/680 px sınırı kalkar). */
  fullWidth: boolean;
}

/** Kaynak not adını editör sekmesine eşler (statik editör — vault entegrasyonu sonraki adım). */
export function noteToTab(source: string): EditorTab {
  if (source === "Proje X") return "proje";
  if (source === "Fikirler") return "fikirler";
  return "daily";
}

export interface PomodoroSettings {
  focusMin: number;
  shortBreak: number;
  longBreak: number;
  rounds: number;
}

/** Bir kasa: yerel klasör + özel ad + (opsiyonel) bağlı git reposu. Çoklu kasa için. */
export interface VaultEntry {
  path: string;
  /** Kullanıcının verdiği görünen ad (yoksa klasör adı kullanılır). */
  name?: string;
  repo: GhRepo | null;
  /**
   * macOS security-scoped bookmark (base64). Sandbox'ta (Mac App Store) kullanıcının
   * seçtiği klasöre erişim yalnızca o oturum için verilir; kalıcı erişim bu anahtarla
   * geri alınır. Sandbox dışı derlemelerde ve diğer platformlarda kullanılmaz.
   */
  bookmark?: string;
  /** Mobil API senkronunda bu kasanın son başarılı senkron commit'i (LOM-114; kasa başına). */
  baseSha?: string | null;
  /** `baseSha`nın ait olduğu depo (owner/repo); depo değişince temel yok sayılır. */
  baseRepo?: string | null;
}

/** Bir kasanın açık sekme durumu (kasa değişince geri yüklenir). */
export interface VaultTabs {
  openTabs: string[];
  pinnedTabs: string[];
  activeNote: string | null;
  activeDraw: string | null;
}

export type PomoPhase = "work" | "short" | "long";

export interface FocusCounts {
  yapilacak: number;
  geciken: number;
  planlanmamis: number;
}

interface AppState {
  theme: Theme;
  screen: Screen;
  layout: PlannerLayout;
  lang: Lang;
  editorTab: EditorTab;
  accent: string;
  editorSettings: EditorSettings;
  /** Günlük not için seçili şablonun adı (Şablonlar/<ad>.md). */
  dailyTemplate: string;
  quickText: string;
  selectedDay: number;

  // Panel görünürlüğü + odak genişletme
  leftCollapsed: boolean;
  rightCollapsed: boolean;
  /** Masaüstü sağ blok genişliği (px, LOM-63); 300-560 arası (LOM-80), kalıcı. */
  rightWidth: number;
  /** Masaüstü sol panel (gezgin) genişliği (px, LOM-80); 200-480 arası, kalıcı. */
  leftWidth: number;
  /** Sağ blok kart sırası (LOM-72); Ayarlar'dan değişir, kalıcı. */
  sideCardOrder: SideCardId[];
  /** Ayarlar üstündeki özellik kartları (LOM-82): Yedekleme, Takvim, Alışkanlık açık mı; kalıcı.
   *  Tekrar `srsSettings.enabled`, Asistan `aiEnabled` olarak ayrıca tutulur. */
  features: FeatureFlags;
  /** Modüller sayfası görünümü (LOM-112): ızgara / liste; kalıcı. */
  modulesView: ModulesView;
  /** Bir kez kurulan ya da elle açılıp kapatılan modüller (LOM-112); kalıcı. */
  modulesInstalled: ModulesInstalled;
  /** Modüller sayfasında açık detay (LOM-112); kalıcı değil. */
  moduleDetailId: FeatureId | null;
  focusExpanded: boolean;

  // Vault
  vaultPath: string | null; // null = tarayıcı/sample modu
  notes: VaultNote[];
  trash: TrashEntry[];
  groups: TaskGroup[];
  /** Planlanmamış (tarihsiz, açık) görevler — Bugüne Odaklan panelinde gösterilir. */
  unplannedTasks: Task[];
  counts: FocusCounts;
  parsedTasks: ParsedTask[];
  noteContents: Record<string, string>;
  /** Manuel görev sırası: "dosya::açıklama" → sıra değeri (sürükle-bırak, kalıcı). */
  taskOrder: Record<string, number>;

  // Editör
  openTabs: string[]; // açık not/çizim yolları (sekmeler)
  pinnedTabs: string[]; // sabitlenmiş sekme yolları
  activeNote: string | null; // aktif not yolu
  editing: boolean;
  draft: string;
  /** Taslağın AİT OLDUĞU not yolu. saveNote yalnızca draftPath === activeNote ise yazar —
   *  böylece bir notun taslağı asla başka bir dosyaya yazılamaz (veri bütünlüğü güvencesi). */
  draftPath: string | null;
  /**
   * Taslak DIŞARIDAN tazelendiğinde artar (dış dosya değişikliği, görev işaretleme).
   * CodeMirror dış `value` değişikliklerini almaz — yalnız `key` değişince yeniden kurulur;
   * bu sayaç key'e katılır, yoksa tazelenen içerik editörde görünmez ve sonraki tuş vuruşu
   * CM'in eski metnini geri yazıp dış değişikliği siler.
   */
  draftEpoch: number;
  /**
   * Açık not dışarıda değişti ama taslakta yazılmamış değişiklik var (LOM-5).
   * Bu sürerken otomatik kayıt YAZMAZ; iki sürüm de korunur, kullanıcı seçer.
   * Yalnız `path === draftPath` iken geçerlidir.
   */
  draftConflict: { path: string; disk: string } | null;
  /** Otomatik kayıt kasaya yazamıyor (LOM-20): pencere yerine tek sabit şerit gösterilir.
   *  İlk başarılı yazmada temizlenir; kalıcı değildir. */
  writeError: WriteErrorState | null;
  /** Kasa açılamadı (LOM-23): pencere yerine tek şerit. Kasa açılınca temizlenir; kalıcı değildir. */
  vaultOpenError: VaultOpenError | null;
  /** Yeniden deneme sürüyor (şerit düğmesi kilitlenir). */
  vaultRetrying: boolean;
  backlinksCollapsed: boolean;
  /** "Geçmiş yıllarda bugün" bloğu kapalı mı (LOM-52). */
  onThisDayCollapsed: boolean;

  // Görev detay paneli (seçili görev id'si "file:line")
  selectedTask: string | null;

  /**
   * Açık pencere (modal) sayısı — Android geri tuşunun katman sayımı için (bkz App.tsx).
   *
   * Pencerelerin bir kısmı açık olup olmadığını KENDİ İÇİNDE tutuyor (çöp kutusu) ya da
   * document.body'ye çiziliyor; dışarıdan görülmüyorlar. Geri tuşu yalnız saydığı katmanlar
   * için geçmişe kayıt ittiğinden, sayılmayan bir pencere açıkken geri basmak pencereyi
   * kapatmak yerine UYGULAMADAN ÇIKARIR. Pencereler `useModalLayer` ile buraya kaydolur.
   */
  modalLayers: number;

  // Aktif Excalidraw çizimi (yol)
  activeDraw: string | null;

  // Favoriler (sabitlenmiş not/çizim yolları)
  favorites: string[];

  // GitHub senkronizasyonu
  ghToken: string | null;
  ghUser: GhUser | null;
  ghRepo: GhRepo | null;
  ghDevice: DeviceStart | null; // aktif device-flow (bağlan modalı)
  ghSyncing: boolean;
  ghLastSync: string | null; // ISO
  ghStatus: string | null; // son durum/hata mesajı
  ghLastAttempt: number | null; // son senkron denemesinin başı (ms, kalıcı değil; LOM-105)
  ghSyncFailed: boolean; // son deneme hata verdi (kalıcı değil; uyarı şeridi için)
  ghAutoSync: boolean;

  // Platform: mobil mi (Rust cfg(mobile))? Bootstrap'te belirlenir. Mobilde kasa = app-data + GitHub API senkron.
  platformMobile: boolean;
  platformOs: string; // "ios" | "android" | "macos" | "windows" | "linux" — Google mobil client seçimi
  /** macOS sandbox (Mac App Store sürümü) — kasa oluşturma seçeneklerini belirler. */
  platformSandboxed: boolean;

  // Google Takvim entegrasyonu (OAuth Loopback+PKCE, çift yönlü)
  gcalTokens: GoogleTokens | null;
  gcalExpiresAt: number | null; // epoch ms — access token son geçerlilik
  gcalUser: GUser | null;
  gcalCalendarId: string | null; // seçili takvim (varsayılan "primary")
  gcalCalendarName: string | null;
  gcalConnecting: boolean; // tarayıcı onayı sürüyor
  gcalSyncing: boolean;
  gcalLastSync: string | null; // ISO
  gcalStatus: string | null; // son durum/hata mesajı
  gcalAutoSync: boolean;
  gcalLastPullAt: number | null;
  gcalEvents: GEvent[]; // pull edilen etkinlikler (kalıcı değil)
  /**
   * Etkinlik açıklamalarındaki `[ ]` maddeleri — sanal görevler (kalıcı değil). Listede
   * kasa görevleriyle birlikte gösterilir ama parsedTasks'a KARIŞMAZ: push listesine girmez.
   */
  gcalTasks: ParsedTask[];
  /** vaultPath → { taskKey → Google event id } — push eşlemesi (cihaz-yerel). */
  gcalMap: Record<string, Record<string, string>>;

  // AI asistanı — opsiyonel modül, varsayılan KAPALI.
  // Kapalıyken hiçbir AI kodu ağa çıkmaz. API anahtarları burada TUTULMAZ; yalnızca
  // Rust tarafındaki anahtar zincirinde durur (bkz. src-tauri/src/ai/keys.rs).
  aiEnabled: boolean;
  aiProviders: AiProvider[];
  aiActiveProviderId: string | null;
  /** AI'ın hiç okumayacağı klasörler (kasa köküne göre). */
  aiExcluded: string[];
  /** Modele gönderilen ham bağlam cevapla birlikte saklansın mı (şeffaflık). */
  aiShowContext: boolean;
  /** Asistan not önerisi yapabilsin mi? Öneri tek başına hiçbir şey yazmaz — onay şarttır. */
  aiCanWrite: boolean;
  /** Ses metne çevrilince soru kendiliğinden gönderilsin mi (kapalıyken kutuda bekler). */
  aiVoiceAutoSend: boolean;
  /** Ses çevrilirken true — mikrofon düğmesi bekleme gösterir. */
  aiTranscribing: boolean;
  /** Sohbet oturumluktur — kalıcı değil; kullanıcı isterse cevabı nota kaydeder. */
  aiMessages: AiMessage[];
  aiBusy: boolean;
  /** Süren akışın kimliği — iptal için. */
  aiRequestId: string | null;

  // Tekrar (aralıklı tekrar) — tüm kalıcı veri kasadaki Tekrar/ klasöründe durur,
  // localStorage'da DEĞİL: cihazlar arası senkron olsun diye.
  srsLoaded: boolean;
  srsSettings: SrsSettings;
  /** Tekrar ayar dosyasının okunma durumu (LOM-71). `ready` olmadan ayar gösterilmez ve yazılmaz:
   *  okunmamış ya da okunamayan dosya varsayılanla ezilmesin. */
  srsSettingsStatus: "loading" | "ready" | "error";
  /** Okuma hatasının teknik ayrıntısı ("Ayrıntılar" altında gösterilir). */
  srsSettingsError: string | null;
  /** Kart kimliği → kalıcı durum. */
  srsStates: Record<string, SrsState>;
  /** ISO gün → o gün yapılan iş (tavanlar buradan hesaplanır). */
  srsDaily: Record<string, DayCount>;
  /** Notlardan ve tekrar listelerinden çıkarılmış kartlar — her yüklemede yeniden üretilir. */
  srsCards: SrsCard[];
  /** Tekrar listeleri (LOM-65) — kasadaki Tekrar/Listeler/<id>.txt dosyaları. */
  srsLists: ReviewList[];
  /** Ölçülen ortalama cevap süresi (saniye) — süre bütçesi bundan hesaplanır. */
  srsSecPerCard: number;
  /** Süren oturumun kuyruğu. */
  srsQueue: QueueItem[];
  srsIndex: number;
  /** Cevap açıldı mı. */
  srsShow: boolean;
  /** Bu oturumda cevaplanan kart sayısı. */
  srsAnswered: number;
  /** Kart ne zaman gösterildi (süre ölçümü için, epoch ms). */
  srsShownAt: number;
  /** Seçili deste (null = tüm kasa). */
  srsDeck: string | null;
  /** Tekrar sayfasında açık liste ayrıntısı (LOM-66); null = liste/not bölümleri. */
  srsOpenListId: string | null;

  // Alışkanlıklar (LOM-55) — veri kasadaki Alışkanlık/<id>.json dosyalarında durur, localStorage'a
  // yalnız Geçmiş süzgeci girer (bkz partialize).
  /** Bütün turlar (aktif ve bitmiş), oluşturulma sırasıyla. */
  habits: Habit[];
  habitsLoaded: boolean;
  /** Okunamayan dosyaların adları — ekranda sade bir uyarı satırı; üstlerine asla yazılmaz. */
  habitBroken: string[];
  /** Ayrıntısı açık tur (null = liste). */
  habitDetailId: string | null;
  habitHistoryFilter: HabitHistoryFilter;
  /** Planner'daki "Bugünün alışkanlıkları" kartı daraltılmış mı (LOM-62). */
  habitTodayCollapsed: boolean;

  // Kütüphane (LOM-83) — kayıtlar kasadaki Kütüphane/<id>.json dosyalarında, kitap dosyaları
  // uygulama klasöründe. localStorage'a yalnız raf süzgeci ve okuyucu tercihleri girer.
  books: Book[];
  booksLoaded: boolean;
  /** Okunamayan kayıt dosyaları — üstlerine yazılmaz. */
  libraryBroken: string[];
  libraryFilter: ShelfFilter;
  /** İçe aktarma sürüyor. */
  libraryBusy: boolean;
  /** Kitap kimliği → kapak resminin geçici adresi (blob URL). */
  libraryCovers: Record<string, string>;
  /**
   * Açık Kitaplık (LOM-103): Keşfet sekmesi ve kitaplık için ağ. Kapalıyken hiçbir kitaplık komutu
   * çağrılmaz; açıkken de yalnız kullanıcı düğmeye basınca ağa çıkılır. Cihaz ayarı, varsayılan açık.
   */
  openLibraryOn: boolean;
  /** Bağlı Kindle'daki çizim dosyasının yolu (LOM-84); bağlı değilse null. */
  kindleDevicePath: string | null;
  /** Bağlı Kobo'daki veritabanının yolu (LOM-95); bağlı değilse null. */
  koboDevicePath: string | null;
  /** Kitabı seçilmeyi bekleyen paylaşılan alıntı (LOM-96); null = pencere kapalı. */
  pendingShare: PendingShare | null;
  /** Okuyucuda açık kitap. */
  readerBookId: string | null;
  /** Okuyucuya atlama isteği (bağlantı, çizim listesi). */
  readerTarget: ReaderTarget | null;
  /** Okuyucu kapanınca dönülecek ekran. */
  readerReturn: Screen;
  readerPrefs: ReaderPrefs;
  /** Okuma alışkanlığı (LOM-93): bugün bu cihazda okundu sayılan sayfalar. Cihaza özel, kasaya yazılmaz. */
  readingLog: ReadingLog;
  /**
   * Okuma istatistiği (LOM-87): gün → kitap → [sayfa, aktif saniye]. Cihaza özel, kasaya yazılmaz;
   * gece yarısı sıfırlanmaz, 400 günden eskisi budanır.
   */
  readingStats: ReadingStats;

  // Pomodoro
  pomo: PomodoroSettings;
  /** Pomodoro başlayınca/bitince ses çal. */
  pomoSound: boolean;
  pomoRemaining: number;
  pomoRunning: boolean;
  /**
   * Çalışan odak seansının BİTİŞ anı (epoch ms) — sayaç buradan hesaplanır, tick sayarak
   * değil. setInterval arka planda/uyku sonrasında kısılır ya da hiç ateşlemez; saniye
   * sayan bir sayaç 25 dakikayı 40 dakikada bitirirdi. Duraklatılmışken null.
   */
  pomoEndsAt: number | null;
  pomoPhase: PomoPhase;
  pomoCompleted: number; // mevcut turda tamamlanan odak seansı (0..rounds)
  pomoHistory: Record<string, number>; // ISO tarih → tamamlanan odak seansı (rapor için, kalıcı)
  // Mola — odak bitince teklif edilen ayrı (ufak) sayaç. Otomatik başlamaz; es geçilebilir.
  pomoBreakActive: boolean; // mola gösteriliyor mu (odak bitti, yeni odak başlamadı)
  pomoBreakRunning: boolean; // mola sayacı çalışıyor mu
  pomoBreakRemaining: number; // mola kalan saniye
  pomoBreakEndsAt: number | null; // mola bitiş anı (epoch ms) — odakla aynı mantık
  pomoBreakLong: boolean; // uzun mola mı (tur seti bitti)

  // UI aksiyonları
  toggleTheme: () => void;
  setTheme: (t: Theme) => void;
  setScreen: (s: Screen) => void;
  setLayout: (l: PlannerLayout) => void;
  setLang: (l: Lang) => void;
  setEditorTab: (t: EditorTab) => void;
  openNote: (nameOrPath: string, edit?: boolean) => void; // edit varsayılan true (canlı düzenleme)
  setActiveTab: (path: string) => Promise<void>;
  togglePin: (path: string) => void;
  closeTab: (path: string) => Promise<void>;
  newTab: () => void;
  setDraft: (text: string) => void;
  toggleEditing: () => void;
  toggleBacklinks: () => void;
  toggleOnThisDay: () => void;
  saveNote: () => Promise<void>;
  /** Bekleyen taslağı hemen diske yaz (editör kapanırken / not değişirken çağrılır). */
  /** Bekleyen taslağı yazar. `false` = yazılamadı (çağıran devam etmemeli).
   *  `quiet`: hata penceresi gösterilmez; çağıran kendisi sorar (pencere kapanışı, LOM-18). */
  flushDraft: (opts?: { quiet?: boolean }) => Promise<boolean>;
  /** Dış değişiklik çakışmasını çöz: "mine" taslağı yazar, "disk" dıştakini açar,
   *  "both" dıştakini açar ve taslağı ayrı bir kopya not olarak saklar. */
  resolveDraftConflict: (choice: "mine" | "disk" | "both") => Promise<void>;
  setAccent: (hex: string) => void;
  toggleEditorSetting: (key: keyof EditorSettings) => void;
  toggleArabic: () => void;
  toggleLeft: () => void;
  toggleRight: () => void;
  setRightWidth: (w: number) => void;
  resetRightWidth: () => void;
  setLeftWidth: (w: number) => void;
  resetLeftWidth: () => void;
  setSideCardOrder: (order: SideCardId[]) => void;
  moveSideCard: (id: SideCardId, dir: -1 | 1) => void;
  resetSideCardOrder: () => void;
  /** Özellik kartının düğmesi (LOM-82). Kapatmak veri/bağlantı silmez. */
  setFeatureOn: (id: FeatureId, on: boolean) => void;
  /** Modüller sayfası görünümü (LOM-112). */
  setModulesView: (v: ModulesView) => void;
  /** Modül detayını aç/kapat (LOM-112); id verilince Modüller ekranına geçer. */
  moduleOpenDetail: (id: FeatureId | null) => void;
  /** Kur (LOM-112): modülü kurulu sayar ve açar. Tekrar ayarı okunmadıysa bir şey yapmaz. */
  installModule: (id: FeatureId) => void;
  setFocusExpanded: (v: boolean) => void;
  goToDayNote: () => Promise<void>;
  goToDate: (date: Date) => Promise<void>;
  /** Günlük notta ±N gün gez (açık sekmenin notunu değiştirir). Hızlı basışlar birleşir. */
  stepDay: (delta: number) => Promise<void>;
  /** Açık sekmenin notunu verilen günün günlük notuyla değiştir ("Bugün" hapı). */
  replaceWithDay: (date: Date) => Promise<void>;
  createTodayNote: () => Promise<void>;
  todayNotePath: () => string;
  setQuick: (v: string) => void;
  selectDay: (n: number) => void;
  togglePomo: () => void;
  resetPomo: () => void;
  tickPomo: () => void;
  tickBreak: () => void;
  toggleBreak: () => void;
  skipBreak: () => void;
  setPomo: (patch: Partial<PomodoroSettings>) => void;
  setPomoSound: (on: boolean) => void;

  // Çoklu kasa
  vaults: VaultEntry[];
  /** Kasa yolu → o kasanın açık sekmeleri. Kasa değişince sekmeler buradan değişir. */
  tabsByVault: Record<string, VaultTabs>;
  addVault: () => Promise<void>;
  /** Mobil: klasör seçici yok — app-data altında adla yeni kasa oluştur ve geç. */
  addMobileVault: (name: string) => Promise<void>;
  switchVault: (path: string) => Promise<void>;
  removeVault: (path: string) => Promise<void>;
  setVaultRepo: (path: string, repo: GhRepo | null) => void;
  renameVault: (path: string, name: string) => void;
  /** presetPath verilirse klasör seçici açılmaz (onarım yolu seçimi kendisi yapar). */
  changeVaultPath: (path: string, presetPath?: string) => Promise<void>;
  createRepoForVault: (path: string, name: string, priv_: boolean) => Promise<GhRepo | null>;

  // Vault aksiyonları (dosyaya yazar)
  bootstrap: () => Promise<void>;
  openVault: () => Promise<void>;
  /** `guard` verilirse sıra gelince bir kez sorulur; false dönerse kasa değiştirilmeden çıkılır (LOM-26). */
  reopenVault: (path: string, guard?: () => boolean | Promise<boolean>) => Promise<void>;
  reloadVault: () => Promise<void>;
  newNote: (folder?: string) => Promise<void>;
  newFolder: () => Promise<void>;
  newDraw: () => Promise<void>;
  newTemplate: () => Promise<void>;
  setDailyTemplate: (name: string) => void;
  /** Çizimi diske yaz. `path` verilmezse aktif çizime yazar (bkz. DrawScreen — gecikmeli
   *  kayıt ateşlerken aktif çizim DEĞİŞMİŞ olabilir; çağıran hedefi açıkça verir). */
  saveDraw: (json: string, path?: string) => Promise<void>;
  /** Çizim kaydını 700 ms gecikmeyle sıraya al; hedef yol ŞİMDİ sabitlenir (LOM-6). */
  queueDrawSave: (path: string, json: string) => void;
  /** Bekleyen çizim kaydını hemen yaz. `false` = yazılamadı. */
  flushDraw: () => Promise<boolean>;
  /** Kayıt hatası şeridini kapat; aynı hata sürerken yeniden açılmaz. */
  dismissWriteError: () => void;
  /** Kasa açılamadı şeridini kapat. */
  dismissVaultOpenError: () => void;
  /** Açılamayan kasanın klasörünü yeniden seç (listede yoksa yeni kasa ekle). */
  repickFailedVault: () => Promise<void>;
  /** Açılamayan kasayı yeniden dener (şeritteki Yeniden dene, pencere odağa dönünce).
   *  auto=true: pencere odağı tetikledi; yalnız açık kasanın kendisi açılamadıysa denenir. */
  retryVaultOpen: (auto?: boolean) => Promise<void>;
  /** Son başarısız otomatik kaydı yeniden dene. */
  retryWrite: () => Promise<void>;
  /** Ses notu kaydını kasaya yaz (uzantı + isteğe bağlı ad ile), vault'a göre yolunu döner. */
  saveAudioNote: (bytes: Uint8Array, ext: string, baseName?: string) => Promise<string>;
  /** Bir ses notu dosyasını oku (AudioEmbedPlayer için). */
  readAudioFile: (path: string) => Promise<Uint8Array>;
  /** Ses kaydını yeniden adlandır (dosya rename + tüm notlardaki embed referansları). */
  renameAudioNote: (path: string, newBase: string) => Promise<string | null>;
  /** Ses kaydını sil (çöp kutusuna taşır) + embed satırlarını notlardan kaldır. */
  deleteAudioNote: (path: string) => Promise<void>;
  toggleFavorite: (path: string) => void;
  /**
   * Notu yeniden adlandırır; başarıda yeni yolu, aksi halde null döndürür.
   * `auto`: başlıktan otomatik adlandırma (LOM-76) — çakışmada hata penceresi açılmaz,
   * not otomatik adlandırılabilir olarak kalır. Elle adlandırmada (auto yok) bu takip biter.
   */
  renameNote: (path: string, newName: string, opts?: { auto?: boolean }) => Promise<string | null>;
  /**
   * Elle ad verilmemiş notu ilk başlığına göre yeniden adlandırır (LOM-76). Kaydedilmemiş
   * taslak ya da çakışma varsa beklenir (null). Başarıda yeni yol döner. `onBeforeRename`
   * yeni yolu adlandırmadan hemen önce bildirir (editör imleci geri verebilsin).
   */
  autoNameNote: (path: string, onBeforeRename?: (to: string) => void) => Promise<string | null>;
  renameFolder: (folderPath: string, newName: string) => Promise<void>;
  // — Çöp kutusu —
  deleteNote: (path: string) => Promise<void>;
  loadTrash: () => Promise<void>;
  restoreNote: (trashName: string) => Promise<void>;
  purgeNote: (trashName: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
  addTask: () => Promise<void>;
  toggleTask: (id: string) => Promise<void>;
  selectTask: (id: string | null) => void;
  /** Açık pencere sayacını bir artır/azalt (bkz `modalLayers`, `useModalLayer`). */
  addModalLayer: (delta: 1 | -1) => void;
  updateTask: (id: string, patch: TaskPatch) => Promise<void>;
  /** Seçilen geciken görevlerin planlama tarihini bugüne çek ("Günü planla", LOM-40). */
  rescheduleTasksToToday: (ids: string[]) => Promise<void>;
  saveTask: (id: string, patch: TaskPatch, notes?: string, subtasks?: { text: string; done: boolean }[]) => Promise<void>;
  reorderTask: (fromId: string, toId: string, position: "before" | "after") => Promise<void>;

  // GitHub aksiyonları
  ghBeginAuth: () => Promise<void>;
  ghCopyCodeAndOpen: () => Promise<void>;
  ghCancelAuth: () => void;
  ghPoll: () => Promise<string>;
  ghDisconnect: () => void;
  ghLoadRepos: () => Promise<GhRepo[]>;
  ghCreateRepo: (name: string, priv_: boolean) => Promise<void>;
  ghSelectRepo: (repo: GhRepo) => void;
  ghSync: () => Promise<void>;
  ghSetAutoSync: (v: boolean) => void;

  // Google Takvim aksiyonları
  gcalConnect: () => Promise<void>;
  gcalDisconnect: () => void;
  gcalLoadCalendars: () => Promise<GCalendar[]>;
  gcalSelectCalendar: (id: string, name: string) => void;
  gcalPull: () => Promise<void>;
  gcalSetViewMonth: (month: GcalMonth) => void;
  gcalSync: () => Promise<void>;
  gcalSetAutoSync: (v: boolean) => void;

  // AI asistanı aksiyonları
  aiSetEnabled: (v: boolean) => void;
  aiSetExcluded: (dirs: string[]) => void;
  aiSetShowContext: (v: boolean) => void;
  aiSetCanWrite: (v: boolean) => void;
  aiSetVoiceAutoSend: (v: boolean) => void;
  /** WAV kaydını metne çevir (aktif sağlayıcıyla). Boş dönerse konuşma anlaşılmamıştır. */
  aiTranscribe: (wav: Uint8Array) => Promise<string>;
  /** Bir cevaptaki not önerisini uygula (kullanıcı onayı). */
  aiApplyProposal: (messageId: string, index: number) => Promise<void>;
  aiAddProvider: (kind: ProviderKind) => string;
  aiUpdateProvider: (id: string, patch: Partial<AiProvider>) => void;
  aiRemoveProvider: (id: string) => Promise<void>;
  aiSetActiveProvider: (id: string) => void;
  aiSaveKey: (id: string, key: string) => Promise<void>;
  aiClearKey: (id: string) => Promise<void>;
  aiTestProvider: (id: string) => Promise<string>;
  aiSend: (text: string) => Promise<void>;
  aiCancel: () => void;
  aiClearChat: () => void;

  // Tekrar aksiyonları
  srsLoad: () => Promise<void>;
  srsSetSettings: (patch: Partial<SrsSettings>) => Promise<void>;
  /** Tekrar ayar dosyasını hemen yeniden oku (uyarıdaki "Yeniden dene"). */
  srsRetrySettings: () => Promise<void>;
  srsApplyPreset: (name: keyof typeof SRS_PRESETS) => Promise<void>;
  srsStart: (deck?: string | null) => void;
  srsReveal: () => void;
  srsAnswer: (g: Grade) => Promise<void>;
  /** Kartı dondur — bir daha çıkmaz, durumu korunur. */
  srsFreeze: (id: string) => Promise<void>;
  /** Kartı bugünlük ertele. */
  srsPostpone: (id: string) => Promise<void>;
  /** Birikeni N güne yay. */
  srsSpread: (days: number) => Promise<void>;
  /** Bir kartın geçmişini sıfırla (yeniden öğren). */
  srsResetCard: (id: string) => Promise<void>;
  srsEndSession: () => void;
  /** Tekrar listesini kaydet (yeni ya da düzenlenmiş); notlara yazılmaz. */
  srsListSave: (list: ReviewList) => Promise<void>;
  /** Tekrar listesini çöp kutusuna taşı; kartlarının ilerlemesi de silinir. */
  srsListDelete: (id: string) => Promise<void>;
  /** Tekrar listeleri hiç okunmadıysa kasadan oku (ör. okuyucu açılınca, LOM-91). */
  srsEnsureLists: () => Promise<void>;
  /** Yalnız bu listeden oturum aç (listenin ve genel günlük sınırla). */
  srsStartList: (id: string) => void;
  /** Liste ayrıntısını aç ya da kapat (null). */
  srsOpenList: (id: string | null) => void;

  // Alışkanlık aksiyonları (LOM-55). Gün anahtarı yerel YYYY-MM-DD.
  /** Alışkanlık/ klasörünü baştan oku. */
  habitLoad: () => Promise<void>;
  /** Yeni alışkanlık (1. tur). Geçersiz girdi (boş ad, ileri tarih) hata atar; kayıt hatası HabitSaveError atar (pencere gösterir);
   *  kayıt sırasında kasa değiştiyse hata atmaz, null döner (LOM-67). */
  habitAdd: (input: NewHabitInput) => Promise<Habit | null>;
  /** Günün çentiğini aç/kapat (gelecek gün ve bırakılmış tur yok sayılır). */
  habitToggleDay: (id: string, day: string) => Promise<void>;
  /** Günün mazeretini aç/kapat. */
  habitToggleExcused: (id: string, day: string) => Promise<void>;
  /** Bırak: tur Geçmiş'e "Bırakıldı" olarak iner. */
  habitQuit: (id: string) => Promise<void>;
  /** Turu çöp kutusuna taşı (kalıcı silmez). */
  habitDelete: (id: string) => Promise<void>;
  /** Aynı süreyle bugünden yeniden başlat; süren tur bırakılır. Yeni turu döner (soyda daha yeni süren tur varsa ya da kayıt olmazsa null). */
  habitRestart: (id: string) => Promise<Habit | null>;
  /** Bir tur daha (süre değişebilir); süren tur bırakılır. Yeni turu döner (soyda daha yeni süren tur varsa ya da kasa değiştiyse null); kayıt hatası HabitSaveError atar. */
  habitNewRound: (id: string, opts: { days: number; start: string }) => Promise<Habit | null>;
  /** Ayrıntıyı aç (null = listeye dön). Kimlik verilirse Alışkanlıklar ekranına geçer. */
  habitOpenDetail: (id: string | null) => void;
  habitSetHistoryFilter: (f: HabitHistoryFilter) => void;
  /** Ad, simge, renk ve niyeti yerinde güncelle; süre, başlangıç ve çentikler değişmez (LOM-62).
   *  Boş ad / geçersiz renk hata atar; kayıt hatası HabitSaveError atar; değişiklik yoksa ya da kasa değiştiyse null döner. */
  habitEdit: (id: string, input: EditHabitInput) => Promise<Habit | null>;
  /**
   * Okuyucudaki konum değişti (LOM-93): sayfa en az 3 sn ekranda kalınca bugün okundu sayılır ve
   * hedefi olan süren turlara eklenir. Alışkanlık özelliği kapalıysa ya da turlar yüklenmediyse bir şey yapmaz.
   */
  habitTrackReading: (bookId: string, pos: BookPosition, progress: number, textBytes?: number) => void;
  /** Okuyucu kapanınca/gizlenince bekleyen sayfayı oturt ve okuma süresini istatistiğe yaz. */
  habitFlushReading: () => void;
  /** Okuyucuda etkinlik (dokunma, kaydırma, tuş; LOM-87): aktif okuma süresi sayılır. */
  libraryReadActivity: (bookId: string) => void;
  toggleHabitToday: () => void;

  // Kütüphane aksiyonları (LOM-83).
  /** Kütüphane/ klasörünü baştan oku. */
  libraryLoad: () => Promise<void>;
  /** Dosya seçtir ve kitapları rafa ekle (kopya uygulama klasörüne, kayıt + not kasaya). */
  libraryImport: () => Promise<void>;
  /** Bu cihazda dosyası olmayan kitabın dosyasını yeniden seçtir (özet tutmalı). */
  libraryRelink: (id: string) => Promise<boolean>;
  /** Açık Kitaplık anahtarı (LOM-103). */
  setOpenLibraryOn: (on: boolean) => void;
  /**
   * Açık Kitaplık'tan inen kitabı rafa al (LOM-103). Dosya uygulama klasöründe olmalı (Rust
   * denetleyip yerine taşıdı); aynı kimlikli kitap ikinci kez eklenmez. `note` false ise not ilk
   * çizimde ya da "Notu aç"ta oluşur (toplu indirme kasayı nota boğmasın).
   */
  libraryAddDownloaded: (draft: Book, opts?: { note?: boolean }) => Promise<"added" | "exists" | "broken" | "missing" | "failed">;
  librarySetStatus: (id: string, status: BookStatus) => Promise<void>;
  /** Kitabı raftan kaldır: kayıt çöpe, cihazdaki kopya ve kapak silinir; not kasada kalır. */
  libraryRemove: (id: string) => Promise<void>;
  librarySetFilter: (f: ShelfFilter) => void;
  /** Kapakları (varsa) yükle. */
  libraryLoadCovers: () => Promise<void>;
  /** Bağlı Kindle'ı ara (LOM-84); bulunursa `kindleDevicePath` dolar. */
  libraryProbeKindle: () => Promise<void>;
  /**
   * Kindle çizimlerini al (LOM-84): "auto"da bağlı Kindle'ın dosyası, yoksa dosya seçtirir;
   * "file" her zaman seçtirir. Kitap kaydı + not oluşur; var olan çizim çoğalmaz.
   */
  libraryImportKindle: (source?: "auto" | "file") => Promise<void>;
  /**
   * KOReader çizimlerini al (LOM-94): kitabın yanındaki metadata.*.lua ya da JSON dışa aktarımı
   * seçtirilir. Kitap kaydı + not oluşur; var olan çizim çoğalmaz, yalnız fark işlenir.
   */
  libraryImportKoreader: () => Promise<void>;
  /** Bağlı Kobo'yu ara (LOM-95); bulunursa `koboDevicePath` dolar. */
  libraryProbeKobo: () => Promise<void>;
  /**
   * Kobo çizimlerini al (LOM-95): "auto"da bağlı Kobo'nun veritabanı (.kobo/KoboReader.sqlite),
   * yoksa dosya seçtirir; "file" her zaman seçtirir. Kitap kaydı + not oluşur; var olan çizim çoğalmaz.
   */
  libraryImportKobo: (source?: "auto" | "file") => Promise<void>;
  /** Kitabı okuyucuda aç; `target` verilirse o çizime/sayfaya gider. */
  libraryOpenReader: (id: string, target?: { highlightId?: string; page?: number }) => void;
  libraryCloseReader: () => void;
  /** Kitap dosyasının baytları; bu cihazda yoksa hata atar. */
  libraryReadFile: (id: string) => Promise<Uint8Array>;
  /** Çizim ekle (kayıt + not bloğu). Kaydedilemezse null. */
  libraryAddHighlight: (input: NewHighlightInput) => Promise<Highlight | null>;
  libraryUpdateHighlight: (hlId: string, patch: HighlightPatch) => Promise<void>;
  libraryRemoveHighlight: (hlId: string) => Promise<void>;
  /** Açık kitaptaki çizimi kitabın Tekrar listesine kart olarak ekle (LOM-91). Not dosyasına
   *  dokunmaz. 'exists' = cümle listede zaten vardı; null = kaydedilemedi (kullanıcıya söylenir). */
  libraryHighlightToReview: (hlId: string) => Promise<"added" | "exists" | null>;
  /** Okuyucuyu bir çizime/konuma götür. */
  libraryJump: (target: Omit<ReaderTarget, "seq">) => void;
  /** Kalınan yer (gecikmeli yazılır). */
  librarySavePosition: (pos: BookPosition, progress: number) => void;
  /** Bekleyen konum kaydını hemen yaz. */
  libraryFlushPosition: () => Promise<void>;
  /**
   * Kalem (LOM-97, yalnız PDF): açık kitabın sayfasına çizgi ekle (noktalar 0..1 oranı). Kayıt
   * bellekte hemen güncellenir, dosyaya gecikmeli yazılır. Eklenemezse false.
   */
  libraryInkAddStroke: (page: number, points: InkPoint[]) => boolean;
  /** Sayfadaki son kalem çizgisini kaldır. */
  libraryInkUndo: (page: number) => void;
  /** Sayfadaki bütün kalem çizgilerini kaldır; kaldırılan çizgiler döner (geri almak için). */
  libraryInkClear: (page: number) => InkStroke[];
  /** Temizlenen sayfanın çizgilerini geri koy (sayfayı temizle'yi geri al). */
  libraryInkRestore: (page: number, strokes: readonly InkStroke[]) => void;
  /** Bekleyen kalem kaydını hemen yaz; temizlenen sayfaların not bloğunu kaldır. */
  libraryInkFlush: () => Promise<void>;
  /**
   * Kalemli sayfanın not resmi hazır: PNG kasaya (`Kütüphane/Kalem/…`) yazılır, kitabın notunda
   * "Kalem notları" bloğu eklenir/yenilenir. Okuyucu kapandıktan sonra da çağrılabilir.
   */
  libraryInkSnapshot: (bookId: string, page: number, png: Blob) => Promise<void>;
  /** Okuyucunun bildirdiği başlık/yazar/sayfa ve kapak. */
  librarySetMeta: (meta: BookMeta) => Promise<void>;
  /** `loomen://book/...` bağlantısını aç; tanınmazsa false. */
  libraryOpenLink: (href: string) => boolean;
  /**
   * Paylaş menüsünden / Kısayol'dan gelen `loomen://share?...` adresini işle (LOM-96). Paylaşım
   * adresi değilse false. Başlık raftaki tek kitapla eşleşirse alıntı doğrudan o kitaba eklenir;
   * değilse `pendingShare` dolar ve seçim penceresi açılır.
   */
  libraryReceiveShare: (url: string) => Promise<boolean>;
  /** Seçim penceresinin sonucu: raftaki kitap, başlıktan yeni kayıt ya da vazgeç (null). */
  libraryResolveShare: (choice: { bookId: string } | { create: true } | null) => Promise<void>;
  /** Kitabın notunu aç (yoksa oluşturur). */
  libraryOpenNote: (id: string) => Promise<void>;
  /**
   * Fotoğraftaki yazıyı etkin yapay zekâ sağlayıcısıyla oku (LOM-87); temizlenmiş metni döndürür.
   * Asistan kapalıysa, sağlayıcı yoksa ya da okuma düşerse anlaşılır iletiyle hata atar.
   */
  libraryOcrPhoto: (image: Uint8Array, mime: string) => Promise<string>;
  /**
   * Fotoğraftan seçilen alıntıyı kitaba ekle (LOM-87): raftaki kitap ya da başlıktan yeni basılı
   * kitap kaydı. Eklenince kitabın notu açılır. Aynı alıntı kitapta varsa "duplicate"; hata
   * iletisi `message`ta döner (pencere gösterir).
   */
  libraryAddPhotoQuote: (
    target: { bookId: string } | { title: string; author?: string },
    quote: string,
    page?: number,
  ) => Promise<{ status: "added" | "duplicate" | "error"; message?: string }>;
  readerSetPrefs: (patch: Partial<ReaderPrefs>) => void;
}

/** Boş Excalidraw sahnesi (yeni çizim oluştururken). */
const EMPTY_EXCALIDRAW = JSON.stringify({
  type: "excalidraw",
  version: 2,
  source: "loomen",
  elements: [],
  appState: {},
  files: {},
});

/** Yakalanan bir hatanın kullanıcıya gösterilecek metni: tanınan yazma hatalarında önce sade
 *  cümle, teknik ayrıntı parantez içinde (LOM-20). */
function errText(e: unknown): string {
  const detail = errorDetail(e);
  const code = classifyWriteError(detail);
  // "missing" burada tek bir dosyanın yokluğu da olabilir (dışarıdan silinmiş not); "kasa klasörü
  // bulunamıyor" cümlesi o durumda yanıltır — ham ayrıntı olduğu gibi kalır.
  const key = code === "missing" ? null : messageKeyFor(code);
  return key ? `${i18n.t(key)} (${detail})` : detail;
}

/**
 * Mobil kasa yolunu güncel uygulama veri klasörüne göre tazele (bkz core/vault/mobileVaultPath).
 * Klasör okunamazsa yol olduğu gibi döner — hiçbir koşulda kasayı düşürmez.
 */
async function rebaseToAppDataDir(path: string): Promise<string> {
  try {
    const { appDataDir } = await import("@tauri-apps/api/path");
    return rebaseMobileVaultPath(await appDataDir(), path);
  } catch {
    return path;
  }
}

/** Şeritten başlatılan yeniden deneme sürerken yenisi başlamaz (odak olayları art arda gelebilir). */
let retryingVaultOpen = false;
/** Klasör seçici açıkken odak olayı otomatik deneme başlatmaz (yeni bookmark henüz kaydedilmedi). */
let repickingFolder = false;

/** Şeritteki "Klasörü yeniden seç": seçiciyi açar; seçime göre erişimi yeniler, klasörü değiştirir ya da uyarır. */
async function repickFolder(err: VaultOpenError): Promise<void> {
  const get = useAppStore.getState;
  const picked = await pickVaultFolder();
  const decision = decideRepick(err.path, picked, get().vaults.map((v) => v.path));
  if (decision === "cancel" || !picked) return;
  if (decision === "other-vault") {
    const same = get().vaults.find((v) => decideRepick(v.path, picked, [v.path]) === "same");
    const name = same?.name || vaultLabel(same?.path ?? picked);
    await notifyError(i18n.t("vaultBar.alreadyVault", { name }));
    return;
  }
  if (decision === "same") {
    // İzin düştüyse çare aynı klasörü yeniden seçmektir: erişimi yeniden üret, kaydı güncelle, aç.
    const bookmark = await createBookmark(picked);
    if (bookmark) {
      useAppStore.setState((st) => ({ vaults: st.vaults.map((v) => (v.path === err.path ? { ...v, bookmark } : v)) }));
    }
    await get().reopenVault(err.path);
    return;
  }
  // Farklı yeni klasör: kasanın klasörünü değiştir (etkinse yeniden açılır, başarıda şerit kalkar).
  const idx = get().vaults.findIndex((v) => v.path === err.path);
  await get().changeVaultPath(err.path, picked);
  // changeVaultPath yalnız etkin kasayı yeniden açar; açılamayan kasa etkin değilse (geçiş
  // sırasında düştüyse) yeni klasöre burada geç. Başarıda şerit kalkar, başarısızlıkta güncellenir.
  const now = get().vaults[idx]?.path;
  if (now && now !== err.path && get().vaultPath !== now) await get().switchVault(now);
}

// Kullanıcıya hata bildir (Tauri'de native dialog, web fallback'te alert/console).
// Dışa açık: editör menüsü panoya erişemeyince "info" türüyle buradan haber verir.
/** LOM-75: Tekrar dosyası okunamayınca kullanıcıya bir kez (anahtar başına) haber ver. */
const srsWarned = new Set<string>();
function warnSrsUnreadable(key: "srsStateUnreadable" | "srsLogUnreadable", detail: string): void {
  if (srsWarned.has(key)) return;
  srsWarned.add(key);
  console.error("[srs]", detail);
  void notifyError(i18n.t(`errors.${key}`, { detail }));
}

export async function notifyError(msg: string, kind: "error" | "info" = "error"): Promise<void> {
  try {
    if (isTauri()) {
      const { message } = await import("@tauri-apps/plugin-dialog");
      await message(msg, { title: "Loomen", kind });
      return;
    }
  } catch {
    /* dialog yoksa aşağı düş */
  }
  if (typeof alert === "function") alert(msg);
  else console.error(msg);
}

// ---- Pomodoro kasa eşitlemesi (sözleşme: core/pomodoro/pomoSync.ts) ----
// Sayaç değişince `.loomen/pomodoro/aktif.json` yazılır, biten oturum oturumlar.jsonl'a eklenir;
// başka cihazın (Kokpit/diğer Loomen) daha yeni durumu yoklamayla benimsenir.
let pomoUpdatedAt = 0; // yerelin bildiği son durum anı (son yazan kazanır)
let pomoApplying = false; // uzaktan benimserken yankı yazması olmasın
let pomoReady = false; // ilk yoklama bitmeden yazma yok (açılışta uzaktaki yeni durumu ezmeyiz)
let pomoSig = "";
/** backend ile birlikte (aynı yerde) ayarlanan kasa anahtarı; vaultPath'e güvenilmez (arada await var). */
let pomoVaultKey: string | null = null;
let pomoPushPending = false; // aktif.json yazımı okuma hatasıyla yarım kaldı; yoklamada yeniden dene
let pomoQueue: Promise<unknown> = Promise.resolve();
/** Benimsenen (başka cihazın başlattığı) sayacın bitiş anı: bitince oturumu o cihaz yazar. */
let pomoAdoptedEnd: number | null = null;
const pomoDevice = deviceName(typeof navigator !== "undefined" ? navigator.userAgent : "");
const pomoImportKey = (vault: string) => `loomen.pomoImported:${vault}`;

function pomoTimer(s: AppState): LocalTimer {
  return {
    running: s.pomoRunning,
    endsAt: s.pomoEndsAt,
    remaining: s.pomoRemaining,
    breakActive: s.pomoBreakActive,
    breakRunning: s.pomoBreakRunning,
    breakEndsAt: s.pomoBreakEndsAt,
    breakRemaining: s.pomoBreakRemaining,
    breakLong: s.pomoBreakLong,
    focusMin: s.pomo.focusMin,
    shortMin: s.pomo.shortBreak,
    longMin: s.pomo.longBreak,
  };
}

function pomoEnqueue(job: () => Promise<unknown>): void {
  pomoQueue = pomoQueue.then(job).catch((e) => console.warn("Pomodoro eşitleme hatası:", e));
}

function pomoPushActive(): void {
  const a = toActive(pomoTimer(useAppStore.getState()), Date.now(), pomoDevice);
  pomoUpdatedAt = Math.max(pomoUpdatedAt + 1, a.updatedAt);
  a.updatedAt = pomoUpdatedAt;
  const be = backend;
  // Uzaktaki görev adı (aynı koşuysa) korunur. Okuma hatasında sessizce atlamayız: bekleyen
  // işaretlenir, bir sonraki yoklamada yeniden denenir.
  pomoPushPending = false;
  pomoEnqueue(async () => {
    let existing;
    try {
      existing = await readActive(be);
    } catch (e) {
      if (be === backend) pomoPushPending = true;
      throw e;
    }
    await writeActive(be, preserveTask(a, existing));
  });
}

function pomoRecord(mode: PomoSession["mode"], endsAt: number, minutes: number): void {
  const be = backend;
  const adopted = pomoAdoptedEnd === endsAt;
  const s: PomoSession = {
    id: sessionId(mode, endsAt),
    mode,
    start: endsAt - minutes * 60000,
    end: endsAt,
    seconds: minutes * 60,
    device: pomoDevice,
    task: null,
  };
  if (!adopted) {
    pomoEnqueue(() => appendSessions(be, [s]));
    return;
  }
  // Başka cihazın başlattığı sayaç: oturumu o yazar; biraz bekle, yazmadıysa (kapalıysa) biz yazarız.
  pomoAdoptedEnd = null;
  setTimeout(() => {
    pomoEnqueue(async () => {
      if (!hasNearTwin(await readSessions(be), s)) await appendSessions(be, [s]);
    });
  }, 10000);
}

/** Kasa değişince eşitleme baştan başlar (ilk yoklamaya kadar yazma yok). */
function pomoSyncReset(vaultKey: string | null): void {
  pomoVaultKey = vaultKey;
  pomoReady = false;
  pomoPushPending = false;
  pomoPullAgain = true; // uçuştaki yoklama varsa biter bitmez yeni kasayla baştan
  pomoUpdatedAt = 0;
  pomoAdoptedEnd = null;
}

/** aktif.json + oturumlar.jsonl yokla: yeni uzak durumu benimse, geçmişi birleştir. */
let pomoPulling = false;
let pomoPullAgain = false;
export async function pullPomoFromVault(): Promise<void> {
  if (pomoPulling) {
    pomoPullAgain = true; // uçuştaki yoklama bitince bir kez daha
    return;
  }
  pomoPulling = true;
  try {
    do {
      pomoPullAgain = false;
      await pullPomoOnce();
    } while (pomoPullAgain);
  } finally {
    pomoPulling = false;
  }
}

async function pullPomoOnce(): Promise<void> {
  const be = backend;
  const vault = pomoVaultKey; // backend ile birlikte ayarlanır (vaultPath geç güncellenir)
  try {
    const remote = await readActive(be);
    if (be !== backend) return;
    if (shouldAdopt(remote, pomoUpdatedAt)) {
      const now = Date.now();
      const patch = adoptPatch(remote!, now);
      const { focusMin, shortBreak, longBreak, ...fields } = patch;
      pomoApplying = true;
      try {
        useAppStore.setState((s) => ({
          ...fields,
          pomo: { ...s.pomo, focusMin, shortBreak, longBreak },
          pomoPhase: "work",
        }));
      } finally {
        pomoApplying = false;
      }
      pomoUpdatedAt = remote!.updatedAt;
      pomoPushPending = false; // daha yeni uzak durum benimsendi; eski yerel durumu yeniden yazma
      pomoAdoptedEnd = patch.pomoRunning ? patch.pomoEndsAt : patch.pomoBreakRunning ? patch.pomoBreakEndsAt : null;
    }
    pomoSig = timerSignature(pomoTimer(useAppStore.getState()));

    let sessions = await readSessions(be);
    if (be !== backend) return;
    if (vault && !pomoReady && be.appendText) {
      // Tek seferlik: yerel geçmiş günlükte yoksa sabit kimlikli sentetik oturum olarak eklenir.
      try {
        if (!localStorage.getItem(pomoImportKey(vault))) {
          const imp = importLocalHistory(useAppStore.getState().pomoHistory, dailyFocusCounts(sessions));
          await appendSessions(be, imp);
          if (be !== backend) return;
          sessions = mergeSessions(sessions, imp);
          localStorage.setItem(pomoImportKey(vault), "1");
        }
      } catch (e) {
        console.warn("Pomodoro geçmişi içe aktarılamadı:", e);
      }
    }
    if (be !== backend) return;
    const cur = useAppStore.getState().pomoHistory;
    const merged = mergeHistory(cur, dailyFocusCounts(mergeSessions(sessions)));
    const days = Object.keys(merged);
    if (days.length !== Object.keys(cur).length || days.some((d) => merged[d] !== cur[d])) {
      useAppStore.setState({ pomoHistory: merged });
    }
    pomoReady = true;
    if (pomoPushPending) pomoPushActive();
  } catch (e) {
    console.warn("Pomodoro kasadan okunamadı:", e);
  }
}

const FOCUS_MIN = 25;

/** Bitiş anına göre kalan saniye (duvar saati). endsAt yoksa dondurulmuş değer geçerlidir. */
function remainingFrom(endsAt: number | null, frozen: number): number {
  if (endsAt == null) return frozen;
  return Math.max(0, Math.round((endsAt - Date.now()) / 1000));
}

/** Verilen anın yerel günü (yyyy-MM-dd) — todayISO() ile aynı biçim. */
function localDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
const VAULT_KEY = "loomen.vaultPath";
const TASKS_FILE = "Yapılacaklar.md"; // görevler günlük nottan ayrı, kendi sayfasında
/** Mobilde ilk açılışta oluşturulan kasa klasörünün adı (uygulama veri klasörünün altında). */
const DEFAULT_MOBILE_VAULT = "vault";

// Modül seviyesi: serileştirilemeyen backend + watcher (store dışında tutulur).
let backend: VaultBackend = createSampleBackend();
// Süren GitHub senkronu (LOM-105): açılış, öne gelme, sayaç ve düğme aynı anda tetiklese de
// tek senkron koşar; sonraki çağrılar aynı promise'i bekler.
let ghSyncInFlight: Promise<void> | null = null;
let unwatch: (() => void) | null = null;
/** Tekrar verisi hangi kasa için yüklendi (kasa değişince baştan okunur). */
let srsVault: string | null = null;
/** Tekrar listelerinin son bilinen dosya metinleri ve okunamayanlar (saveList bununla korur). */
let srsListVault: ListVault | null = null;
/** Kart durumları hangi backend için yüklendi (srsLoad). Ayar değişince kartlar yalnız bu
 *  kasadaysa yeniden toplanır; kasa açılırken eski kasanın kartları yeni kasaya yazılmasın. */
let srsStatesOf: VaultBackend | null = null;

/**
 * Tekrar ayar dosyası (LOM-71). Ayar, notlar yüklenmeyi beklemeden kasa açılır açılmaz okunur
 * ve her kasa yenilemesinde yeniden okunur. `srsSettingsOf`: ayarın okunduğu (sahiplenilen)
 * backend; `srsSettingsRaw`: bu kasada son okunan/yazılan metin (`null` = dosya yok biliniyor,
 * `undefined` = henüz okunmadı). Yazım bu metne dayanır: okunmamış dosyanın üstüne yazılmaz.
 */
let srsSettingsOf: VaultBackend | null = null;
let srsSettingsRaw: string | null | undefined = undefined;
/** Bu kasanın ayarı diskten en az bir kez benimsendi mi (LOM-73). Benimsenene kadar kartlar
 *  toplanmaz, durumlar budanmaz ve durum.json yazılmaz: varsayılan ayarla kimlikler değişir. */
let srsSettingsKnown = false;
/** Her okuma ve yazma başında/sonunda artar: arada yazım olduysa okuma sonucu bayattır. */
let srsSettingsSeq = 0;
let srsSettingsWriting = 0;
/** Ayar yazımları SIRAYLA: ikinci yazım birincinin yazdığı metni bilinen metin olarak görür. */
let srsSettingsOps: Promise<unknown> = Promise.resolve();
/** Okuma hatasında yeniden deneme zamanlayıcısı (tek). */
let srsSettingsRetry: ReturnType<typeof setTimeout> | null = null;
const SRS_SETTINGS_RETRY_MS = 10_000;

/**
 * Alışkanlık kasası: hangi backend için okundu ve son bilinen dosya metinleri (saveHabit
 * değişmeyen dosyayı bununla yazmaz, yüklenmemiş dosyanın üstüne bununla yazmaz).
 */
let habitVault: HabitVault | null = null;
let habitVaultOf: VaultBackend | null = null;
/** Okuma ve yazmalar SIRAYLA: okuma her zaman kendinden önceki yazmaların sonucunu görür. */
let habitOps: Promise<unknown> = Promise.resolve();
function queueHabitOp<T>(fn: () => Promise<T>): Promise<T> {
  const next = habitOps.then(fn, fn);
  habitOps = next.catch(() => {});
  return next;
}
/** Bellekteki her değişiklikte artar: okuma sürerken çentik atıldıysa okuma sonucu bayattır. */
let habitGen = 0;
/** Yazma sırasındayken kasa değişti: veri yazılmadı, kullanıcıya hata gösterilmez. */
class HabitVaultChanged extends Error {}
/** Pencereden yapılan alışkanlık kaydı yazılamadı (LOM-63): pencere açık kalır, ileti orada görünür. */
export class HabitSaveError extends Error {}

/**
 * Kütüphane kasası (LOM-83): hangi backend için okundu, son bilinen kayıt metinleri. Okuma ve
 * yazmalar alışkanlıktaki gibi SIRAYLA. Kitap dosyaları kasa dışında, uygulama klasöründe.
 */
let libraryVault: LibraryVault | null = null;
let libraryVaultOf: VaultBackend | null = null;
let libraryOps: Promise<unknown> = Promise.resolve();
function queueLibraryOp<T>(fn: () => Promise<T>): Promise<T> {
  const next = libraryOps.then(fn, fn);
  libraryOps = next.catch(() => {});
  return next;
}
let libraryGen = 0;
class LibraryVaultChanged extends Error {}
let bookFiles: BookFileStore | null = null;
const getBookFiles = (): BookFileStore => (bookFiles ??= isTauri() ? createTauriBookFiles() : createMemoryBookFiles());
/** Kalınan yer: son bildirilen değer (at: okunduğu an) ve gecikmeli kayıt zamanlayıcısı. */
let pendingPosition: { id: string; pos: BookPosition; progress: number; at: number } | null = null;
let positionTimer: ReturnType<typeof setTimeout> | null = null;
const POSITION_SAVE_MS = 2000;
/**
 * Kalem (LOM-97): bellekte güncellenmiş ama dosyaya henüz yazılmamış çizgiler. Her çizgide
 * dosya yazılmasın diye kayıt gecikmeli; bu arada kasa yeniden okunursa (eşitleme) bellekteki
 * çizgiler kaybolmasın diye burada da tutulur. `pages`: değişen sayfalar (not bloğu için).
 */
let pendingInk: { id: string; ink: Book["ink"]; pages: Set<number> } | null = null;
let inkTimer: ReturnType<typeof setTimeout> | null = null;
const INK_SAVE_MS = 2000;
/** Kalem resmi + not bloğu yazımları sırayla (aynı sayfanın iki resmi yarışmasın). */
let inkChain: Promise<unknown> = Promise.resolve();
let readerSeq = 0;
/** Paylaşılan alıntılar sırayla işlenir (LOM-96): peş peşe iki paylaşım aynı kaydı ezmesin. */
let shareChain: Promise<unknown> = Promise.resolve();
/** Süren Kindle araması (odak ve açılış aynı anda tetikleyebilir). */
let kindleProbing: Promise<void> | null = null;
/** Kobo araması aynı anda tek kez (LOM-95). */
let koboProbing: Promise<void> | null = null;
/** Çizimden Tekrar kartı işlemleri sırayla (LOM-91): peş peşe iki basış aynı eski listeyi okuyup
 *  birbirinin satırını ezmesin. */
let reviewChain: Promise<unknown> = Promise.resolve();

/** Notta görünen yazılar etkin dilden. */
function libraryNoteLabels(): NoteLabels {
  return {
    quotes: i18n.t("library.note.quotes"),
    openBook: i18n.t("library.note.openBook"),
    page: i18n.t("library.note.page", { n: "{n}" }),
    section: i18n.t("library.note.section", { n: "{n}" }),
    location: i18n.t("library.note.location", { n: "{n}" }),
    kindle: i18n.t("library.note.kindle"),
    koreader: i18n.t("library.note.koreader"),
    kobo: i18n.t("library.note.kobo"),
    progress: i18n.t("library.note.progress", { n: "{n}" }),
    ink: i18n.t("library.note.ink"),
    shared: i18n.t("library.note.shared"),
    photo: i18n.t("library.note.photo"),
    paper: i18n.t("library.note.paper"),
  };
}

/** Bekleyen (yazılmamış) kalem çizgilerini kayda geri işle (araya kasa okuması girdiyse). */
function withPendingInk(b: Book, p: NonNullable<typeof pendingInk>): Book {
  if (p.id !== b.id || b.ink === p.ink) return b;
  const next: Book = { ...b, updatedAt: Math.max(b.updatedAt, Date.now()) };
  if (p.ink?.length) next.ink = p.ink;
  else delete next.ink;
  return next;
}

/**
 * Kasa açma/değiştirme işlemleri SIRAYLA çalışır. bootstrap() ile persist rehydrate'i
 * (onRehydrateStorage) aynı anda reopenVault çağırabilir; sırasız çalışırlarsa biri
 * diğerinin backend'ini ezer ve state yanlış kasayı gösterir.
 */
let vaultOp: Promise<unknown> = Promise.resolve();
function queueVaultOp<T>(fn: () => Promise<T>): Promise<T> {
  const next = vaultOp.then(fn, fn);
  vaultOp = next.catch(() => {});
  return next;
}

/**
 * Görev dosyası işlemleri (oku → değiştir → yaz) da SIRAYLA çalışır. İki çağrı üst üste
 * gelirse (hızlı Enter, arka arkaya kutu işaretleme) ikisi de AYNI içeriği okur ve
 * sonuncusu diğerini ezer — bir görev/işaret sessizce kaybolur.
 */
let fileOp: Promise<unknown> = Promise.resolve();
function queueFileOp<T>(fn: () => Promise<T>): Promise<T> {
  const next = fileOp.then(fn, fn);
  fileOp = next.catch(() => {});
  return next;
}

/**
 * Liste görünümleri (gün grupları, planlanmamışlar, sayaçlar): kasa görevleri + takvim
 * maddeleri birlikte. Hepsi tek yerden hesaplanır ki biri eklenip diğeri unutulmasın.
 */
function taskViews(
  vaultTasks: ParsedTask[],
  gcalTasks: ParsedTask[],
  order: Record<string, number>
): Pick<AppState, "groups" | "unplannedTasks" | "counts"> {
  const all = gcalTasks.length > 0 ? [...vaultTasks, ...gcalTasks] : vaultTasks;
  const today = todayISO();
  const { groups, unplannedTasks } = groupTasks(all, today, order);
  const c = focusCounts(all, today);
  return { groups, unplannedTasks, counts: { yapilacak: c.yapilacak, geciken: c.geciken, planlanmamis: c.planlanmamis } };
}

/**
 * gcalEvents her yazıldığında artar. Çekme sürerken bir takvim maddesi Google'a yazılırsa
 * o çekmenin getirdiği (yazmadan önceki) liste uygulanmaz; yoksa madde eski haline döner.
 */
let gcalEventsGen = 0;
let gcalCalendarGen = 0;
let gcalViewMonth: GcalMonth | null = null;
let gcalPullInFlight: Promise<void> | null = null;
let gcalPullQueued = false;
/** Okumanın durum satırına en son yazdığı uyarı; okuma düzelince yalnız bu kaldırılır. */
let gcalPullError: string | null = null;
let gcalRefreshInFlight: { tokens: GoogleTokens; result: Promise<string | null> } | null = null;
/** Çalışan Google eşitlemesi (LOM-117): çakışan çağrılar bunu bekler. */
let gcalSyncInFlight: Promise<void> | null = null;

/** Görev yamasından takvim maddesine düşen parça: yalnız (boş olmayan) metin. */
function gcalTextPatch(patch: TaskPatch): { text: string } | null {
  return patch.description?.trim() ? { text: patch.description } : null;
}

/**
 * Bu oturumda oluşturulmuş ve elle ad verilmemiş notların yolları (LOM-76). Bu kümedeki ya da
 * adı "Adsız" desenine uyan not, ilk başlığına göre otomatik adlandırılır. Gezginden elle ad
 * verilince kümeden çıkar. Kasa değişince temizlenir (başka kasanın yolları karışmasın).
 */
const autoNamed = new Set<string>();
/** Şu an otomatik adlandırılan not yolları (eşzamanlı ikinci deneme atlanır). */
const autoNaming = new Set<string>();
/**
 * Kasa değişimi sürerken true; her değişimde `vaultSwitchGen` artar. Otomatik adlandırma
 * bu sırada başlamaz, sürmekteyse diske yazmadan durur: aktif not boşalınca tetiklenen
 * deneme, backend yeni kasaya geçtikten sonra eski kasanın yollarını yeni kasaya yazmasın.
 */
let vaultSwitching = false;
let vaultSwitchGen = 0;

/** Nesnenin anahtarlarını yeni yollara taşır (`to` undefined dönerse anahtar aynı kalır). */
function moveKeys<T>(obj: Record<string, T>, to: (p: string) => string | undefined): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(obj)) out[to(k) ?? k] = v;
  return out;
}

/**
 * Taslak diske her yazıldığında (başında ve sonunda) artar. Okuma sürerken sayaç
 * değiştiyse o okumanın açık not için getirdiği içerik yazmadan önceki hali olabilir;
 * dış değişiklik sanılıp çakışma çıkmasın diye o tur açık nota dokunulmaz (LOM-5).
 */
let draftWriteGen = 0;

export const useAppStore = create<AppState>()(
  persist(
    (set, get) => {
  /**
   * Backend'den yükle, gruplandır, state'e yaz.
   *
   * ESKİ-KASA KORUMASI: okuma sürerken kasa değişmiş olabilir (kullanıcı kasa değiştirdi,
   * watcher tetikledi). O durumda okunan veri artık BAŞKA bir kasaya ait — state'e yazılırsa
   * yeni kasanın notları eski kasanınkilerle karışır (ve autosave yanlış dosyaya yazar).
   * Bu yüzden okumaya başladığımız backend hâlâ aktif değilse sonuç atılır.
   *
   * TEMİZ TASLAK TAZELEME: görev işaretleme / dış değişiklik aktif notun içeriğini değiştirdiyse
   * ve kullanıcının yazılmamış değişikliği YOKSA (draft === eski içerik) taslak yeni içerikle
   * güncellenir. Yoksa bekleyen autosave bayat taslağı geri yazıp değişikliği geri alırdı.
   */
  /**
   * Okuma sırası sayacı: hangi okumanın EN GÜNCEL okuma olduğunu söyler.
   *
   * loadFromBackend'i izleyici (400 ms), git senkronu, görev işaretleme ve
   * dakikalık tarih kontrolü aynı anda çağırabiliyor. "Backend değişti mi"
   * kontrolü aynı kasa içindeki yarışı yakalamıyordu: erken başlayan bir okuma
   * geç bitip yeni içeriğin üstüne düşerse, taslak "temiz" göründüğü için
   * editöre ESKİ metin konuyor ve sonraki autosave onu diske geri yazıyordu.
   */
  let loadSeq = 0;
  // Görevlerin en son okunduğu kasa arka ucu. Kasa açılırken vaultPath okumadan sonra
  // yazıldığı için yol değil arka uç nesnesi karşılaştırılır.
  let tasksLoadedBackend: unknown = null;

  async function loadFromBackend() {
    const src = backend;
    const bu = ++loadSeq;
    const gen = draftWriteGen;
    const { tasks, notes, contents } = await loadVaultData(src);
    if (backend !== src) return; // arada kasa değişti → eski kasanın verisini yazma
    if (bu !== loadSeq) return; // daha yeni bir okuma başladı → bu sonuç bayat
    tasksLoadedBackend = src; // görevler artık bu kasa için okundu (Google eşitlemesi buna bakar)
    const s = get();
    const patch: Partial<AppState> = {
      parsedTasks: tasks,
      notes,
      noteContents: contents,
      ...taskViews(tasks, s.gcalTasks, s.taskOrder),
    };
    if (s.draftPath) {
      const p = s.draftPath;
      // Okuma sürerken taslak diske yazıldı: bu okuma dosyanın yazmadan önceki halini
      // getirmiş olabilir. Bellekteki güncel içerik esas alınır, dış değişiklik sayılmaz.
      if (gen !== draftWriteGen && s.noteContents[p] !== undefined) contents[p] = s.noteContents[p];
      const prev = s.noteContents[p];
      const next = contents[p];
      switch (reconcileDraft(prev, next, s.draft)) {
        case "refresh":
          // Taslak "temiz" (kullanıcı yazmamış) → yeni içerikle tazele.
          patch.draft = next;
          patch.draftEpoch = s.draftEpoch + 1; // CodeMirror yeniden kurulsun (bkz. draftEpoch)
          patch.draftConflict = null;
          break;
        case "converged":
          patch.draftConflict = null;
          break;
        case "conflict":
          // Dışarıda değişti VE yazılmamış değişiklik var: otomatik kayıt dış değişikliği
          // ezmesin; iki sürüm de korunur, kullanıcı seçer (LOM-5).
          patch.draftConflict = { path: p, disk: next as string };
          break;
      }
    }
    set(patch);
    void refreshTrash();
    void refreshSrs();
    void refreshHabits();
    void refreshLibrary();
  }

  /** Kütüphaneyi kasadan yeniden oku. Kasa değiştiyse eski kasanın kitapları önce kalkar. */
  async function refreshLibrary(): Promise<void> {
    if (libraryVaultOf !== backend) {
      libraryGen++;
      libraryVault = null;
      libraryVaultOf = null;
      if (pendingPosition) {
        // Eski kasanın bekleyen konumu yeni kasaya yazılmasın.
        pendingPosition = null;
        if (positionTimer) clearTimeout(positionTimer);
        positionTimer = null;
      }
      if (pendingInk) {
        // Eski kasanın bekleyen kalem çizgileri yeni kasaya yazılmasın.
        pendingInk = null;
        if (inkTimer) clearTimeout(inkTimer);
        inkTimer = null;
      }
      const st = get();
      set({
        books: [],
        booksLoaded: false,
        libraryBroken: [],
        readerBookId: null,
        readerTarget: null,
        // Bekleyen paylaşımın adayları eski kasanın kitapları: pencere kapanır.
        pendingShare: null,
        screen: st.screen === "reader" ? "library" : st.screen,
      });
    }
    try {
      await get().libraryLoad();
    } catch (err) {
      console.error("[library] kitaplar okunamadı:", err);
    }
  }

  /** Kitap kaydını bellekte hemen güncelle, sonra sırayla yaz. Hata olursa diske döner, bildirir. */
  async function bookCommit(next: Book, quiet = false): Promise<boolean> {
    const src = backend;
    libraryGen++;
    const prev = get().books.find((b) => b.id === next.id);
    set((st) => ({ books: prev ? st.books.map((b) => (b.id === next.id ? next : b)) : [...st.books, next] }));
    try {
      await queueLibraryOp(async () => {
        if (backend !== src || libraryVaultOf !== src || !libraryVault) throw new LibraryVaultChanged("Kasa değişti");
        await saveBook(src, next, libraryVault);
      });
      return true;
    } catch (e) {
      set((st) => ({
        books: st.books.flatMap((b) => (b === next ? (prev ? [prev] : []) : [b])),
      }));
      if (e instanceof LibraryVaultChanged) return false;
      console.error("[library] kaydedilemedi:", e);
      libraryGen++;
      void get().libraryLoad().catch(() => {});
      if (!quiet) await notifyError(i18n.t("library.saveError", { detail: errText(e) }));
      return false;
    }
  }

  const bookById = (id: string | null) => (id ? (get().books.find((b) => b.id === id) ?? null) : null);

  /**
   * Kalem değişikliğini bellekte hemen uygula, dosyaya gecikmeli yaz (LOM-97). libraryGen artar:
   * bu arada biten kasa okuması bellekteki kaydı eskisiyle ezmez.
   */
  function inkSet(next: Book, page: number): void {
    if (pendingInk && pendingInk.id !== next.id) void get().libraryInkFlush();
    libraryGen++;
    set((st) => ({ books: st.books.map((b) => (b.id === next.id ? next : b)) }));
    const pages = pendingInk?.id === next.id ? pendingInk.pages : new Set<number>();
    pages.add(page);
    pendingInk = { id: next.id, ink: next.ink, pages };
    if (inkTimer) clearTimeout(inkTimer);
    inkTimer = setTimeout(() => void get().libraryInkFlush(), INK_SAVE_MS);
  }

  /**
   * Kitabın notunu değiştir (çizim bloğu ekle/güncelle/sil). Aktif notun taslağı önce yazılır,
   * metin DİSKTEN okunur, değişmişse yazılır ve kasa yeniden okunur (aiApplyProposal emsali).
   * Not bulunamazsa (silinmiş) kitabın bütün çizimleriyle yeniden oluşturulur. Not taşındıysa
   * kayıttaki yol güncellenir.
   */
  async function syncBookNote(bookId: string, edit: (text: string, book: Book) => string): Promise<void> {
    const src = backend;
    await queueFileOp(async () => {
      if (!(await flushDraft())) throw new Error(i18n.t("library.noteDraftError"));
      const book = bookById(bookId);
      if (!book || backend !== src) return;
      const labels = libraryNoteLabels();
      let path = locateBookNote(get().noteContents, book);
      if (path && !(await src.exists(path))) path = null;
      if (path) {
        const cur = await src.readNote(path);
        const next = edit(cur, book);
        if (next !== cur) await src.writeNote(path, next);
      } else {
        const taken = new Set(get().notes.map((n) => n.path));
        let target = freeNotePath(book.title, (p) => taken.has(p));
        while (await src.exists(target)) {
          taken.add(target);
          target = freeNotePath(book.title, (p) => taken.has(p));
        }
        const dir = target.slice(0, target.lastIndexOf("/"));
        await src.ensureDir(dir);
        await src.writeNote(target, bookNoteTemplate(book, labels));
        path = target;
      }
      await loadFromBackend();
      if (path !== book.notePath) {
        const now = bookById(bookId);
        if (now) await bookCommit({ ...now, notePath: path, updatedAt: Date.now() }, true);
      }
    });
  }

  async function noteSyncFailed(e: unknown): Promise<void> {
    console.error("[library] not güncellenemedi:", e);
    await notifyError(i18n.t("library.noteError", { detail: errText(e) }));
  }

  /** Seçilen dosyanın baytları (masaüstü yol; Android içerik adresi de plugin-fs ile okunur). */
  async function readPickedFile(path: string): Promise<Uint8Array> {
    const fs = await import("@tauri-apps/plugin-fs");
    return fs.readFile(path);
  }

  /**
   * Dış kaynaktan (Kindle LOM-84, KOReader LOM-94, Kobo LOM-95) gelen kitapları kayda ve nota işle. Kitap başına:
   * özet → kimlik, bozuk kayıt ve biçim çakışması kontrolü, yeni kayıtta boş not yolu, `apply`,
   * kayıt yazımı, not bloklarının eklenmesi/güncellenmesi. Sonuç tek mesajla bildirilir
   * (`<prefix>.result`, `<prefix>.skipped`, `<prefix>.clash`).
   */
  async function importExternalBooks<G extends { title: string }>(
    groups: G[],
    skippedAtStart: number,
    opts: {
      format: "kindle" | "koreader" | "kobo";
      prefix: string;
      fallbackTitle: string;
      hash: (group: G) => Promise<string>;
      apply: (
        existing: Book | null,
        group: G,
        now: number,
        init?: { hash: string; notePath: string },
      ) => Promise<{ book: Book; created: boolean; added: Highlight[]; updated: { prev: Highlight; next: Highlight }[]; same: number; skipped: number }>;
    },
  ): Promise<void> {
    set({ libraryBusy: true });
    const src = backend;
    const problems: string[] = [];
    let touched = 0;
    let added = 0;
    let updated = 0;
    let same = 0;
    let skipped = skippedAtStart;
    let edited = false;
    try {
      if (libraryVaultOf !== src) await get().libraryLoad();
      for (const group of groups) {
        if (backend !== src) break;
        const name = group.title || opts.fallbackTitle;
        try {
          const hash = await opts.hash(group);
          const id = bookIdFromHash(hash);
          if (get().libraryBroken.includes(`${id}.json`)) {
            problems.push(i18n.t("library.brokenRecord", { name }));
            continue;
          }
          const existing = bookById(id);
          if (existing && existing.format !== opts.format) {
            problems.push(i18n.t(`${opts.prefix}.clash`, { name }));
            continue;
          }
          const taken = new Set(get().notes.map((n) => n.path));
          const init = existing ? undefined : { hash, notePath: freeNotePath(name, (p) => taken.has(p)) };
          const res = await opts.apply(existing, group, Date.now(), init);
          added += res.added.length;
          updated += res.updated.length;
          same += res.same;
          skipped += res.skipped;
          if (res.book === existing) continue; // değişiklik yok: yazım da yok
          if (!(await bookCommit(res.book))) break;
          touched++;
          try {
            {
              // Not yoksa şablon bütün çizimleriyle oluşur. Not zaten varsa (ör. raftan kaldırılıp
              // yeniden alınan kitap) yalnız notta OLMAYAN bloklar eklenir; var olan bloğa —
              // kullanıcı içine yazmış olabilir — dokunulmaz.
              const labels = libraryNoteLabels();
              const order = res.book.highlights.map((h) => h.id);
              const toInsert = res.created ? res.book.highlights : res.added;
              await syncBookNote(id, (t, b) => {
                let out = t;
                for (const h of toInsert) {
                  if (blockState(out, h.id) === "missing") out = insertHighlightBlock(out, b, h, order, labels);
                }
                if (res.created) return out;
                for (const u of res.updated) {
                  const next = updateHighlightBlock(out, b, u.next, order, labels, u.prev);
                  if (next === out && blockState(out, u.next.id) === "ok") edited = true;
                  out = next;
                }
                return out;
              });
            }
          } catch (e) {
            await noteSyncFailed(e);
          }
        } catch (e) {
          console.error(`[library] ${opts.fallbackTitle} kitabı alınamadı:`, e);
          problems.push(i18n.t("library.importError", { name, detail: errText(e) }));
        }
      }
    } finally {
      set({ libraryBusy: false });
    }
    const lines = [i18n.t(`${opts.prefix}.result`, { books: touched, added, updated, same })];
    if (skipped > 0) lines.push(i18n.t(`${opts.prefix}.skipped`, { count: skipped }));
    if (edited) lines.push(i18n.t("library.blockEdited"));
    lines.push(...problems);
    await notifyError(lines.join("\n"), "info");
  }

  /** Kütüphanenin süren işi (içe aktarma) bitene kadar bekle; en çok iki dakika. */
  async function waitLibraryIdle(): Promise<void> {
    for (let i = 0; i < 600 && get().libraryBusy; i++) await new Promise((r) => setTimeout(r, 200));
  }

  /**
   * Paylaşılan alıntıyı kitaba işle (LOM-96). `target` raftaki kitap; null ise başlıktan dosyasız
   * `shared` kayıt açılır (aynı başlık+yazarla daha önce açıldıysa o kayıt kullanılır). Aynı alıntı
   * kitapta varsa kayıt ve not yazılmaz, "zaten var" denir. Eklenince kitabın notu açılır.
   */
  function applyShare(targetId: string | null, parsed: ParsedShare): Promise<void> {
    const run = async () => {
      await waitLibraryIdle();
      const src = backend;
      set({ libraryBusy: true });
      let openId: string | null = null;
      let msg: string | null = null;
      // İç işlev: erken `return` da aşağıdaki mesaj ve not açma adımına düşsün.
      const work = async (): Promise<void> => {
        if (libraryVaultOf !== src) await get().libraryLoad();
        if (backend !== src) return;
        let existing: Book | null = null;
        let init: { hash: string; notePath: string } | undefined;
        const name = targetId ? (bookById(targetId)?.title ?? "") : (parsed.title ?? "");
        if (targetId) {
          existing = bookById(targetId);
          if (!existing) {
            msg = i18n.t("library.missingBook");
            return;
          }
        } else {
          if (!parsed.title?.trim()) {
            msg = i18n.t("library.share.needBook");
            return;
          }
          const hash = await sharedBookHash(parsed.title, parsed.author);
          const id = bookIdFromHash(hash);
          if (get().libraryBroken.includes(`${id}.json`)) {
            msg = i18n.t("library.brokenRecord", { name });
            return;
          }
          existing = bookById(id);
          if (!existing) {
            const taken = new Set(get().notes.map((n) => n.path));
            init = { hash, notePath: freeNotePath(parsed.title, (p) => taken.has(p)) };
          }
        }
        const res = await applySharedQuote(existing, parsed, Date.now(), init);
        if (res.duplicate) {
          msg = i18n.t("library.share.exists", { name: res.book.title });
          openId = res.book.id;
          // Kayıt yazılmaz. Önceki paylaşımda not yazımı yarıda kaldıysa blok notta yoktur: yalnız
          // o durumda eksik blok eklenir (blok varsa not olduğu gibi kalır).
          const dup = findSharedDuplicate(res.book, parsed.quote);
          if (dup) {
            try {
              const order = res.book.highlights.map((h) => h.id);
              await syncBookNote(res.book.id, (t, b) =>
                blockState(t, dup.id) === "missing" ? insertHighlightBlock(t, b, dup, order, libraryNoteLabels()) : t,
              );
            } catch (e) {
              await noteSyncFailed(e);
              openId = null;
            }
          }
          return;
        }
        if (!(await bookCommit(res.book))) return;
        const book = res.book;
        openId = book.id;
        try {
          const labels = libraryNoteLabels();
          const order = book.highlights.map((h) => h.id);
          const toInsert = res.created ? book.highlights : res.added ? [res.added] : [];
          await syncBookNote(book.id, (t, b) => {
            let out = t;
            for (const h of toInsert) {
              if (blockState(out, h.id) === "missing") out = insertHighlightBlock(out, b, h, order, labels);
            }
            return out;
          });
        } catch (e) {
          await noteSyncFailed(e);
          return;
        }
        msg = i18n.t("library.share.added", { name: book.title });
      };
      try {
        await work();
      } catch (e) {
        console.error("[library] paylaşılan alıntı eklenemedi:", e);
        msg = i18n.t("library.share.error", { detail: errText(e) });
        openId = null;
      } finally {
        set({ libraryBusy: false });
      }
      if (openId && backend === src && get().features.library) await get().libraryOpenNote(openId);
      if (msg) await notifyError(msg, "info");
    };
    const next = shareChain.then(run, run);
    shareChain = next.catch(() => {});
    return next;
  }

  async function pickBookFiles(multiple: boolean): Promise<string[]> {
    if (!isTauri()) return [];
    const { open } = await import("@tauri-apps/plugin-dialog");
    const sel = await open({
      multiple,
      directory: false,
      title: i18n.t("library.pickTitle"),
      filters: [{ name: i18n.t("library.pickFilter"), extensions: ["pdf", "epub"] }],
    });
    if (!sel) return [];
    return Array.isArray(sel) ? sel : [sel];
  }

  /**
   * Kapak adresini kaydet. Aynı kitap için iki yükleme yarışırsa (içe aktarma sonrası + raf
   * açılışı) ilk adres kalır, yenisi hemen bırakılır: sahipsiz blob adresi birikmesin.
   */
  function putCover(id: string, url: string): void {
    if (get().libraryCovers[id]) {
      URL.revokeObjectURL(url);
      return;
    }
    set((st) => ({ libraryCovers: { ...st.libraryCovers, [id]: url } }));
  }

  async function revokeCover(id: string): Promise<void> {
    const url = get().libraryCovers[id];
    if (!url) return;
    URL.revokeObjectURL(url);
    set((st) => {
      const next = { ...st.libraryCovers };
      delete next[id];
      return { libraryCovers: next };
    });
  }

  /**
   * Alışkanlıkları kasadan yeniden oku (senkron ya da başka cihaz dosyayı değiştirmiş olabilir).
   * Kasa değiştiyse eski kasanın turları önce ekrandan kalkar.
   */
  async function refreshHabits(): Promise<void> {
    if (habitVaultOf !== backend) {
      habitGen++;
      habitVault = null;
      habitVaultOf = null;
      set({ habits: [], habitsLoaded: false, habitBroken: [], habitDetailId: null });
    }
    try {
      await get().habitLoad();
    } catch (err) {
      console.error("[habit] alışkanlıklar okunamadı:", err);
    }
  }

  /** Alışkanlık kaydı/silme hatası: bildir, diskteki doğruya dön. `quiet`: ileti pencerede gösterilecek. */
  async function habitFailed(e: unknown, quiet = false): Promise<void> {
    if (e instanceof HabitVaultChanged) return; // yeni kasa refreshHabits ile zaten okunuyor
    console.error("[habit] kaydedilemedi:", e);
    habitGen++;
    void get().habitLoad().catch(() => {});
    if (!quiet) await notifyError(i18n.t("habit.saveError", { detail: errText(e) }));
  }

  /**
   * Turları bellekte hemen güncelle, sonra sırayla diske yaz. Değişmeyen tur yazılmaz.
   * Yazma anında kasa değişmişse (başka kasaya geçildi) eski kasaya yazılmaz.
   * `rethrow`: pencereden gelen kayıtta hata bildirim yerine HabitSaveError olarak fırlatılır;
   * pencere açık kalır ve iletiyi kendisi gösterir (LOM-63). Bellek yine diskteki doğruya döner.
   * Kasa değiştiyse hata sayılmaz: fırlatılmaz, false döner; pencere sessizce kapanır (LOM-67).
   */
  async function habitCommit(changed: Habit[], rethrow = false): Promise<boolean> {
    if (changed.length === 0) return true;
    const src = backend;
    habitGen++;
    const ids = new Set(changed.map((h) => h.id));
    const before = new Map(get().habits.filter((h) => ids.has(h.id)).map((h) => [h.id, h]));
    const rest = get().habits.filter((h) => !ids.has(h.id));
    set({ habits: [...rest, ...changed].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)) });
    try {
      await queueHabitOp(async () => {
        if (backend !== src || habitVaultOf !== src || !habitVault) throw new HabitVaultChanged("Kasa değişti");
        for (const h of changed) await saveHabit(src, h, habitVault);
      });
      return true;
    } catch (e) {
      // İyimser değişikliği hemen geri al: disk de okunamazsa (habitLoad düşer) bellek yazılmamış
      // hâlde kalmasın; yoksa pencerede yeniden "Kaydet" değişiklik yok sanıp kapanırdı (LOM-63).
      // Bu arada başka bir kayıt aynı turu değiştirdiyse ona dokunulmaz.
      const mine = new Set(changed);
      set((st) => ({
        habits: st.habits.flatMap((h) => (mine.has(h) ? (before.has(h.id) ? [before.get(h.id)!] : []) : [h])),
      }));
      await habitFailed(e, rethrow);
      if (rethrow && !(e instanceof HabitVaultChanged)) throw new HabitSaveError(i18n.t("habit.saveError", { detail: errText(e) }));
      return false;
    }
  }

  const habitById = (id: string) => get().habits.find((h) => h.id === id) ?? null;
  const habitToday = () => habitDayKey(new Date());

  /** Okuyucuda ekranda bekleyen sayfa (LOM-93); kalıcı değil. */
  let readingDwell: ReadingDwell | null = null;

  /** Okuyucuda süren aktif okuma saati (LOM-87); kalıcı değil. */
  let readClock: ReadClock | null = null;
  /** Henüz istatistiğe yazılmamış okuma saniyeleri (her etkinlikte ayar kaydı yazılmasın). */
  let pendingReadSecs: { bookId: string; seconds: number } | null = null;
  /** Bekleyen saniyeler bu kadarı aşınca istatistiğe yazılır. */
  const READ_SECS_COMMIT = 30;

  /** İstatistiğe bugün için sayfa/süre ekle; eski günler budanır. */
  function statsCredit(bookId: string, add: { pages?: number; seconds?: number }): void {
    const today = habitToday();
    const cur = get().readingStats;
    const next = pruneReadingStats(readingStatsAdd(cur, today, bookId, add), today);
    if (next !== cur) set({ readingStats: next });
  }

  function commitReadSecs(): void {
    const p = pendingReadSecs;
    pendingReadSecs = null;
    if (p && p.seconds > 0) statsCredit(p.bookId, { seconds: p.seconds });
  }

  function addReadSecs(credit: { bookId: string; seconds: number } | null): void {
    if (!credit || credit.seconds <= 0) return;
    if (pendingReadSecs && pendingReadSecs.bookId !== credit.bookId) commitReadSecs();
    pendingReadSecs = { bookId: credit.bookId, seconds: (pendingReadSecs?.seconds ?? 0) + credit.seconds };
    if (pendingReadSecs.seconds >= READ_SECS_COMMIT) commitReadSecs();
  }

  function readActivity(bookId: string): void {
    const { next, credit } = readClockStep(readClock, bookId, Date.now());
    readClock = next;
    addReadSecs(credit);
  }

  /**
   * Oturan sayfayı kütüğe yaz; bugün ilk kez görüldüyse okuma istatistiğine (LOM-87) bir sayfa
   * ekle ve hedefli alışkanlık turlarına işle. İstatistik alışkanlıktan bağımsızdır; aynı sayfa
   * ikisinde de en çok bir kez sayılır (karar ortak kütükten).
   */
  function settleReading(u: ReadingSettled | null): void {
    if (!u) return;
    const s = get();
    if (!s.features.library) return;
    const today = habitToday();
    const { log, fresh } = readingSettleNewUnit(s.readingLog, today, u);
    if (log !== s.readingLog) set({ readingLog: log });
    if (!fresh) return;
    statsCredit(fresh.bookId, { pages: 1 });
    if (!s.features.habits) return;
    const apply = () => {
      const changed = habitApplyReading(get().habits, fresh.bookId, 1, today);
      if (changed.length) void habitCommit(changed);
    };
    if (get().habitsLoaded) apply();
    else
      // Turlar henüz okunmadı: sayfa kütükte "görüldü" oldu, alışkanlığa yükleme bitince işlenir.
      void get()
        .habitLoad()
        .then(() => {
          if (get().habitsLoaded && get().features.habits) apply();
        })
        .catch(() => {});
  }

  /**
   * Yeni tur açılırken eskisi hâlâ sürüyorsa (mühürlü değil) bırakılır: iki aktif kopya kalmasın.
   * habitCommit'e yeni turdan SONRA verilir: ikinci yazım düşerse en kötü iki canlı tur kalır
   * (Süren tura geç ile çözülür); eski tur bırakılıp yeni tur hiç oluşmamış olmaz.
   */
  const retire = (h: Habit, today: string): Habit[] =>
    h.status === "active" && !habitIsFinished(h, today) && !habitIsSealed(h, today) ? [quitHabit(h, Date.now())] : [];

  /** Aynı soyda bu turdan sonra açılmış ve süren bir tur var mı (çift tıklama iki tur açmasın). */
  const hasNewerLive = (h: Habit, today: string) =>
    get().habits.some(
      (x) => x.id !== h.id && x.lineageId === h.lineageId && x.createdAt >= h.createdAt && !habitIsFinished(x, today),
    );

  /**
   * Tekrar listelerini kasadan yeniden oku (senkronla gelen değişiklik görünsün).
   * Okuma başarısızsa eldeki listeler kalır: listeler kaybolup ilerlemeleri atılmasın.
   */
  async function reloadSrsLists(fresh = false): Promise<boolean> {
    try {
      const loaded = await loadLists(backend);
      srsListVault = { raw: loaded.raw, broken: loaded.broken };
      set({ srsLists: loaded.lists });
      return true;
    } catch (err) {
      console.error("[srs] tekrar listeleri okunamadı:", err);
      // Kasa değiştiyse eski kasanın listeleri kalmasın (durumlarını keepListStates korur).
      if (fresh) {
        srsListVault = null;
        set({ srsLists: [] });
      }
      return false;
    }
  }

  /** Açık kitaptaki çizimi kitabın Tekrar listesine ekle (LOM-91). Sırayla çağrılır (reviewChain). */
  async function highlightToReview(hlId: string): Promise<"added" | "exists" | null> {
    const book = bookById(get().readerBookId);
    const h = book?.highlights.find((x) => x.id === hlId);
    if (!book || !h) return null;
    try {
      // Karar vermeden önce listeleri diskten oku: başka cihazdan gelen ya da değişen liste
      // dosyası eski bellekle ezilmesin. Okunamazsa yazma (saveList yalnız hiç okunmamış dosyayı korur).
      if (!get().srsLoaded) await get().srsLoad();
      else if (!(await reloadSrsLists())) throw new Error("Tekrar listeleri okunamadı");
      if (!srsListVault) throw new Error("Tekrar listeleri okunamadı");
      const id = bookListId(book.id);
      const current = get().srsLists.find((l) => l.id === id) ?? newBookReviewList(book, Date.now());
      const res = addHighlightRow(current, book, h, libraryNoteLabels());
      if (!res.added) return "exists";
      await get().srsListSave(res.list);
      return "added";
    } catch (e) {
      console.error("[library] Tekrar kartı kaydedilemedi:", e);
      await notifyError(i18n.t("library.review.saveError", { detail: e instanceof Error ? e.message : String(e) }));
      return null;
    }
  }

  /** Bütün kartları (notlar + tekrar listeleri) topla ve kayıtlı durumlarla eşleştir.
   *  Bu kasanın ayarı henüz okunmadıysa hiçbir şey yapmaz (`skipped`, LOM-73). */
  function rebuildSrsCards(cfg: SrsSettings, saved: Record<string, SrsState>, lists: ReviewList[]) {
    return rebuildSrs({
      settingsKnown: srsSettingsKnown && srsSettingsOf === backend,
      cfg,
      contents: get().noteContents,
      lists,
      saved,
    });
  }

  /** Ayar değişince (açma/kapama, işaretleme biçimi, hariç klasör) kartları yeniden çıkar. */
  async function regatherSrsCards(cfg: SrsSettings, src: VaultBackend): Promise<void> {
    // Kart durumları bu kasa için henüz yüklenmediyse (ayar notlardan önce okunur) toplama:
    // boş durumla diske yazılır ve ilerleme silinirdi. srsLoad kartları güncel ayarla zaten toplar.
    if (!get().srsLoaded || srsStatesOf !== src || backend !== src) return;
    const r = rebuildSrsCards(cfg, get().srsStates, get().srsLists);
    if (r.skipped) return;
    set({ srsCards: r.cards, srsStates: r.states });
    if (cfg.enabled && r.cards.length > 0 && backend === src) await saveStates(src, r.states, get().srsDaily);
  }

  /** Kartları etkileyen ayarlar değişti mi. */
  const srsCardsAffected = (a: SrsSettings, b: SrsSettings) =>
    a.enabled !== b.enabled || JSON.stringify(a.syntax) !== JSON.stringify(b.syntax) ||
    JSON.stringify(a.excluded) !== JSON.stringify(b.excluded);

  function clearSrsSettingsRetry(): void {
    if (srsSettingsRetry) clearTimeout(srsSettingsRetry);
    srsSettingsRetry = null;
  }

  /**
   * Geçerli backend'in Tekrar ayarını sahiplen: kasa değiştiyse eski kasanın ayarı ekrandan kalkar,
   * okunana kadar "yükleniyor" görünür. Ardından okuma başlar (beklenmez; notlar paralel yüklenir).
   */
  function claimSrsSettings(): void {
    if (srsSettingsOf !== backend) {
      srsSettingsOf = backend;
      srsSettingsRaw = undefined;
      srsSettingsKnown = false;
      srsSettingsSeq++;
      clearSrsSettingsRetry();
      set({ srsSettings: { ...SRS_DEFAULTS }, srsSettingsStatus: "loading", srsSettingsError: null });
    }
    void srsReadSettings();
  }

  /**
   * Tekrar ayar dosyasını oku ve sonucu uygula (LOM-71). Değişmeyen dosyaya dokunulmaz, dışarıdan
   * (senkron, başka cihaz) değişen benimsenir. Okunamazsa bellekteki ayar DEĞİŞMEZ, uyarı görünür
   * ve zamanlayıcıyla yeniden denenir. Sahiplenilmemiş backend okunmaz (bkz. claimSrsSettings).
   */
  async function srsReadSettings(): Promise<void> {
    const src = backend;
    if (srsSettingsOf !== src) return;
    const seq = ++srsSettingsSeq;
    const read = await readSettings(src);
    // Kasa değişti, daha yeni okuma başladı ya da arada yazım oldu: bu sonuç bayat.
    if (backend !== src || srsSettingsOf !== src || seq !== srsSettingsSeq || srsSettingsWriting > 0) return;
    const d = resolveSettingsRead(read, srsSettingsRaw);
    if (d.action === "error") {
      console.error("[srs] Tekrar ayarları okunamadı:", d.detail);
      set({ srsSettingsStatus: "error", srsSettingsError: d.detail });
      if (!srsSettingsRetry) {
        srsSettingsRetry = setTimeout(() => {
          srsSettingsRetry = null;
          void srsReadSettings();
        }, SRS_SETTINGS_RETRY_MS);
      }
      return;
    }
    clearSrsSettingsRetry();
    if (d.action === "keep") {
      srsSettingsKnown = true;
      if (get().srsSettingsStatus !== "ready") set({ srsSettingsStatus: "ready", srsSettingsError: null });
      return;
    }
    const prev = get().srsSettings;
    // İlk benimsemede kartlar her zaman yeniden toplanır: o ana dek ayar bilinmediği için
    // toplama yapılmamıştı (LOM-73).
    const first = !srsSettingsKnown;
    srsSettingsRaw = d.raw;
    srsSettingsKnown = true;
    set({ srsSettings: d.settings, srsSettingsStatus: "ready", srsSettingsError: null });
    if (first || srsCardsAffected(prev, d.settings)) await regatherSrsCards(d.settings, src);
  }

  /**
   * Kartları notlardan yeniden çıkar ve kayıtlı durumlarla eşleştir.
   * Diske YALNIZCA modül açıkken yazar — kapalıyken kasada Tekrar/ klasörü oluşmaz.
   */
  async function refreshSrs(): Promise<void> {
    try {
      const vault = get().vaultPath;
      if (!get().srsLoaded || srsVault !== vault) {
        srsVault = vault;
        await get().srsLoad();
        return;
      }
      // Ayar her yenilemede yeniden okunur: senkron dosyayı değiştirdiyse benimsenir, önceki
      // okuma düştüyse yeniden denenir (LOM-71). Okunamazsa bellekteki ayar kalır.
      await srsReadSettings();
      const cfg = get().srsSettings;
      await reloadSrsLists();
      // Ayar okunmadıysa kartlara ve durumlara dokunulmaz, diske yazılmaz (LOM-73).
      const r = rebuildSrsCards(cfg, get().srsStates, get().srsLists);
      if (r.skipped) return;
      set({ srsCards: r.cards, srsStates: r.states });
      if (cfg.enabled && r.changed && r.cards.length > 0) await saveStates(backend, r.states, get().srsDaily);
    } catch (err) {
      console.error("[srs] kartlar tazelenemedi:", err);
    }
  }

  /**
   * Bekleyen taslağı (debounce'lu autosave henüz yazmadıysa) MEVCUT backend'e yaz.
   * Kasa değişmeden ve dosya taşınmadan önce çağrılır: aksi halde bekleyen autosave
   * ya yeni kasaya ya da artık var olmayan eski yola yazardı (veri kaybı).
   */
  /**
   * Bekleyen çizim kaydı (LOM-6). Ekranın içinde değil store'da tutulur: ekran kapanırken,
   * pencere kapanırken, uygulama arka plana alınırken ve çizim yeniden adlandırılmadan önce
   * flushDraft bunu da boşaltır. Yol kayıt SIRAYA ALINIRKEN sabitlenir; gecikme dolduğunda
   * aktif çizim değişmiş olsa bile sahne yalnız kendi dosyasına yazılır.
   */
  let pendingDraw: { path: string; json: string } | null = null;
  let drawTimer: ReturnType<typeof setTimeout> | null = null;
  // Kuyruğa her girişte artar. Başarısız kayıt yalnız ARKASINDAN hiç kayıt girmediyse geri
  // konur: "kuyruk boş" tek başına yetmez — arkadan gelen daha yeni kayıt başka bir boşaltmayla
  // çoktan alınıp yazılmış olabilir, eskisini geri koymak onu sonra ezerdi (LOM-18 incelemesi).
  let drawSeq = 0;
  /** Başlamış ve henüz bitmemiş çizim yazmaları (LOM-30). */
  const drawWrites = createInFlight();

  /** Son başarısız otomatik kayıt: şeritteki "Yeniden dene" bunu tekrarlar (LOM-20).
   *  `seq`: çizimde yazmanın BAŞLADIĞI andaki kuyruk sayacı (daha yeni sahneyi ezmemek için). */
  let lastFailedWrite: { kind: WriteErrorKind; path: string; content: string; seq: number } | null = null;
  /** Her çizim yolu için kuyruğa en son girilen sayaç (bkz retryWrite). */
  const drawSeqByPath = new Map<string, number>();

  /** Otomatik kayıt hatasını şeride işler. Pencere açmaz; aynı hata sürerken yalnız sayaç artar. */
  function reportWriteError(kind: WriteErrorKind, path: string, content: string, e: unknown, seq = 0): void {
    console.error(`[kayıt] ${path} yazılamadı:`, e);
    lastFailedWrite = { kind, path, content, seq };
    const detail = errorDetail(e);
    set({
      writeError: recordWriteError(get().writeError, { code: classifyWriteError(detail), detail, kind, path }, Date.now()),
    });
  }

  /** Hatalı dosyanın başarılı yazması şeridi kaldırır. Başka bir dosyanın yazılabilmesi
   *  yetmez: o dosya hâlâ kaydedilmemiş olabilir (tek dosyada izin sorunu). */
  function clearWriteError(path: string): void {
    const w = get().writeError;
    if (!w || w.path !== path) return;
    lastFailedWrite = null;
    set({ writeError: null });
  }

  async function writeDraw(target: string, json: string): Promise<boolean> {
    // Yalnız GERÇEK bir çizim dosyasına yaz: hedef arada silinmiş/yeniden adlandırılmışsa
    // sahnesi eski yola yeniden yazılıp hayalet dosya doğardı.
    if (!get().notes.some((n) => n.path === target && n.kind === "draw")) return true;
    // Aynı içerik yeniden yazılmaz (NOTE_SAFETY kural 5): Excalidraw açılışta da onChange verir.
    if (get().noteContents[target] === json) return true;
    const seq = drawSeq;
    try {
      await backend.writeNote(target, json);
    } catch (e) {
      // Pencere AÇILMAZ (LOM-20): açılan pencere odağı alıp verince Excalidraw yeniden
      // onChange veriyor, kayıt yine düşüyor ve pencereler üst üste birikiyordu.
      reportWriteError("draw", target, json, e, seq);
      return false;
    }
    clearWriteError(target);
    set((s) => ({ noteContents: { ...s.noteContents, [target]: json } }));
    return true;
  }

  async function flushDraw(): Promise<boolean> {
    if (drawTimer) clearTimeout(drawTimer);
    drawTimer = null;
    const p = pendingDraw;
    const seq = drawSeq;
    pendingDraw = null;
    if (p) {
      void drawWrites.track(
        writeDraw(p.path, p.json).then((ok) => {
          // Yazılamadıysa kayıt kuyruğa geri konur: sonraki boşaltma (ekrandan çıkış, kapanış,
          // yeniden deneme) yine yazmayı dener. Arkadan yeni bir kayıt girdiyse (yazılmış ya da
          // bekliyor olsun) eskisi geri KONMAZ — daha yeni sahne eskisiyle ezilmesin.
          if (!ok && pendingDraw === null && drawSeq === seq) pendingDraw = p;
          return ok;
        })
      );
    }
    // Yalnız bu çağrının yazması değil, önceki boşaltmaların hâlâ süren yazmaları da beklenir
    // (LOM-30): yoksa ikinci çağrı ilk yazma bitmeden "kaydedildi" der, kasa değişimi ve
    // kapanış korumasız ilerler.
    return drawWrites.settle();
  }

  function queueDrawSave(path: string, json: string): void {
    // Başka bir çizimin kaydı bekliyorsa önce o kendi dosyasına yazılır.
    if (pendingDraw && pendingDraw.path !== path) void flushDraw();
    pendingDraw = { path, json };
    drawSeq++;
    drawSeqByPath.set(path, drawSeq);
    if (drawTimer) clearTimeout(drawTimer);
    drawTimer = setTimeout(() => void flushDraw(), 700);
  }

  async function flushDraft(opts?: { quiet?: boolean }): Promise<boolean> {
    const quiet = opts?.quiet === true;
    // Değerler ŞİMDİ yakalanır: çağıran hemen ardından aktif notu değiştirebilir
    // (openNote/closeTab) — yazma o zaman bile DOĞRU dosyaya, doğru metinle gider.
    const s = get();
    // Bekleyen çizim kaydı da boşaltılır (kasa değişimi, kapanış, yeniden adlandırma).
    // flushDraw bekleyen kaydı da eşzamanlı olarak alır; sıra bozulmaz.
    const drawDone = flushDraw();
    const noteOk = await flushNoteDraft(s, quiet);
    return (await drawDone) && noteOk;
  }

  // Günlük gezinme durumu (bkz. stepDay): bekleyen gün sayısı + tek döngü bayrağı.
  let stepPending = 0;
  let stepAbs: Date | null = null; // "Bugün" gibi mutlak hedef; gösterilen günden bağımsız
  let stepRunning = false;

  /** Açık not "Günlük/…/YYYY-MM-DD…md" ise yolu, değilse null. */
  function dailyNotePathOf(path: string | null): string | null {
    return path && path.startsWith(`${DAILY_DIR}/`) && dailyDateOfPath(path) ? path : null;
  }

  /** Günün günlük notunu (yoksa seçili şablonla) oluşturur; yolunu döner. goToDate ile ortak. */
  async function ensureDailyFor(date: Date): Promise<string> {
    const path = dailyPathFor(date);
    if (!(await backend.exists(path))) {
      const folder = path.split("/").slice(0, -1).join("/");
      if (folder) await backend.ensureDir(folder);
      await backend.writeNote(path, await renderDailyTemplate(backend, date, templatePathFor(get().dailyTemplate)));
    }
    return path;
  }

  /** Bekleyen gün sürmelerini tek döngüde sırayla işler (stepDay + "Bugün" aynı yolu kullanır). */
  async function runSteps(): Promise<void> {
    if (stepRunning) return;
    stepRunning = true;
    try {
      while (stepPending !== 0 || stepAbs) {
        const n = stepPending;
        const abs = stepAbs;
        stepPending = 0;
        stepAbs = null;
        const cur = dailyNotePathOf(get().screen === "editor" ? get().activeNote : null);
        const base = abs ? localISO(abs) : cur && dailyDateOfPath(cur);
        const target = base ? addDaysISO(base, n) : undefined;
        const date = target ? isoToLocalDate(target) : undefined;
        if (date) await openDailyInPlace(date);
      }
    } finally {
      stepRunning = false;
    }
  }

  /** Günün notunu AÇIK SEKMENİN yerine açar (sabitli sekme korunur, yeni sekme açılır). */
  async function openDailyInPlace(date: Date): Promise<void> {
    const from = get().activeNote;
    const path = await ensureDailyFor(date);
    if (path === from) return;
    await loadFromBackend();
    // Beklerken kullanıcı başka sekmeye geçtiyse yanlış sekme değiştirilmesin: yalnız normal aç.
    const switched = get().activeNote !== from;
    const before = get().openTabs;
    await get().openNote(path);
    const st = get();
    // openNote reddedildiyse (taslak yazılamadı) sekmelere dokunma.
    if (switched || st.activeNote !== path || !from || st.pinnedTabs.includes(from) || !st.openTabs.includes(from)) return;
    const next = before.includes(path)
      ? st.openTabs.filter((p) => p !== from)
      : st.openTabs.filter((p) => p !== path).map((p) => (p === from ? path : p));
    set({ openTabs: next });
  }

  /**
   * Açık notu TERK ETMEDEN önce taslağı diske yazar (LOM-7). Yazma bitene kadar beklenir;
   * bu sırada kullanıcı yazmaya devam ettiyse yeni hali de yazılır. `false` = yazılamadı:
   * çağıran notu değiştirmemeli, yoksa taslak (kullanıcının metni) bellekte de kaybolur.
   */
  async function leaveDraft(): Promise<boolean> {
    for (let i = 0; i < 5; i++) {
      const before = get();
      if (!(await flushDraft())) {
        // Kullanıcının eylemi (not/sekme değiştirme, taşıma) kayıt yüzünden durdu: şeridi
        // kapatmış olsa bile nedenini görsün.
        const w = get().writeError;
        if (w?.dismissed) set({ writeError: { ...w, dismissed: false } });
        return false;
      }
      const after = get();
      if (after.draftPath !== before.draftPath || after.draft === before.draft) return true;
    }
    return true;
  }

  async function flushNoteDraft(s: AppState, quiet = false): Promise<boolean> {
    const p = s.draftPath;
    const text = s.draft;
    if (!p || p !== s.activeNote) return true; // sahipsiz taslak asla yazılmaz (NOTE_SAFETY)
    if (text === s.noteContents[p]) return true;
    if (!s.notes.some((n) => n.path === p && n.kind === "note")) return true;
    if (s.draftConflict?.path === p) {
      // Dış değişiklik çakışması sürüyor: taslak asıl dosyaya YAZILMAZ (dıştakini ezerdi).
      // Kullanıcı notu terk ediyor (sekme, kasa, kapanış) — taslak ayrı kopya not olur.
      try {
        await saveDraftCopy(p, text);
        return true;
      } catch (e) {
        if (!quiet) await notifyError(i18n.t("errors.saveNote", { detail: errText(e) }));
        return false;
      }
    }
    try {
      draftWriteGen++;
      await backend.writeNote(p, text);
      draftWriteGen++;
      clearWriteError(p);
      set((st) => ({ noteContents: { ...st.noteContents, [p]: text } }));
      return true;
    } catch (e) {
      // Pencere yerine şerit (LOM-20); kasa değişimi gibi kullanıcı eylemleri `false`
      // sonucuna bakıp kendi penceresini açar.
      reportWriteError("note", p, text, e);
      // Sonuç DÖNDÜRÜLÜR: çağıran bunu bilmeden devam edip taslağı temizlerse
      // kullanıcı önce "kaydedilemedi" uyarısını görüyor, hemen ardından
      // yazdığı metni de kaybediyordu.
      return false;
    }
  }

  /**
   * Çakışmadaki taslağı asıl dosyanın yanına benzersiz adlı bir kopya olarak yazar ve
   * editörü diskteki (dış) sürüme çevirir. Var olan hiçbir dosyanın üzerine yazılmaz.
   */
  async function saveDraftCopy(p: string, text: string): Promise<string> {
    const copy = await conflictCopyPath(
      p,
      conflictStamp(),
      async (c) => get().notes.some((n) => n.path === c) || (await backend.exists(c))
    );
    await backend.writeNote(copy, text);
    const st = get();
    if (st.draftPath === p) {
      const disk = st.draftConflict?.path === p ? st.draftConflict.disk : st.noteContents[p] ?? "";
      set({
        draft: disk,
        draftEpoch: st.draftEpoch + 1,
        draftConflict: null,
        noteContents: { ...st.noteContents, [p]: disk },
      });
    }
    await loadFromBackend();
    return copy;
  }

  /**
   * Ses dosyası yolu değişince/silinince embed referanslarını TÜM notlarda dönüştür.
   * NOTE_SAFETY: her not yalnız KENDİ dönüştürülmüş içeriğiyle yazılır (çapraz sızıntı yok);
   * draft'ın sahibi dosya (draftPath) değiştiyse draft da AYNI dönüşümle güncellenir — böylece
   * bekleyen autosave, dönüşümü geri almaz.
   */
  async function rewriteAudioRefs(transform: (content: string) => string): Promise<void> {
    const s = get();
    const changed: string[] = [];
    for (const [p, c] of Object.entries(s.noteContents)) {
      const next = transform(c);
      if (next !== c) {
        await backend.writeNote(p, next);
        changed.push(p);
      }
    }
    const st = get();
    if (st.draftPath && changed.includes(st.draftPath)) set({ draft: transform(st.draft) });
    if (changed.length) await loadFromBackend();
  }

  /** Dosya adı için güvenli taban ad (yol ayraçları/markdown köşelileri temizlenir). */
  function sanitizeAudioName(name: string): string {
    return name.replace(/[\\/:*?"<>|[\]#^]/g, "-").trim();
  }

  /** Çöp kutusunu yükle; saklama süresi (30 gün) dolmuş kayıtları kalıcı sil. */
  async function refreshTrash() {
    try {
      let entries = await backend.listTrash();
      const now = Date.now();
      const expired = entries.filter((e) => isExpired(e.deletedAt, now));
      if (expired.length > 0) {
        await Promise.all(expired.map((e) => backend.purgeTrashItem(e.trashName).catch(() => {})));
        entries = entries.filter((e) => !isExpired(e.deletedAt, now));
      }
      set({ trash: entries });
    } catch {
      set({ trash: [] });
    }
  }

  function reportGcalAuthExpired() {
    if (get().gcalStatus === "authExpired") return;
    set({ gcalStatus: "authExpired" });
    void notifyError(i18n.t("gcal.authExpired"));
  }

  /** Okuma ya da yetki yenileme sonucunu durum satırına işle (hata yoksa kendi uyarısını kaldırır). */
  function reportGcalPull(e?: unknown) {
    const error = e === undefined ? null : i18n.t("gcal.partial", { detail: errText(e) });
    const current = get().gcalStatus;
    const next = gcalStatusAfterPull(current, gcalPullError, error);
    gcalPullError = error;
    if (next !== current) set({ gcalStatus: next });
  }

  /** Geçerli Google access token döndür; süresi dolduysa refresh et. Bağlantı yoksa null. */
  async function ensureGcalAccess(): Promise<string | null> {
    const s = get();
    const tok = s.gcalTokens;
    if (!tok) return null;
    const fresh = s.gcalExpiresAt != null && Date.now() < s.gcalExpiresAt - 60_000;
    if (fresh) return tok.access_token;
    const refreshToken = tok.refresh_token;
    if (!refreshToken) return tok.access_token; // refresh yoksa eldekiyle dene
    if (gcalRefreshInFlight?.tokens === tok) return gcalRefreshInFlight.result;
    const result = (async () => {
      try {
        // Mobil: secret'sız PKCE refresh (platform client id ile); masaüstü: secret'lı.
        const next = get().platformMobile
          ? await gcal.refreshPkce(mobileClientId(get().platformOs), refreshToken)
          : await gcal.refresh(refreshToken);
        if (get().gcalTokens !== tok) return null;
        set({ gcalTokens: next, gcalExpiresAt: Date.now() + next.expires_in * 1000 });
        return next.access_token;
      } catch (e) {
        if (get().gcalTokens !== tok) return null;
        if (isGcalAuthError(e)) {
          reportGcalAuthExpired();
          return null;
        }
        // Geçici ağ hatasında yalnız süresi dolmamış erişim bilgisiyle devam et.
        if (s.gcalExpiresAt != null && Date.now() < s.gcalExpiresAt) return tok.access_token;
        reportGcalPull(e);
        return null;
      }
    })().finally(() => {
      if (gcalRefreshInFlight?.tokens === tok) gcalRefreshInFlight = null;
    });
    gcalRefreshInFlight = { tokens: tok, result };
    return result;
  }

  function gcalWindow(extraMonth?: GcalMonth) {
    const months = gcalViewMonth ? [gcalViewMonth] : [];
    if (extraMonth) months.push(extraMonth);
    return gcalPullWindow(new Date(), months);
  }

  /** Çekilen etkinlikleri, onlardan çıkan takvim maddelerini ve liste görünümlerini birlikte yaz. */
  function applyGcalEvents(events: GEvent[]) {
    const s = get();
    const gcalTasks = gcalEventTasks(gcalTaskEvents(events, new Date()));
    gcalEventsGen++;
    set({ gcalEvents: events, gcalTasks, ...taskViews(s.parsedTasks, gcalTasks, s.taskOrder) });
  }

  async function pullGcalEvents() {
    const s = get();
    if (!s.features.calendar || !s.gcalTokens) return;
    const calId = s.gcalCalendarId ?? "primary";
    const calendarGen = gcalCalendarGen;
    const viewMonth = gcalViewMonth;
    const isCurrent = () => calendarGen === gcalCalendarGen
      && (get().gcalCalendarId ?? "primary") === calId
      && get().features.calendar && !!get().gcalTokens;
    set({ gcalLastPullAt: Date.now() });
    try {
      const token = await ensureGcalAccess();
      if (!token || !isCurrent() || viewMonth !== gcalViewMonth) return;
      const { timeMin, timeMax } = gcalWindow();
      const gen = gcalEventsGen;
      const events = await gcal.listEvents(token, calId, timeMin, timeMax);
      if (!isCurrent() || viewMonth !== gcalViewMonth) return;
      if (gen !== gcalEventsGen) {
        gcalPullQueued = true;
        return;
      }
      applyGcalEvents(events.filter((e) => !e.loomen));
      reportGcalPull();
    } catch (e) {
      if (!isCurrent()) return;
      if (isGcalAuthError(e)) reportGcalAuthExpired();
      else reportGcalPull(e); // eldeki liste kalır, eski olabileceği ayarlarda görünür
    }
  }

  /** Görevi kimliğinin parçalarıyla bul: önce kasa görevleri, sonra takvim maddeleri. */
  function findTask(file: string, line: number): ParsedTask | undefined {
    const s = get();
    const hit = (p: ParsedTask) => p.file === file && p.line === line;
    return s.parsedTasks.find(hit) ?? s.gcalTasks.find(hit);
  }

  /**
   * Takvim maddesini Google'daki etkinlik açıklamasına geri yaz: yalnız o satırın işareti
   * ve/veya metni değişir. Loomen'in gördüğü hal Google'daki açıklamayla uyuşmuyorsa
   * yazılmaz, yeniden eşitlenir. Yazılamazsa yerel liste değişmez.
   */
  async function gcalPatchItem(
    file: string,
    line: number,
    makePatch: (t: ParsedTask) => { done?: boolean; text?: string } | null
  ) {
    const task = get().gcalTasks.find((p) => p.file === file && p.line === line);
    const eventId = gcalEventIdOf(file);
    if (!task || !eventId) return;
    const patch = makePatch(task);
    if (!patch) return;
    const calendarGen = gcalCalendarGen;
    const calId = get().gcalCalendarId ?? "primary";
    const taskDate = task.due ? isoToLocalDate(task.due) : undefined;
    const taskMonth = taskDate && { y: taskDate.getFullYear(), m: taskDate.getMonth() };
    const token = await ensureGcalAccess();
    if (calendarGen !== gcalCalendarGen) return;
    if (!token) {
      if (get().gcalStatus !== "authExpired") await notifyError(i18n.t("gcal.needAuth"));
      return;
    }
    // Yazmadan önce Google'daki GÜNCEL açıklama alınır: PATCH açıklamanın tamamını gönderir;
    // bellekteki (en çok 5 dk eski) kopyadan yazılsaydı arada telefondan yapılan değişiklik silinirdi.
    let events: GEvent[];
    try {
      const { timeMin, timeMax } = gcalWindow(taskMonth);
      events = (await gcal.listEvents(token, calId, timeMin, timeMax)).filter((e) => !e.loomen);
    } catch (e) {
      if (calendarGen !== gcalCalendarGen) return;
      if (isGcalAuthError(e)) set({ gcalStatus: "authExpired" });
      await notifyError(i18n.t("errors.gcalItem", { detail: errText(e) }));
      return;
    }
    if (calendarGen !== gcalCalendarGen) return;
    const ev = events.find((e) => e.id === eventId);
    // Açık ay değişmiş olabilir. Yalnız bu etkinliği güncelle, diğer günlerin listesini koru.
    const applyItem = (event?: GEvent) => {
      if (calendarGen !== gcalCalendarGen) return;
      applyGcalEvents(get().gcalEvents.flatMap((current) =>
        current.id === eventId ? (event ? [event] : []) : [current],
      ));
    };
    const desc = ev?.description ?? "";
    const next = ev
      ? patchDescriptionItem(desc, line, patch, { text: task.description, done: task.done })
      : null;
    if (!ev || next === null) {
      // Madde arada Google'da değişmiş (ya da etkinlik yok): yanlış satıra yazma, güncel hali göster.
      applyItem(ev);
      await notifyError(i18n.t("errors.taskStale"));
      return;
    }
    if (next === desc) {
      applyItem(ev);
      return;
    }
    try {
      await gcal.upsertEvent(token, calId, ev.id, { description: next });
    } catch (e) {
      if (calendarGen !== gcalCalendarGen) return;
      if (isGcalAuthError(e)) set({ gcalStatus: "authExpired" });
      await notifyError(i18n.t("errors.gcalItem", { detail: errText(e) }));
      return;
    }
    applyItem({ ...ev, description: next });
  }

  return {
    theme: "light",
    screen: "planner",
    layout: "timeline",
    lang: "tr",
    editorTab: "daily",
    accent: ACCENTS[0],
    editorSettings: { livePreview: true, lineNumbers: false, spellCheck: true, fullWidth: true },
    dailyTemplate: "Günlük",
    quickText: "",
    selectedDay: Number(todayISO().slice(8, 10)),

    leftCollapsed: false,
    rightCollapsed: false,
    rightWidth: RIGHT_PANEL_DEFAULT,
    leftWidth: LEFT_PANEL_DEFAULT,
    sideCardOrder: [...DEFAULT_SIDE_CARD_ORDER],
    features: { ...DEFAULT_FEATURES },
    modulesView: "grid",
    modulesInstalled: {},
    moduleDetailId: null,
    focusExpanded: false,

    vaultPath: null,
    vaults: [],
    tabsByVault: {},
    notes: [],
    trash: [],
    groups: [],
    unplannedTasks: [],
    counts: { yapilacak: 0, geciken: 0, planlanmamis: 0 },
    parsedTasks: [],
    noteContents: {},
    taskOrder: {},

    openTabs: [],
    pinnedTabs: [],
    activeNote: null,
    editing: false,
    draft: "",
    draftPath: null,
    draftEpoch: 0,
    draftConflict: null,
    writeError: null,
    vaultOpenError: null,
    vaultRetrying: false,
    backlinksCollapsed: false,
    onThisDayCollapsed: false,
    selectedTask: null,
    modalLayers: 0,
    activeDraw: null,
    favorites: [],

    ghToken: null,
    ghUser: null,
    ghRepo: null,
    ghDevice: null,
    ghSyncing: false,
    ghLastSync: null,
    ghStatus: null,
    ghLastAttempt: null,
    ghSyncFailed: false,
    ghAutoSync: false,
    platformMobile: false,
    platformOs: "desktop",
    platformSandboxed: false,

    gcalTokens: null,
    gcalExpiresAt: null,
    gcalUser: null,
    gcalCalendarId: null,
    gcalCalendarName: null,
    gcalConnecting: false,
    gcalSyncing: false,
    gcalLastSync: null,
    gcalStatus: null,
    gcalAutoSync: false,
    gcalLastPullAt: null,
    gcalEvents: [],
    gcalTasks: [],
    gcalMap: {},

    aiEnabled: false,
    aiProviders: [],
    aiActiveProviderId: null,
    aiExcluded: [],
    aiShowContext: false,
    aiCanWrite: true,
    aiVoiceAutoSend: false,
    aiTranscribing: false,
    aiMessages: [],
    aiBusy: false,
    aiRequestId: null,

    srsLoaded: false,
    srsSettings: { ...SRS_DEFAULTS },
    srsSettingsStatus: "loading",
    srsSettingsError: null,
    srsStates: {},
    srsDaily: {},
    srsCards: [],
    srsLists: [],
    srsSecPerCard: 15,
    srsQueue: [],
    srsIndex: 0,
    srsShow: false,
    srsAnswered: 0,
    srsShownAt: 0,
    srsDeck: null,
    srsOpenListId: null,

    habits: [],
    habitsLoaded: false,
    habitBroken: [],
    habitDetailId: null,
    habitHistoryFilter: "all",
    habitTodayCollapsed: false,

    books: [],
    booksLoaded: false,
    libraryBroken: [],
    libraryFilter: "all",
    libraryBusy: false,
    libraryCovers: {},
    openLibraryOn: true,
    kindleDevicePath: null,
    koboDevicePath: null,
    pendingShare: null,
    readerBookId: null,
    readerTarget: null,
    readerReturn: "library",
    readerPrefs: normalizeReaderPrefs(undefined),
    readingLog: normalizeReadingLog(undefined, habitDayKey(new Date())),
    readingStats: normalizeReadingStats(undefined),

    pomo: { focusMin: FOCUS_MIN, shortBreak: 5, longBreak: 15, rounds: 4 },
    pomoSound: true,
    pomoRemaining: FOCUS_MIN * 60,
    pomoRunning: false,
    pomoEndsAt: null,
    pomoPhase: "work",
    pomoCompleted: 0,
    pomoHistory: {},
    pomoBreakActive: false,
    pomoBreakRunning: false,
    pomoBreakRemaining: 0,
    pomoBreakEndsAt: null,
    pomoBreakLong: false,

    toggleTheme: () => set((s) => ({ theme: s.theme === "light" ? "dark" : "light" })),
    setTheme: (theme) => set({ theme }),
    setScreen: (screen) => set({ screen }),
    setLayout: (layout) => set({ layout }),
    // Grup başlıkları ve göreli tarihler VERİ ÜRETİM ANINDA çevriliyor; yalnız
    // `lang`'i değiştirmek ekranı eski dilde bırakıyordu (kasa yeniden
    // yüklenene kadar). Dil değişince gruplar yeniden türetilir.
    setLang: (lang) => {
      set({ lang });
      void loadFromBackend();
    },
    setEditorTab: (editorTab) => set({ editorTab }),
    openNote: async (nameOrPath, edit = true) => {
      // Ayrılan notun bekleyen taslağını yaz: autosave 700 ms gecikmeli, o pencerede not
      // değiştirilirse son yazılanlar hiç diske gitmeden kaybolurdu. Yazılamazsa not
      // DEĞİŞMEZ: taslak ekranda kalır, kullanıcı metnini kaybetmez (LOM-7).
      if (!(await leaveDraft())) return;
      const s = get();
      // Yol mu yoksa ad mı? Önce yol, sonra ada göre çöz.
      const byPath = s.notes.find((n) => n.path === nameOrPath);
      const byName = s.notes.find((n) => n.name === nameOrPath);
      const note = byPath ?? byName;
      if (!note) return; // eksik/kırık link
      // Çizim dosyaları editör yerine çizim ekranında açılır (ama yine sekme olur).
      if (note.kind === "draw") {
        const tabs = s.openTabs.includes(note.path) ? s.openTabs : [...s.openTabs, note.path];
        set({ screen: "draw", activeDraw: note.path, openTabs: tabs });
        return;
      }
      // Günlük not ise: eski H1/verbose metadata'yı bir kez temizle (banner üstte gösterir).
      // YALNIZ "Günlük/" altındakiler: kullanıcının kendi "2025-01-01 Toplantı.md" notu da
      // tarihle başlar; onun başlığını silmek kullanıcı içeriğini yok etmek olurdu.
      // İçerik DİSKTEN okunur — bellekteki kopya bayatsa migrasyon dış değişikliği ezerdi.
      // (günlük notlar "Günlük/<yıl>/<ay>/..." altında yaşar — önek kontrolü.)
      if (note.path.startsWith(`${DAILY_DIR}/`) && /^\d{4}-\d{2}-\d{2}/.test(note.name)) {
        const cur = await backend.readNote(note.path);
        const migrated = migrateDailyContent(cur);
        if (migrated != null) {
          await backend.writeNote(note.path, migrated);
          await loadFromBackend();
        }
      }
      const st = get();
      const openTabs = st.openTabs.includes(note.path) ? st.openTabs : [...st.openTabs, note.path];
      set({
        screen: "editor",
        activeNote: note.path,
        openTabs,
        editing: edit, // edit=true → doğrudan düzenleme modunda aç
        draft: st.noteContents[note.path] ?? "",
        draftPath: note.path,
      });
    },
    setActiveTab: async (path) => {
      // Ayrılan notun bekleyen taslağı ÖNCE yazılır; yazılamazsa sekme değişmez (LOM-7).
      // Eskiden yazma beklenmeden sekme değişiyor, yazma hata verirse taslak kayboluyordu.
      if (!(await leaveDraft())) return;
      const s = get();
      const note = s.notes.find((n) => n.path === path);
      if (note?.kind === "draw") {
        set({ screen: "draw", activeDraw: path });
        return;
      }
      set({ screen: "editor", activeNote: path, editing: true, draft: s.noteContents[path] ?? "", draftPath: path });
    },
    togglePin: (path) =>
      set((s) => ({
        pinnedTabs: s.pinnedTabs.includes(path)
          ? s.pinnedTabs.filter((p) => p !== path)
          : [...s.pinnedTabs, path],
      })),
    // Boş "Yeni sekme" — dosya oluştur / dosyaya git seçenekleri.
    newTab: () => set({ screen: "newtab" }),
    closeTab: async (path) => {
      // Kapanan/ayrılan notun bekleyen taslağı önce yazılır; yazılamazsa sekme kapanmaz (LOM-7).
      // (Kapanan sekme aktif not değilse taslak zaten yerinde kalır, beklemeye gerek yok.)
      const st0 = get();
      if ((st0.activeNote === path || st0.activeDraw === path) && !(await leaveDraft())) return;
      set((s) => {
        const openTabs = s.openTabs.filter((p) => p !== path);
        const pinnedTabs = s.pinnedTabs.filter((p) => p !== path);
        const wasActive = s.activeNote === path || s.activeDraw === path;
        if (!wasActive) return { openTabs, pinnedTabs };
        const next = openTabs[openTabs.length - 1] ?? null;
        const clearNote = s.activeNote === path ? null : s.activeNote;
        const clearDraw = s.activeDraw === path ? null : s.activeDraw;
        if (!next)
          return { openTabs, pinnedTabs, activeNote: clearNote, activeDraw: clearDraw, draft: "", draftPath: null, draftConflict: null };
        const nextNote = s.notes.find((n) => n.path === next);
        if (nextNote?.kind === "draw") {
          return { openTabs, pinnedTabs, screen: "draw", activeDraw: next, activeNote: clearNote };
        }
        return {
          openTabs,
          pinnedTabs,
          screen: "editor",
          activeNote: next,
          activeDraw: clearDraw,
          editing: true,
          draft: s.noteContents[next] ?? "",
          draftPath: next,
        };
      });
    },
    setDraft: (draft) => set({ draft }),
    flushDraft,
    resolveDraftConflict: async (choice) => {
      const s = get();
      const c = s.draftConflict;
      const p = s.draftPath;
      if (!c || !p || c.path !== p) {
        if (c) set({ draftConflict: null });
        return;
      }
      if (choice === "mine") {
        const text = s.draft;
        try {
          draftWriteGen++;
          await backend.writeNote(p, text);
          draftWriteGen++;
        } catch (e) {
          await notifyError(i18n.t("errors.saveNote", { detail: errText(e) }));
          return;
        }
        set((st) => ({
          draftConflict: st.draftConflict?.path === p ? null : st.draftConflict,
          noteContents: { ...st.noteContents, [p]: text },
        }));
        return;
      }
      if (choice === "both") {
        try {
          await saveDraftCopy(p, s.draft);
        } catch (e) {
          await notifyError(i18n.t("errors.saveCopy", { detail: errText(e) }));
        }
        return;
      }
      // "disk": dıştaki sürüm açılır, taslaktaki değişiklik bırakılır.
      set({
        draft: c.disk,
        draftEpoch: s.draftEpoch + 1,
        draftConflict: null,
        noteContents: { ...s.noteContents, [p]: c.disk },
      });
    },
    toggleEditing: () => set((s) => ({ editing: !s.editing })),
    toggleBacklinks: () => set((s) => ({ backlinksCollapsed: !s.backlinksCollapsed })),
    toggleOnThisDay: () => set((s) => ({ onThisDayCollapsed: !s.onThisDayCollapsed })),
    saveNote: async () => {
      const s = get();
      if (!s.activeNote) return;
      // GÜVENLİK: taslak başka bir nota aitse ASLA yazma (yanlış içeriğin yanlış dosyaya
      // yazılıp notu bozmasını engeller — bkz NOTE_SAFETY_RULES.md).
      if (s.draftPath !== s.activeNote) return;
      // Dışarıda değişmiş ve kullanıcı henüz seçmemiş: yazarsak dış değişiklik kaybolur (LOM-5).
      if (s.draftConflict?.path === s.activeNote) return;
      // Gereksiz yazma yok: içerik değişmediyse dosyaya dokunma (NOTE_SAFETY_RULES kural 5).
      if (s.draft === s.noteContents[s.activeNote]) return;
      try {
        draftWriteGen++;
        await backend.writeNote(s.activeNote, s.draft);
        draftWriteGen++;
      } catch (e) {
        // Sessiz kalma: kullanıcı yazmaya devam edip kaydedildiğini sanmamalı (disk dolu,
        // izin düştü, kasa taşındı...). Bellek güncellenmez → sonraki denemede tekrar yazılır.
        // Pencere yerine sabit şerit: her otomatik kayıtta yeni pencere birikmesin (LOM-20).
        reportWriteError("note", s.activeNote, s.draft, e);
        return;
      }
      clearWriteError(s.activeNote);
      // Hafif kayıt: tüm dosyaları yeniden okumadan bellekte güncelle + görevleri yeniden hesapla.
      // Yazma sırasında state değişmiş olabilir (kasa değişimi, watcher yüklemesi) — GÜNCEL
      // state üstüne uygula, yoksa bayat kopya araya giren yüklemeyi ezer.
      const now = get();
      if (now.draftPath !== s.draftPath) return; // taslak başka nota geçti → bu kayıt geçersiz
      const noteContents = { ...now.noteContents, [s.activeNote]: s.draft };
      const tasks = now.notes.flatMap((n) =>
        n.kind === "draw" ? [] : parseTasks(n.path, noteContents[n.path] ?? "")
      );
      set({
        noteContents,
        parsedTasks: tasks,
        ...taskViews(tasks, now.gcalTasks, now.taskOrder),
      });
    },
    setAccent: (accent) => set({ accent }),
    toggleEditorSetting: (key) =>
      set((s) => ({ editorSettings: { ...s.editorSettings, [key]: !s.editorSettings[key] } })),
    toggleArabic: () => set((s) => ({ lang: s.lang === "ar" ? "tr" : "ar" })),
    toggleLeft: () => set((s) => ({ leftCollapsed: !s.leftCollapsed })),
    toggleRight: () => set((s) => ({ rightCollapsed: !s.rightCollapsed })),
    setRightWidth: (w) => {
      const next = clampRightWidth(w);
      if (next !== get().rightWidth) set({ rightWidth: next });
    },
    resetRightWidth: () => set({ rightWidth: RIGHT_PANEL_DEFAULT }),
    setLeftWidth: (w) => {
      const next = clampLeftWidth(w);
      if (next !== get().leftWidth) set({ leftWidth: next });
    },
    resetLeftWidth: () => set({ leftWidth: LEFT_PANEL_DEFAULT }),
    setSideCardOrder: (order) => set({ sideCardOrder: normalizeSideCardOrder(order) }),
    moveSideCard: (id, dir) => set((s) => ({ sideCardOrder: moveSideCard(s.sideCardOrder, id, dir) })),
    resetSideCardOrder: () => set({ sideCardOrder: [...DEFAULT_SIDE_CARD_ORDER] }),
    // Özellik kartı (LOM-82): yalnız bayrak değişir; bağlantı, hesap, kasa dosyaları yerinde kalır.
    setFeatureOn: (id, on) => {
      const s = get();
      if (id === "review") {
        // Ayar okunmadan yazılmaz (LOM-71): kart bu durumda düğmeyi zaten kilitler.
        if (s.srsSettingsStatus !== "ready") return;
        void s.srsSetSettings({ enabled: on });
      } else if (id === "assistant") {
        s.aiSetEnabled(on);
      } else {
        set({ features: { ...s.features, [id]: on } });
        // Kapatılınca açık alışkanlık detayı kalmasın; yeniden açınca liste görünsün.
        if (id === "habits" && !on) set({ habitDetailId: null });
      }
      // Elle açılıp kapatılan modül kurulu sayılır: Kur'a geri dönmez (LOM-112).
      if (!get().modulesInstalled[id]) set({ modulesInstalled: { ...get().modulesInstalled, [id]: true } });
      // Pasife alınan modülün detayı açıksa liste görünsün.
      if (!on && get().moduleDetailId === id) set({ moduleDetailId: null });
      // Kapatılan özelliğin ekranı o an açıksa Planner'a dön.
      const screenOf: Partial<Record<FeatureId, Screen[]>> = {
        habits: ["habits"],
        assistant: ["assistant"],
        review: ["review"],
        library: ["library", "reader"],
      };
      if (!on && screenOf[id]?.includes(get().screen)) {
        if (id === "library") get().libraryCloseReader();
        set({ screen: "planner" });
      }
    },
    setModulesView: (v) => set({ modulesView: normalizeModulesView(v) }),
    moduleOpenDetail: (id) => (id ? set({ moduleDetailId: id, screen: "modules" }) : set({ moduleDetailId: null })),
    installModule: (id) => {
      const s = get();
      // Tekrar ayarı okunmadan yazılmaz (LOM-71); kart Kur düğmesini bu durumda kilitler.
      if (id === "review" && s.srsSettingsStatus !== "ready") return;
      s.setFeatureOn(id, true);
    },
    setFocusExpanded: (focusExpanded) => set({ focusExpanded }),
    todayNotePath: () => todayDailyPath(),
    // "Günün Notu" — bugünün notunu (yoksa şablonla oluşturup) sekmede aç.
    goToDayNote: async () => {
      await ensureDailyNote(backend, todayDailyPath(), templatePathFor(get().dailyTemplate));
      await loadFromBackend();
      get().openNote(todayDailyPath());
    },
    createTodayNote: async () => {
      await ensureDailyNote(backend, todayDailyPath(), templatePathFor(get().dailyTemplate));
      await loadFromBackend();
    },
    // Takvimden bir güne tıklama — o günün notunu (yoksa seçili şablonla oluşturup) aç.
    goToDate: async (date) => {
      const path = await ensureDailyFor(date);
      await loadFromBackend();
      get().openNote(path);
    },
    // Günlük notta gün gün gezinme. Not YOKSA takvim/Bugün ile aynı yolla (şablonlu) oluşturulur:
    // uygulamada kaydedilmemiş/tembel not kavramı yok (openNote yalnız diskteki notu açar).
    // Hızlı basışlar sayaca eklenir; tek döngü hepsini toplayıp yalnız SON güne gider → ara
    // günlerin boş dosyası oluşmaz ve yarış olmaz. Gün her turda o an gösterilen nottan hesaplanır.
    stepDay: async (delta) => {
      if (!Number.isInteger(delta) || delta === 0) return;
      stepPending += delta;
      return runSteps();
    },
    replaceWithDay: async (date) => {
      stepAbs = date;
      stepPending = 0;
      return runSteps();
    },
    setQuick: (quickText) => set({ quickText }),
    selectDay: (selectedDay) => set({ selectedDay }),

    togglePomo: () =>
      set((s) => {
        const running = !s.pomoRunning;
        if (running && s.pomoSound) playChime("start"); // başlatırken zil
        // Başlarken bitiş anını sabitle; duraklatırken o ana kadarki kalanı dondur.
        const patch: Partial<AppState> = running
          ? { pomoRunning: true, pomoEndsAt: Date.now() + s.pomoRemaining * 1000 }
          : { pomoRunning: false, pomoEndsAt: null, pomoRemaining: remainingFrom(s.pomoEndsAt, s.pomoRemaining) };
        if (running) {
          // Yeni 25 dk başladı → varsa mola kaybolur.
          if (s.pomoBreakActive) {
            patch.pomoBreakActive = false;
            patch.pomoBreakRunning = false;
            patch.pomoBreakEndsAt = null;
            // Uzun mola turunu tamamlamıştık → seri sıfırlanır.
            if (s.pomoBreakLong) patch.pomoCompleted = 0;
          } else if (s.pomoCompleted >= s.pomo.rounds) {
            // Tur seti dolmuş ama mola yok (atlanmış) → yeni seriye başlarken sıfırla.
            patch.pomoCompleted = 0;
          }
        }
        return patch;
      }),
    setPomoSound: (pomoSound) => set({ pomoSound }),
    resetPomo: () =>
      set((s) => ({
        pomoRunning: false,
        pomoEndsAt: null,
        pomoPhase: "work",
        pomoRemaining: s.pomo.focusMin * 60,
        pomoBreakActive: false,
        pomoBreakRunning: false,
        pomoBreakRemaining: 0,
        pomoBreakEndsAt: null,
      })),
    // Kalan süre duvar saatinden okunur: sekme arka plandayken/uykudan sonra kaçan tick'ler
    // sayacı geciktirmez, seans tam 25 dakikada biter.
    tickPomo: () => {
      const s = get();
      const left = remainingFrom(s.pomoEndsAt, s.pomoRemaining);
      if (left > 0) {
        if (left !== s.pomoRemaining) set({ pomoRemaining: left });
        return;
      }
      // Odak seansı bitti → seriyi işaretle ve molayı TEKLİF et (otomatik başlamaz).
      if (s.pomoSound) playChime("end");
      const completed = s.pomoCompleted + 1;
      const isLong = completed % s.pomo.rounds === 0;
      // Tamamlanan odak seansını rapor geçmişine işle — seansın BİTTİĞİ günün ISO tarihine
      // (gece yarısını aşan seans, başladığı değil bittiği güne yazılır).
      const day = s.pomoEndsAt != null ? localDay(new Date(s.pomoEndsAt)) : todayISO();
      const pomoHistory = { ...s.pomoHistory, [day]: (s.pomoHistory[day] ?? 0) + 1 };
      if (s.pomoEndsAt != null) pomoRecord("focus", s.pomoEndsAt, s.pomo.focusMin);
      set({
        pomoCompleted: completed,
        pomoRunning: false,
        pomoEndsAt: null,
        pomoRemaining: s.pomo.focusMin * 60, // ana sayaç sıradaki odak için hazır
        pomoHistory,
        pomoBreakActive: true,
        pomoBreakRunning: false,
        pomoBreakLong: isLong,
        pomoBreakRemaining: (isLong ? s.pomo.longBreak : s.pomo.shortBreak) * 60,
        pomoBreakEndsAt: null,
      });
    },
    tickBreak: () => {
      const s = get();
      if (!s.pomoBreakActive) return;
      const left = remainingFrom(s.pomoBreakEndsAt, s.pomoBreakRemaining);
      if (left > 0) {
        if (left !== s.pomoBreakRemaining) set({ pomoBreakRemaining: left });
        return;
      }
      // Mola bitti → kaybolur. Uzun moladan sonra tur sayacını sıfırla.
      if (s.pomoSound) playChime("break-end");
      if (s.pomoBreakEndsAt != null) {
        pomoRecord(s.pomoBreakLong ? "long" : "short", s.pomoBreakEndsAt, s.pomoBreakLong ? s.pomo.longBreak : s.pomo.shortBreak);
      }
      set({
        pomoBreakActive: false,
        pomoBreakRunning: false,
        pomoBreakEndsAt: null,
        pomoCompleted: s.pomoBreakLong ? 0 : s.pomoCompleted,
      });
    },
    toggleBreak: () =>
      set((s) => {
        if (!s.pomoBreakActive) return {};
        const running = !s.pomoBreakRunning;
        if (running && s.pomoSound) playChime("break-start");
        return running
          ? { pomoBreakRunning: true, pomoBreakEndsAt: Date.now() + s.pomoBreakRemaining * 1000 }
          : {
              pomoBreakRunning: false,
              pomoBreakEndsAt: null,
              pomoBreakRemaining: remainingFrom(s.pomoBreakEndsAt, s.pomoBreakRemaining),
            };
      }),
    skipBreak: () =>
      set((s) => ({
        pomoBreakActive: false,
        pomoBreakRunning: false,
        pomoBreakEndsAt: null,
        pomoCompleted: s.pomoBreakLong ? 0 : s.pomoCompleted,
      })),
    setPomo: (patch) =>
      set((s) => {
        const pomo = { ...s.pomo, ...patch };
        // Çalışmıyorken odak süresi değişirse kalan süreyi senkronla.
        const sync = !s.pomoRunning && s.pomoPhase === "work" && patch.focusMin != null;
        return { pomo, ...(sync ? { pomoRemaining: pomo.focusMin * 60, pomoEndsAt: null } : {}) };
      }),

    // İlk yükleme: önce sample, sonra (Tauri'de) kayıtlı kasa varsa onu yükle.
    bootstrap: async () => {
      // Girişleri anahtar zincirinden yükle / eski kaydı oraya taşı (LOM-46). Beklenmez:
      // izin penceresi açılışı durdurmasın; token gelince senkron efektleri kendiliğinden başlar.
      void loadSecrets();
      // Sample seed (şablonlar) — hata olsa bile akışı durdurma.
      ensureTemplates(backend).catch(() => {});
      await loadFromBackend();
      // Tekrar ayarı burada örnek kasa için okunmaz: Tauri'de kayıtlı kasa birazdan açılır ve
      // örnek kasanın (kapalı) ayarı menüdeki Tekrar simgesini bir an kaldırırdı. Kasa
      // açılmazsa (tarayıcı, örnek kasa, açılamadı) aşağıda sahiplenilir (LOM-71).
      if (isTauri()) {
        const [mobile, os, sandboxed] = await Promise.all([appIsMobile(), appPlatform(), appIsSandboxed()]);
        set({ platformMobile: mobile, platformOs: os, platformSandboxed: sandboxed });
        if (mobile) {
          // Mobil: kasa app-data altında (klasör seçici yok). İçerik GitHub API ile senkronlanır.
          try {
            const { appDataDir } = await import("@tauri-apps/api/path");
            const { exists, mkdir } = await import("@tauri-apps/plugin-fs");
            const root = await appDataDir();
            // 1) Kayıtlı MUTLAK yolları güncel köke taşı. iOS güncellemesi/yedekten dönüş
            //    uygulamanın veri klasörünün yolunu değiştirir; eski kayıt var olmayan bir
            //    klasörü gösterir ve kasa "açılamadı"ya düşerdi. Klasör adı sabit kalır.
            const cur = get();
            const moved = migrateMobileVaults(root, {
              vaultPath: cur.vaultPath,
              vaults: cur.vaults,
              tabsByVault: cur.tabsByVault,
            });
            if (moved.changed) {
              set({ vaultPath: moved.vaultPath, vaults: moved.vaults, tabsByVault: moved.tabsByVault });
            }
            // 2) SON ETKİN kasayı aç. Önceden her açılışta "vault" klasörüne dönülüyordu:
            //    ikinci kasa aktifken uygulama kapatılıp açılınca kullanıcı birincide buluyordu.
            const target = moved.vaultPath ?? moved.vaults[0]?.path ?? joinPath(root, DEFAULT_MOBILE_VAULT);
            if (!(await exists(target))) await mkdir(target, { recursive: true });
            await get().reopenVault(target);
          } catch (e) {
            console.error("Mobil kasa açılamadı:", e);
          }
        } else {
          // Masaüstü: kalıcı vaultPath'i (rehydrate) ya da eski localStorage anahtarını kullan.
          const saved = get().vaultPath ?? localStorage.getItem(VAULT_KEY);
          if (saved) await get().reopenVault(saved);
        }
      }
      // Hiçbir kasa açılmadıysa ayar örnek kasadan okunur; yoksa Ayarlar "yükleniyor"da kalırdı.
      if (srsSettingsOf !== backend) claimSrsSettings();
    },

    // Yeni kasa ekle (klasör seç) ve ona geç. (Explorer/ayarlardaki "Kasa seç/ekle".)
    openVault: async () => get().addVault(),
    addVault: async () => {
      if (!isTauri()) return; // tarayıcıda klasör seçici yok
      const path = await pickVaultFolder();
      if (!path) return;
      // Sandbox'ta erişim yalnız seçim anında verilir — bookmark'ı HEMEN üret.
      const bookmark = await createBookmark(path);
      if (bookmark) {
        set((st) => ({
          vaults: st.vaults.some((v) => v.path === path)
            ? st.vaults.map((v) => (v.path === path ? { ...v, bookmark } : v))
            : [...st.vaults, { path, repo: null, bookmark }],
        }));
      }
      await get().switchVault(path);
    },

    // Uygulama verisi altında adla kasa oluştur (klasör seçici kullanmadan).
    // Mobilde tek yol budur; masaüstünde ise Mac App Store (sandbox) sürümü için
    // "izin gerektirmeyen kasa" seçeneğidir — uygulamanın kendi konteynerine yazar.
    addMobileVault: async (name) => {
      if (!isTauri()) return;
      const safe = sanitizeAudioName(name); // aynı dosya-adı kuralları
      if (!safe) return;
      try {
        const { appDataDir, join } = await import("@tauri-apps/api/path");
        const { exists, mkdir } = await import("@tauri-apps/plugin-fs");
        const root = await appDataDir();
        let dir = await join(root, safe);
        for (let n = 2; await exists(dir); n++) dir = await join(root, `${safe} (${n})`);
        await mkdir(dir, { recursive: true });
        await get().reopenVault(dir); // listeye ekler + geçer + şablonları seed'ler
      } catch (e) {
        void notifyError(i18n.t("errors.createVault", { detail: errText(e) }));
      }
    },

    // Listedeki bir kasaya geç (backend'i yeniden aç; entry'deki repo aktif olur).
    switchVault: async (path) => {
      await get().reopenVault(path);
    },

    // Bir kasayı listeden kaldır. Aktifse kalan ilk kasaya, yoksa örnek kasaya döner.
    removeVault: async (path) => {
      const s = get();
      const vaults = s.vaults.filter((v) => v.path !== path);
      // Kaldırılan kasanın açılamadı şeridi de kalkar.
      const openErr = s.vaultOpenError?.path === path ? { vaultOpenError: null } : {};
      if (s.vaultPath !== path) {
        set({ vaults, ...openErr });
        return;
      }
      set({ vaults, ...openErr });
      if (vaults.length > 0) {
        await get().switchVault(vaults[0].path);
      } else {
        backend = createSampleBackend();
        pomoSyncReset(null);
        claimSrsSettings();
        unwatch?.();
        unwatch = null;
        localStorage.removeItem(VAULT_KEY);
        await loadFromBackend();
        set({
          vaultPath: null,
          ghRepo: null,
          openTabs: [],
          pinnedTabs: [],
          activeNote: null,
          activeDraw: null,
          draft: "",
          draftPath: null, draftConflict: null,
          screen: "planner",
        });
      }
    },

    // Bir kasaya git reposu ata; aktif kasaysa ghRepo'yu da güncelle.
    setVaultRepo: (path, repo) =>
      set((s) => ({
        vaults: s.vaults.map((v) => (v.path === path ? { ...v, repo } : v)),
        ghRepo: s.vaultPath === path ? repo : s.ghRepo,
      })),

    // Kasaya özel ad ver (boş → klasör adına döner).
    renameVault: (path, name) =>
      set((s) => ({
        vaults: s.vaults.map((v) => (v.path === path ? { ...v, name: name.trim() || undefined } : v)),
      })),

    // Kasanın yerel klasörünü değiştir (yeni klasör seç). Aktifse yeniden açar.
    changeVaultPath: async (oldPath, presetPath) => {
      if (!isTauri()) return;
      const newPath = presetPath ?? (await pickVaultFolder());
      if (!newPath || newPath === oldPath) return;
      const s = get();
      if (s.vaults.some((v) => v.path === newPath)) return; // bu klasör zaten bir kasa
      // Sandbox'ta erişim yalnız seçim anında verilir: YENİ klasör için bookmark'ı HEMEN üret.
      // Eski yolun bookmark'ı yeni klasörü açmaz; taşınmazsa kasa bir sonraki açılışta ölür.
      const bookmark = await createBookmark(newPath);
      set({
        vaults: s.vaults.map((v) =>
          v.path === oldPath ? { ...v, path: newPath, bookmark: bookmark ?? undefined } : v,
        ),
      });
      // Eski klasörün security-scoped erişimini bırak (artık bu kasaya ait değil).
      void releaseBookmark(oldPath);
      if (s.vaultPath === oldPath) await get().reopenVault(newPath);
    },

    // Yeni repo oluştur ve döndür — OTOMATİK ATANMAZ; kullanıcı listeden manuel seçer.
    createRepoForVault: async (_path, name, priv_) => {
      const token = get().ghToken;
      if (!token) return null;
      return gh.createRepo(token, name, priv_);
    },

    // Kayıtlı/seçili kasayı backend olarak (yeniden) aç. HMR/yeniden yük sonrası da çağrılır.
    // Kasayı listeye ekler (yoksa), entry'sindeki repoyu ghRepo'ya yansıtır. Şablon seed
    // hatası kasayı düşürmez; açılamazsa mevcut durum korunur (sessizce).
    // Çağrılar SIRAYA alınır: bootstrap() ile persist rehydrate aynı anda tetikleyebilir.
    reopenVault: (rawPath, guard) =>
      queueVaultOp(async () => {
        if (!isTauri()) return;
        if (guard && !(await guard())) return;
        // Mobilde kayıtlı MUTLAK yol bayat olabilir (iOS güncellemesi veri klasörünü taşır):
        // klasör adını koruyup kökü tazele. Masaüstünde kasa app-data altında DEĞİLDİR,
        // yol olduğu gibi kullanılır.
        const path = get().platformMobile ? await rebaseToAppDataDir(rawPath) : rawPath;
        // Bookmark'ın çözdüğü güncel yol; catch'te klasörün varlığına bu yoldan bakılır.
        let target = path;
        try {
          const prev = get();
          const prevPath = prev.vaultPath;
          const isSwitch = prevPath !== path;

          // Kasa değişmeden ÖNCE bekleyen taslağı eski kasaya yaz; aksi halde debounce'lu
          // autosave backend değiştikten sonra ateşler ve notu YENİ kasaya yazardı.
          // Yazma BAŞARISIZSA kasa değişimi iptal edilir: aşağıda taslak zaten
          // temizleniyor ve kullanıcı "kaydedilemedi" uyarısının hemen ardından
          // yazdığı metni de kaybediyordu.
          if (isSwitch && !(await flushDraft())) {
            await notifyError(i18n.t("errors.vaultSwitchAborted"));
            return;
          }

          // Mevcut kasanın açık sekmelerini sakla (geri dönülünce geri yüklenir).
          const curTabs = get();
          const tabsByVault: Record<string, VaultTabs> = prevPath
            ? {
                ...curTabs.tabsByVault,
                [prevPath]: {
                  openTabs: curTabs.openTabs,
                  pinnedTabs: curTabs.pinnedTabs,
                  activeNote: curTabs.activeNote,
                  activeDraw: curTabs.activeDraw,
                },
              }
            : curTabs.tabsByVault;

          // Taslağı/aktif notu HEMEN bırak: bundan sonraki her yazma denemesi (autosave dahil)
          // sahipsiz taslak kuralına takılıp sessizce düşer, yanlış kasaya içerik sızmaz.
          if (isSwitch) {
            // Eski kasanın kayıt hatası yeni kasada görünmesin.
            lastFailedWrite = null;
            // Otomatik adlandırma durdurulur ve takibi eski kasaya aitti (LOM-76). Bayrak
            // aktif not boşaltılmadan ÖNCE kalkar: boşaltma ayrılış denemesini tetikler.
            vaultSwitching = true;
            vaultSwitchGen++;
            autoNamed.clear();
            set({ draft: "", draftPath: null, draftConflict: null, activeNote: null, activeDraw: null, writeError: null });
          }

          // Sandbox (Mac App Store): klasöre erişimi bookmark ile geri al. Sandbox dışında
          // bu çağrı zararsızdır (erişim zaten açıktır).
          const saved = prev.vaults.find((v) => v.path === path)?.bookmark;
          if (saved) {
            const r = await resolveBookmark(saved);
            // Klasör taşınmış olabilir: bookmark'ın çözdüğü GÜNCEL yolu kullan, yoksa
            // artık var olmayan eski yola backend kurar ve kasa "açılamadı"ya düşerdi.
            if (r?.path) target = r.path;
            // Bookmark eskimişse (klasör taşındı/yeniden adlandırıldı) yenisini üret ve sakla.
            if (r?.stale) {
              const fresh = await createBookmark(r.path);
              if (fresh) {
                set((st) => ({
                  vaults: st.vaults.map((v) => (v.path === path ? { ...v, bookmark: fresh } : v)),
                }));
              }
            }
          }

          // Kasa klasörünü fs kapsamına al. macOS'ta bookmark çözümü zaten erişim veriyor;
          // Windows/Linux'ta bookmark yok, bu çağrı olmadan ev klasörü dışındaki kasa her
          // açılışta "forbidden path" ile reddedilirdi.
          await allowVaultPath(target);

          const next = createTauriBackend(target);
          // Erişimi doğrula (kapsam/taşınma) — başarısızsa catch.
          await next.listNotes();
          // Çökmeden kalan eski yan dosyaları arka planda temizle (LOM-18); açılışı bekletmez.
          void next.cleanupStaleTmp?.().catch(() => {});

          // Kasa değiştiyse öncekinin security-scoped erişimini bırak (kaynak sızıntısı önlemi).
          if (isSwitch && prevPath) void releaseBookmark(prevPath);
          // AI arama önbelleği kasaya özeldir — başka kasanın parçaları taşınmasın.
          if (isSwitch) resetIndex();
          backend = next;
          pomoSyncReset(target);
          // Tekrar ayarını notlardan ÖNCE oku (LOM-71): uzun ilk yüklemede Tekrar kapalı görünmesin.
          claimSrsSettings();
          localStorage.setItem(VAULT_KEY, target);
          // Şablon klasörünü loadFromBackend'den ÖNCE oluştur ki Şablonlar hemen görünsün.
          try {
            await ensureTemplates(backend);
          } catch {
            /* şablon seed ölümcül değil */
          }
          await loadFromBackend();
          if (backend !== next) return; // araya başka bir kasa açma girdi → bu sonucu yazma

          // Kasayı listeye ekle (yoksa); ilk (migrasyon) kasa eski ghRepo'yu devralır.
          // Taşınma çözüldüyse (target !== path) kaydın yolunu güncelle, ikinci kayıt açma.
          const cur = get();
          const known = cur.vaults.some((v) => v.path === target);
          const stale = target !== path && cur.vaults.some((v) => v.path === path);
          const firstEver = cur.vaults.length === 0;
          const vaults = stale
            ? cur.vaults.map((v) => (v.path === path ? { ...v, path: target } : v))
            : known
              ? cur.vaults
              : [...cur.vaults, { path: target, repo: firstEver ? cur.ghRepo ?? null : null }];
          const entry = vaults.find((v) => v.path === target)!;

          const patch: Partial<AppState> = {
            vaultPath: target,
            vaults,
            ghRepo: entry.repo,
            tabsByVault,
            vaultOpenError: null, // kasa açıldı: şerit kalkar
          };
          // Kasa değiştiyse (ya da global sekmeler boşsa) hedef kasanın sekmelerini geri yükle.
          if (isSwitch || cur.openTabs.length === 0) {
            const keep = tabsByVault[target] ??
              tabsByVault[path] ?? { openTabs: [], pinnedTabs: [], activeNote: null, activeDraw: null };
            const has = (p: string) => cur.notes.some((n) => n.path === p);
            const openTabs = keep.openTabs.filter(has);
            const pinnedTabs = keep.pinnedTabs.filter(has);
            const activeNote = keep.activeNote && has(keep.activeNote) ? keep.activeNote : null;
            const activeDraw = keep.activeDraw && has(keep.activeDraw) ? keep.activeDraw : null;
            patch.openTabs = openTabs;
            patch.pinnedTabs = pinnedTabs;
            patch.activeNote = activeNote;
            patch.activeDraw = activeDraw;
            patch.draft = activeNote ? cur.noteContents[activeNote] ?? "" : "";
            patch.draftPath = activeNote;
            patch.editing = true;
            // Geçerli ekranı koru ama içerik yoksa anlamlı bir yere düş.
            if (prev.screen === "editor" && !activeNote) patch.screen = "planner";
            if (prev.screen === "draw" && !activeDraw) patch.screen = "planner";
          }
          set(patch);

          // İzleyici kasanın AÇILMASININ parçası değil: burada patlarsa notlar zaten
          // yüklenmiştir, sadece dış değişiklikler otomatik yansımaz. "Kasa açılamadı"
          // demek yanlış olur — sessizce not düş, kullanıcıyı yanıltma.
          // Mobilde klasör izleyici kurulmaz: kasa uygulamanın kendi veri klasöründedir, dışarıdan
          // kimse dokunmaz (değişiklikler uygulama içinden ya da GitHub senkronundan gelir) ve
          // arka plandaki fs watch iOS/Android'de hem güvenilmez hem pil yakar.
          try {
            unwatch?.();
            unwatch = get().platformMobile ? null : await watchVaultRoot(target, () => get().reloadVault());
          } catch (e) {
            console.error("[kasa] klasör izleyici kurulamadı (kasa açık, otomatik yenileme yok):", e);
          }
        } catch (e) {
          // Açılamadı: taşınmış/silinmiş olabilir ya da (sandbox'ta) erişim izni düşmüştür.
          // Sessiz kalma — kullanıcı kasasını yeniden seçebilmeli. Sebep "Ayrıntılar"da görünür.
          // Yerel pencere AÇILMAZ (LOM-23): açılışta aynı kasa birkaç kez denenir ve pencereler
          // üst üste birikiyordu. Tek şerit durumu yazılır; aynı hata tekrar gelince değişmez.
          console.error("[kasa] açılamadı:", path, e);
          const detail = openErrorDetail(e);
          // Windows silinmiş/taşınmış klasöre de "forbidden path" der (LOM-24): metin izin
          // sorunu gibi görünse de klasör yoksa "bulunamadı" denir.
          let code = classifyOpenError(detail);
          if (code !== "missing") code = refineOpenErrorCode(code, await vaultPathState(target));
          set({ vaultOpenError: recordOpenError(get().vaultOpenError, { path, code, detail }) });
        } finally {
          vaultSwitching = false;
        }
      }),

    reloadVault: async () => {
      await loadFromBackend();
    },

    // Yeni boş not oluştur (çakışmayan ad bul), düzenleme modunda aç.
    newNote: async (folder) => {
      const s = get();
      const dir = folder ? `${folder}/` : "";
      const base = AUTO_NAME_BASE;
      let name = base;
      let i = 2;
      const taken = (n: string) => s.notes.some((x) => x.path === `${dir}${n}.md`);
      while (taken(name)) name = `${base} ${i++}`;
      if (folder) await backend.ensureDir(folder);
      await backend.writeNote(`${dir}${name}.md`, `# ${name}\n\n`);
      autoNamed.add(`${dir}${name}.md`); // elle ad verilene kadar başlığı izler (LOM-76)
      await loadFromBackend();
      get().openNote(`${dir}${name}.md`, true);
    },

    // Yeni Excalidraw çizimi — her zaman "Çizimler" klasöründe, zaman damgalı isimle.
    newDraw: async () => {
      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, "0");
      const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(
        now.getHours()
      )}.${pad(now.getMinutes())}.${pad(now.getSeconds())}`;
      const path = `${DRAW_DIR}/Çizim ${stamp}.excalidraw`;
      await backend.ensureDir(DRAW_DIR);
      await backend.writeNote(path, EMPTY_EXCALIDRAW);
      await loadFromBackend();
      set({ screen: "draw", activeDraw: path });
    },

    // Yeni şablon dosyası — her zaman "Şablonlar" klasöründe; düzenleme modunda aç.
    newTemplate: async () => {
      const s = get();
      const base = "Şablon";
      let name = base;
      let i = 2;
      const taken = (n: string) => s.notes.some((x) => x.path === `${TEMPLATES_DIR}/${n}.md`);
      while (taken(name)) name = `${base} ${i++}`;
      await backend.ensureDir(TEMPLATES_DIR);
      await backend.writeNote(`${TEMPLATES_DIR}/${name}.md`, `# ${name}\n\n`);
      await loadFromBackend();
      get().openNote(`${TEMPLATES_DIR}/${name}.md`, true);
    },

    // Günlük not için hangi şablonun kullanılacağını seç (ad → Şablonlar/<ad>.md).
    setDailyTemplate: (name) => set({ dailyTemplate: name }),

    toggleFavorite: (path) =>
      set((s) => ({
        favorites: s.favorites.includes(path)
          ? s.favorites.filter((p) => p !== path)
          : [...s.favorites, path],
      })),

    // Aktif çizimi dosyaya yaz (vault'u yeniden yükleme — canvas resetlenmesin).
    saveDraw: async (json, path) => {
      const target = path ?? get().activeDraw;
      if (!target) return;
      await writeDraw(target, json);
    },
    queueDrawSave,
    flushDraw,
    dismissWriteError: () => {
      const w = get().writeError;
      if (w && !w.dismissed) set({ writeError: { ...w, dismissed: true } });
    },
    dismissVaultOpenError: () => set({ vaultOpenError: null }),
    repickFailedVault: async () => {
      const err = get().vaultOpenError;
      if (!err) return;
      // Listede yoksa yeni kasa olarak ekle.
      if (!get().vaults.some((v) => v.path === err.path)) return get().addVault();
      if (!isTauri()) return;
      repickingFolder = true;
      try {
        await repickFolder(err);
      } finally {
        repickingFolder = false;
      }
    },
    retryVaultOpen: async (auto = false) => {
      const err = get().vaultOpenError;
      if (!err || retryingVaultOpen) return;
      // Mobilde kayıtlı yol bayatsa hata yolu (tazelenmiş) ile açık kasa yolu (kayıtlı) farklı
      // görünür; ikisini de tazelenmiş haliyle karşılaştır (LOM-26).
      const activePaths = async () => {
        const vp = get().vaultPath;
        return get().platformMobile && vp ? [vp, await rebaseToAppDataDir(vp)] : [vp];
      };
      if (auto && repickingFolder) return;
      retryingVaultOpen = true;
      try {
        if (auto && !shouldRunQueuedRetry(err.path, err, await activePaths(), true)) return;
        set({ vaultRetrying: true });
        // Sıra gelince hata hâlâ aynı kasada (ve otomatikte kasa hâlâ açık) mı diye tekrar bakılır:
        // bu arada başka kasaya geçildiyse eski deneme geri götürmesin.
        await get().reopenVault(err.path, async () =>
          shouldRunQueuedRetry(err.path, get().vaultOpenError, await activePaths(), auto),
        );
      } finally {
        retryingVaultOpen = false;
        set({ vaultRetrying: false });
      }
    },
    retryWrite: async () => {
      const f = lastFailedWrite;
      if (!f) return;
      if (f.kind === "note") {
        // saveNote taslak hâlâ o nota aitse yazar; değilse sahipsiz taslak kuralı gereği yazmaz.
        await get().saveNote();
        return;
      }
      // Aynı çizimin kuyrukta bekleyen (daha yeni ya da geri konmuş) sahnesi varsa o yazılır.
      if (pendingDraw?.path === f.path) {
        await flushDraw();
        return;
      }
      // Hata sonrasında bu çizim için yeni sahne kuyruğa girdiyse (yazılmış ya da yazılıyor
      // olabilir) eski içerik YAZILMAZ — daha yenisini ezerdi.
      if ((drawSeqByPath.get(f.path) ?? 0) > f.seq) return;
      await writeDraw(f.path, f.content);
    },
    saveAudioNote: async (bytes, ext, baseName) => {
      await backend.ensureDir(AUDIO_DIR);
      const stamp = new Date()
        .toISOString()
        .replace(/[:.]/g, "-")
        .replace("T", "_")
        .slice(0, 19);
      const base = sanitizeAudioName(baseName ?? "") || stamp;
      let path = `${AUDIO_DIR}/${base}.${ext}`;
      for (let n = 2; await backend.exists(path); n++) path = `${AUDIO_DIR}/${base} (${n}).${ext}`;
      await backend.writeBinary(path, bytes);
      return path;
    },
    readAudioFile: (path) => backend.readBinary(path),
    renameAudioNote: async (path, newBase) => {
      const base = sanitizeAudioName(newBase);
      if (!base) return null;
      const ext = path.slice(path.lastIndexOf(".") + 1);
      let target = `${AUDIO_DIR}/${base}.${ext}`;
      if (target === path) return path;
      for (let n = 2; await backend.exists(target); n++) target = `${AUDIO_DIR}/${base} (${n}).${ext}`;
      try {
        await backend.rename(path, target); // taşıma yalnız rename (NOTE_SAFETY §2.3)
        await rewriteAudioRefs((c) => c.split(`![[${path}]]`).join(`![[${target}]]`));
        return target;
      } catch (e) {
        void notifyError(i18n.t("errors.renameAudio", { detail: errText(e) }));
        return null;
      }
    },
    deleteAudioNote: async (path) => {
      try {
        await backend.trashNote(path); // çöp kutusuna taşı — kalıcı silme değil (NOTE_SAFETY §2.4)
        await rewriteAudioRefs((c) =>
          c
            .split("\n")
            .filter((l) => l.trim() !== `![[${path}]]`)
            .join("\n")
        );
      } catch (e) {
        void notifyError(i18n.t("errors.deleteAudio", { detail: errText(e) }));
      }
    },

    // Yeni klasör oluştur; ağaçta görünmesi için içine başlangıç notu koyar (boş klasör türetilen ağaçta görünmez).
    newFolder: async () => {
      const s = get();
      const base = "Yeni Klasör";
      let name = base;
      let i = 2;
      const folders = new Set(s.notes.map((n) => n.folder).filter(Boolean));
      while (folders.has(name)) name = `${base} ${i++}`;
      await backend.ensureDir(name);
      await backend.writeNote(`${name}/Adsız.md`, `# Adsız\n\n`);
      autoNamed.add(`${name}/Adsız.md`); // elle ad verilene kadar başlığı izler (LOM-76)
      await loadFromBackend();
      get().openNote(`${name}/Adsız.md`, true);
    },

    // Bir notu yeniden adlandır (aynı klasörde). Açık sekme/aktif not referansları güncellenir.
    renameNote: async (path, newName, opts) => {
      const auto = opts?.auto === true;
      // Otomatik adlandırmada kasa değişimi her beklemeden sonra yeniden denetlenir (LOM-76).
      const startGen = vaultSwitchGen;
      const startBackend = backend;
      const vaultMoved = () => vaultSwitching || vaultSwitchGen !== startGen || backend !== startBackend;
      // Gezginden elle ad verildi: not artık başlığı izlemez (LOM-76).
      if (!auto) autoNamed.delete(path);
      const s = get();
      const note = s.notes.find((n) => n.path === path);
      if (!note) return null;
      // Uzantı dosya türüne göre korunur: çizim ".md" olarak yeniden adlandırılırsa
      // sahnesi nota dönüşür, çizim ekranı onu artık açamaz (LOM-6).
      const ext = note.kind === "draw" ? ".excalidraw" : ".md";
      const clean = newName.trim().replace(/[/\\]/g, "").replace(/\.(md|excalidraw)$/i, "");
      if (!clean) return null;
      const to = note.folder ? `${note.folder}/${clean}${ext}` : `${clean}${ext}`;
      if (to === path) return null; // değişmedi
      // Yalnız büyük/küçük harf değişimi (toplanti → Toplanti): macOS/Windows dosya adları
      // harf duyarsız olduğu için hedef "zaten var" görünür — bulunan şey notun KENDİSİdir.
      // Bu durumda çakışma kontrolü atlanır, aksi halde kullanıcı notun harfini düzeltemez.
      const caseOnly = to.toLocaleLowerCase("tr") === path.toLocaleLowerCase("tr");
      // Çakışma kontrolü DİSKTE de yapılır: bellekteki liste bayat olabilir (dış değişiklik,
      // GitHub senkronu). rename üzerine yazsaydı hedef notun içeriği sessizce yok olurdu.
      // (Harf duyarlı sistemlerde gerçekten ayrı bir not "Toplanti.md" olarak durabilir;
      // tam yol eşleşmesi her hâlükârda çakışmadır, yalnız disk kontrolü atlanır.)
      if (s.notes.some((n) => n.path === to) || (!caseOnly && (await backend.exists(to)))) {
        // Otomatik adlandırmada pencere açılmaz; çağıran başka boş ad seçer (LOM-76).
        if (!auto) await notifyError(i18n.t("errors.noteExists", { name: clean }));
        return null;
      }
      // Bekleyen taslağı önce ESKİ yola yaz; yoksa autosave rename'den sonra ateşleyip
      // silinmiş yolu yeniden yaratır (aynı notun iki kopyası) ya da yazma hata verir.
      // Yazılamazsa yeniden adlandırma yapılmaz (taslak eski yolda kalır, kaybolmaz).
      if (!(await leaveDraft())) return null;
      if (auto && vaultMoved()) return null;
      try {
        await backend.rename(path, to);
      } catch (e) {
        // Otomatik adlandırmada sessiz: not bu arada silinmiş/taşınmış olabilir (LOM-76).
        if (!auto) await notifyError(i18n.t("errors.renameNote", { detail: errText(e) }));
        else console.warn("[otomatik ad] yeniden adlandırılamadı:", path, e);
        return null;
      }
      // Ad değişirken kasa değiştiyse: dosya eski kasada yeni adını aldı (disk kazanır);
      // yeni kasanın durumuna eski yollar taşınmaz, takibe de eklenmez.
      if (auto && vaultMoved()) return null;
      // Otomatik adlandırılan not yeni yolunda da başlığı izlemeye devam eder.
      if (autoNamed.delete(path) || auto) autoNamed.add(to);
      const cur = get();
      // Durum, disk taşındıktan HEMEN sonra yeni yola geçer (bağlantı yeniden yazımından
      // önce): o sırada süren otomatik kayıt eski yola yazıp silinmiş notu yeniden
      // yaratmasın (LOM-76: otomatik adlandırma yazarken tetiklenebilir).
      // Yola göre anahtarlanan her şey taşınır — aksi halde sabitlenen sekme, favori ve
      // manuel görev sırası yeniden adlandırmada sessizce düşerdi.
      const moveOrderKey = (key: string) =>
        key.startsWith(`${path}::`) ? `${to}::${key.slice(path.length + 2)}` : key;
      set((st) => ({
        openTabs: st.openTabs.map((p) => (p === path ? to : p)),
        pinnedTabs: st.pinnedTabs.map((p) => (p === path ? to : p)),
        favorites: st.favorites.map((p) => (p === path ? to : p)),
        taskOrder: Object.fromEntries(
          Object.entries(st.taskOrder).map(([k, v]) => [moveOrderKey(k), v]),
        ),
        activeNote: st.activeNote === path ? to : st.activeNote,
        draftPath: st.draftPath === path ? to : st.draftPath, // taslak ↔ dosya bağı korunur
        // Açık çizim yeni yola geçer. İçerik de AYNI anda taşınır: çizim ekranı yeni yolda
        // boş içerik görürse boş tuval açar ve ilk kayıt çizimi boş sahneyle ezer (LOM-6).
        activeDraw: st.activeDraw === path ? to : st.activeDraw,
        noteContents: moveKeys(st.noteContents, (p) => (p === path ? to : undefined)),
        // Liste de hemen güncellenir: otomatik kayıt yalnız listedeki nota yazar; liste
        // loadFromBackend'e kadar eski yolu gösterirse bu arada yazılanlar bekletilirdi.
        notes: st.notes.map((n) => (n.path === path ? { ...n, path: to, name: clean } : n)),
        // Tekrar kartlarının geçmişi yeni yola taşınır (kimlik yolu içerdiği için yeniden hesaplanır).
        srsStates: migratePath(st.srsStates, path, to),
      }));
      // [[bağlantı]]ları güncelle: eski ada işaret eden her not yeni ada çevrilir, yoksa
      // yeniden adlandırma tüm gelen bağlantıları kırardı.
      // Yalnız markdown notları: noteContents .excalidraw sahnelerini de tutar, onların
      // JSON'unu bağlantı yeniden yazımıyla ellemek çizimi bozardı.
      const isMd = (p: string) => cur.notes.some((n) => n.path === p && n.kind === "note");
      // Yazılamayan notlar sayılır: `.catch(() => {})` izin/disk/kilit hatasını
      // tamamen gizliyordu — dosya yeniden adlandırılmış, bağlantıların bir
      // kısmı güncellenmiş, kalanı kırık kalmış oluyor ve kullanıcı
      // hangilerinin bozulduğunu asla öğrenmiyordu.
      const bozuklar: string[] = [];
      // Otomatik adlandırmada bağlantılar yalnız ad kasada tekse yeniden yazılır: başka
      // klasörde de "Adsız" varsa [[Adsız]] hangisini gösterdiği belli değildir, öbür
      // notun bağlantıları yanlışlıkla bu nota çevrilmesin (LOM-76).
      const relink =
        !auto ||
        cur.notes.filter((n) => n.path !== path && n.name.toLocaleLowerCase("tr") === note.name.toLocaleLowerCase("tr"))
          .length === 0;
      for (const [p, c] of relink ? Object.entries(cur.noteContents) : []) {
        if (auto && vaultMoved()) break; // kasa değişti: eski kasanın içeriği yeni kasaya yazılmaz
        if (p === path || !isMd(p)) continue; // taşındı; içeriği yeni yolda okunacak
        const nextC = rewriteWikiLinks(c, note.name, clean);
        if (nextC === c) continue;
        try {
          await backend.writeNote(p, nextC);
        } catch {
          bozuklar.push(p);
        }
      }
      // Notun kendi gövdesindeki kendine-bağlantılar da güncellenir. İçerik
      // DİSKTEN okunur: bellekteki kopya bayatsa dış değişikliği ezerdi
      // (openNote'ta aynı özen gösteriliyor, burada gösterilmemişti).
      // Çizimin JSON'una dokunulmaz: metin kutusundaki "[[...]]" yazısı değişip sahne bozulurdu.
      if (note.kind === "note" && relink && !(auto && vaultMoved())) {
        try {
          const diskten = await backend.readNote(to);
          const own = rewriteWikiLinks(diskten, note.name, clean);
          if (own !== diskten) await backend.writeNote(to, own);
        } catch {
          bozuklar.push(to);
        }
      }
      if (bozuklar.length) {
        await notifyError(
          i18n.t("errors.renameLinks", {
            count: bozuklar.length,
            notes: `${bozuklar.slice(0, 5).join(", ")}${bozuklar.length > 5 ? "…" : ""}`,
          }),
        );
      }
      const srsAfter = get();
      if (srsAfter.srsSettings.enabled && srsAfter.srsStates !== cur.srsStates) {
        await saveStates(backend, srsAfter.srsStates, srsAfter.srsDaily);
      }
      await loadFromBackend();
      return to;
    },

    // Elle ad verilmemiş notu ilk başlığına göre adlandır (LOM-76). İçeriğe dokunmaz.
    autoNameNote: async (path, onBeforeRename) => {
      const s = get();
      // Kasa bu sırada değişirse (backend yenilenir) eski yol yeni kasada başka nota denk
      // gelebilir: adlandırma yapılmaz.
      const startBackend = backend;
      const startGen = vaultSwitchGen;
      if (vaultSwitching) return null; // kasa değişiyor: aktif notun boşalması da buraya düşer
      const note = s.notes.find((n) => n.path === path);
      if (!note || note.kind !== "note") return null;
      // Şablonlar ve günlük notlar kapsam dışı.
      if (path.startsWith(`${TEMPLATES_DIR}/`)) return null;
      if (!autoNamed.has(path) && !isAutoName(note.name)) return null;
      // Kaydedilmemiş taslak ya da dış değişiklik çakışması varken beklenir: ad, diskteki
      // içerikten türetilir ve yeniden adlandırma çakışmayı başka yola taşımamalı.
      if (s.draftConflict?.path === path) return null;
      if (s.draftPath === path && s.draft !== s.noteContents[path]) return null;
      const content = s.noteContents[path];
      if (content == null) return null;
      const target = autoNameTarget(note.name, content);
      if (!target) return null;
      const dir = note.folder ? `${note.folder}/` : "";
      const lower = (p: string) => p.toLocaleLowerCase("tr");
      const excluded = new Set<string>();
      let name: string | null = null;
      for (let tries = 0; tries < 50; tries++) {
        const cand = freeName(
          target,
          (n) =>
            excluded.has(n) ||
            s.notes.some((x) => x.path !== path && lower(x.path) === lower(`${dir}${n}.md`)),
        );
        const candPath = `${dir}${cand}.md`;
        const caseOnly = lower(candPath) === lower(path);
        if (!caseOnly && (await backend.exists(candPath))) {
          excluded.add(cand);
          continue;
        }
        name = cand;
        break;
      }
      if (!name || name === note.name) return null;
      // Not bu arada silinmiş (çöpe taşınıp aktif not değişince ayrılış denemesi gelir) ya da
      // dışarıdan taşınmışsa adlandırılacak bir şey yok; hata penceresi açılmaz.
      if (!(await backend.exists(path))) return null;
      if (
        vaultSwitching ||
        vaultSwitchGen !== startGen ||
        backend !== startBackend ||
        get().vaultPath !== s.vaultPath
      )
        return null;
      // Aynı not için üst üste gelen denemeler (zamanlayıcı + nottan ayrılış) tek kez çalışır;
      // ikincisi eski yolu yeniden adlandırmaya kalkıp hata penceresi açmasın.
      if (autoNaming.has(path)) return null;
      autoNaming.add(path);
      try {
        onBeforeRename?.(`${dir}${name}.md`);
        return await get().renameNote(path, name, { auto: true });
      } finally {
        autoNaming.delete(path);
      }
    },

    // Bir klasörü (ve altındaki tüm notları) yeniden adlandır.
    renameFolder: async (folderPath, newName) => {
      const s = get();
      const clean = newName.trim().replace(/[/\\]/g, "");
      if (!clean) return;
      const parent = folderPath.includes("/") ? folderPath.slice(0, folderPath.lastIndexOf("/")) : "";
      const to = parent ? `${parent}/${clean}` : clean;
      if (to === folderPath) return;
      const prefix = folderPath + "/";
      const affected = s.notes.filter((n) => n.path.startsWith(prefix));
      if (affected.length === 0) return;
      // Yalnız büyük/küçük harf değişimi ("projeler" → "Projeler"): harf duyarsız dosya
      // sistemlerinde hedef klasörün kendisi bulunur, çakışma sayılmamalı.
      const caseOnly = to.toLocaleLowerCase("tr") === folderPath.toLocaleLowerCase("tr");
      // Çakışma kontrolü: hedef klasör zaten varsa rename dosyaları TEK TEK taşır ve aynı
      // adlı notların üzerine sessizce yazar — kullanıcının notu çöpe bile gitmeden kaybolur.
      // Hem bellekteki ağaca hem diske bakılır (bellek bayat olabilir: dış değişiklik, senkron).
      const taken =
        s.notes.some((n) => n.path === to || n.path.startsWith(to + "/")) ||
        (!caseOnly && (await backend.exists(to)));
      if (taken) {
        await notifyError(i18n.t("errors.folderExists", { name: clean }));
        return;
      }
      // Bekleyen taslağı önce eski yola yaz (rename sonrası yazılamaz/yanlış yere yazılır).
      // Yazılamazsa klasör taşınmaz (LOM-7).
      if (!(await leaveDraft())) return;
      const map = new Map<string, string>();
      for (const n of affected) {
        const np = to + n.path.slice(folderPath.length);
        try {
          await backend.rename(n.path, np);
        } catch (e) {
          // Ortada kalan hata: klasörün bir kısmı taşınmış olur. Geri sarmak yerine durup
          // durumu bildiriyoruz — taşınanlar yeni yolda, kalanlar eskisinde duruyor;
          // loadFromBackend ikisini de gösterir, hiçbir not kaybolmaz.
          await notifyError(i18n.t("errors.renameFolder", { path: n.path, detail: errText(e) }));
          await loadFromBackend();
          return;
        }
        map.set(n.path, np);
        if (autoNamed.delete(n.path)) autoNamed.add(np); // otomatik adlandırma takibi (LOM-76)
      }
      // Not adları değişmedi → [[bağlantı]]lar hâlâ çözülür; yalnız yola göre anahtarlanan
      // durum taşınır (sabitlenen sekme, favori, manuel görev sırası).
      const moved = (key: string) => {
        const sep = key.indexOf("::");
        if (sep < 0) return key;
        const f = key.slice(0, sep);
        const np = map.get(f);
        return np ? `${np}${key.slice(sep)}` : key;
      };
      set((st) => ({
        openTabs: st.openTabs.map((p) => map.get(p) ?? p),
        pinnedTabs: st.pinnedTabs.map((p) => map.get(p) ?? p),
        favorites: st.favorites.map((p) => map.get(p) ?? p),
        taskOrder: Object.fromEntries(Object.entries(st.taskOrder).map(([k, v]) => [moved(k), v])),
        activeNote: st.activeNote ? map.get(st.activeNote) ?? st.activeNote : null,
        draftPath: st.draftPath ? map.get(st.draftPath) ?? st.draftPath : null,
        activeDraw: st.activeDraw ? map.get(st.activeDraw) ?? st.activeDraw : null, // (LOM-6)
        noteContents: moveKeys(st.noteContents, (p) => map.get(p)),
        // Tekrar geçmişi de klasörle birlikte taşınır (kart kimliği not yolunu içerir).
        srsStates: migratePath(st.srsStates, folderPath, to),
      }));
      const srsAfter = get();
      if (srsAfter.srsSettings.enabled && srsAfter.srsStates !== s.srsStates) {
        await saveStates(backend, srsAfter.srsStates, srsAfter.srsDaily);
      }
      await loadFromBackend();
    },

    // Bir notu çöp kutusuna taşı (kalıcı silmez; 30 gün saklanır). Açık sekme/aktif not kapatılır.
    deleteNote: async (path) => {
      if (!get().notes.some((n) => n.path === path)) return;
      // Silinen not açıksa son yazılanlar önce diske: çöpten geri yüklenince eksik çıkmasın.
      if (get().activeNote === path) await leaveDraft();
      try {
        await backend.trashNote(path);
      } catch (err) {
        console.error("[deleteNote] trashNote başarısız:", err);
        await notifyError(i18n.t("errors.deleteNote", { detail: errText(err) }));
        return;
      }
      // Durum silmeden SONRA okunur: beklerken açılan sekme/yazılan taslak ezilmesin.
      const s = get();
      const openTabs = s.openTabs.filter((p) => p !== path);
      const pinnedTabs = s.pinnedTabs.filter((p) => p !== path);
      const activeChanged = s.activeNote === path;
      const activeNote = activeChanged ? openTabs[openTabs.length - 1] ?? null : s.activeNote;
      // Aktif not silindiyse: taslağı YENİ aktif nota göre sıfırla. Aksi halde silinen notun
      // taslağı autosave ile yeni nota yazılıp onu bozardı (kök neden). draftPath sadece
      // gerçek bir markdown notuna işaret eder; çizim/boş ise null → autosave yazmaz.
      const nextNote = activeChanged && activeNote ? s.notes.find((n) => n.path === activeNote) : null;
      const draftPatch = activeChanged
        ? nextNote?.kind === "note"
          ? { draft: s.noteContents[activeNote!] ?? "", draftPath: activeNote }
          : { draft: "", draftPath: null, draftConflict: null }
        : {};
      set({
        openTabs,
        pinnedTabs,
        activeNote,
        favorites: s.favorites.filter((p) => p !== path),
        ...draftPatch,
      });
      await loadFromBackend(); // trash'i de tazeler
    },

    loadTrash: refreshTrash,

    restoreNote: async (trashName) => {
      await backend.restoreFromTrash(trashName);
      await loadFromBackend();
    },

    purgeNote: async (trashName) => {
      await backend.purgeTrashItem(trashName);
      await refreshTrash();
    },

    emptyTrash: async () => {
      const entries = get().trash;
      await Promise.all(entries.map((e) => backend.purgeTrashItem(e.trashName).catch(() => {})));
      await refreshTrash();
    },

    addTask: async () => {
      const text = get().quickText.trim();
      if (!text) return;
      // Kutuyu HEMEN boşalt: temizlik yazma bittikten sonra yapılsaydı, hızlı ikinci Enter
      // aynı metni okuyup görevi iki kez eklerdi.
      set({ quickText: "" });
      await queueFileOp(async () => {
        // Açık notun yazılmamış hali önce diske: yoksa görev yazması "dış değişiklik"
        // sayılıp çakışma sorulur ya da taslak görev değişikliğini ezer (LOM-5).
        await flushDraft();
        let line: string;
        try {
          // Görevler günlük nottan ayrı: ayrı "Yapılacaklar.md" dosyasına eklenir.
          // Dosya yoksa başlık bellekte kurulur — iki ayrı yazma (oluştur + ekle) yapılmaz.
          const content = (await backend.exists(TASKS_FILE))
            ? await backend.readNote(TASKS_FILE)
            : "# Yapılacaklar\n";
          line = buildTaskLine(text, todayISO());
          const next = insertTaskUnderHeading(content, TODO_HEADING, line);
          await backend.writeNote(TASKS_FILE, next);
        } catch (e) {
          // Yazılamadıysa metni geri ver — kullanıcı yazdığını kaybetmesin.
          set((st) => ({ quickText: st.quickText || text }));
          await notifyError(i18n.t("errors.addTask", { detail: errText(e) }));
          return;
        }
        // Yeni görev gününün en üstünde görünsün (LOM-69): anahtar ayrıştırılmış açıklamadan
        // (tarih/etiket ayıklanmış) üretilir; yeniden yükleme bu sırayla grupları kurar.
        const parsed = parseTaskLine(TASKS_FILE, 0, line);
        if (parsed) {
          const s = get();
          set({ taskOrder: orderForNewTask([...s.parsedTasks, ...s.gcalTasks], parsed, s.taskOrder) });
        }
        await loadFromBackend();
      });
    },

    toggleTask: async (id) =>
      queueFileOp(async () => {
        const sep = id.lastIndexOf(":");
        const file = id.slice(0, sep);
        const line = Number(id.slice(sep + 1));
        // Takvim maddesi: işaret etkinlik açıklamasına yazılır, kasaya dokunulmaz.
        if (isGcalTaskFile(file)) return gcalPatchItem(file, line, (t) => ({ done: !t.done }));
        // Açık notun yazılmamış hali önce diske: yoksa görev yazması "dış değişiklik"
        // sayılıp çakışma sorulur ya da taslak görev değişikliğini ezer (LOM-5).
        await flushDraft();
        const s = get(); // sırada bekleyen önceki yazmadan SONRAKİ satır numaraları
        // Beklenen satır metni: dosya arada dışarıdan değiştiyse (senkron, başka pencere)
        // satır numarası kaymış olur ve kullanıcı A'yı işaretlerken B işaretlenirdi.
        const task = s.parsedTasks.find((p) => p.file === file && p.line === line);
        try {
          const content = await backend.readNote(file);
          // Tarihsiz tekrarlı görevin sonraki örneği günlük notun gününden sayılır (LOM-48).
          const next = toggleTaskInContent(content, line, todayISO(), task?.raw, noteDateOf(file));
          if (next === content) {
            // Satır kaymış (ya da zaten aynı): yazma, listeyi tazele ki kullanıcı güncel
            // hâli görsün ve tekrar deneyebilsin.
            await loadFromBackend();
            if (task) await notifyError(i18n.t("errors.taskStale"));
            return;
          }
          await backend.writeNote(file, next);
        } catch (e) {
          await notifyError(i18n.t("errors.updateTask", { detail: errText(e) }));
          return;
        }
        await loadFromBackend();
      }),

    selectTask: (selectedTask) => set({ selectedTask }),
    addModalLayer: (delta) => set((s) => ({ modalLayers: Math.max(0, s.modalLayers + delta) })),

    // Görev detayını (açıklama/tarih/öncelik) dosyaya yaz.
    updateTask: async (id, patch) =>
      queueFileOp(async () => {
        const sep = id.lastIndexOf(":");
        const file = id.slice(0, sep);
        const line = Number(id.slice(sep + 1));
        // Takvim maddesi: yalnız metin yazılır (tarih/öncelik/tekrar etkinliğe ait).
        if (isGcalTaskFile(file)) return gcalPatchItem(file, line, () => gcalTextPatch(patch));
        // Açık notun yazılmamış hali önce diske: yoksa görev yazması "dış değişiklik"
        // sayılıp çakışma sorulur ya da taslak görev değişikliğini ezer (LOM-5).
        await flushDraft();
        const s = get(); // sırada bekleyen önceki yazmadan SONRAKİ satır numaraları
        const task = s.parsedTasks.find((p) => p.file === file && p.line === line);
        if (!task) return;
        try {
          const content = await backend.readNote(file);
          // Satır kaymışsa applyTaskPatch içeriği DEĞİŞTİRMEDEN döndürür ve
          // eskiden aynı içerik sessizce geri yazılıyordu: kullanıcı kaydettim
          // sanıyor, değişiklik bir an görünüp kayboluyordu. toggleTask bu
          // durumda düzgünce uyarıyor; burada da aynısı yapılır.
          if (!taskLineMatches(content, line, task.raw)) {
            await loadFromBackend();
            await notifyError(i18n.t("errors.taskStale"));
            return;
          }
          await backend.writeNote(file, applyTaskPatch(content, line, task, patch));
        } catch (e) {
          await notifyError(i18n.t("errors.updateTask", { detail: errText(e) }));
          return;
        }
        await loadFromBackend();
      }),

    // "Günü planla": seçilen görevlerin 📅 (yoksa ⏳) tarihini bugüne çek. Dosya başına tek
    // okuma + tek yazma; satır sayısı değişmediği için aynı dosyadaki satırlar kaymaz.
    rescheduleTasksToToday: async (ids) =>
      queueFileOp(async () => {
        // Açık notun yazılmamış hali önce diske: yoksa görev yazması "dış değişiklik"
        // sayılıp çakışma sorulur ya da taslak görev değişikliğini ezer (LOM-5).
        await flushDraft();
        const batches = planRescheduleBatches(ids, get().parsedTasks);
        if (batches.size === 0) return;
        const today = todayISO();
        let stale = false;
        let failure: unknown;
        for (const [file, items] of batches) {
          try {
            const content = await backend.readNote(file);
            const r = rescheduleTasksInContent(content, items, today);
            if (r.stale.length) stale = true; // dışarıdan değişen satıra dokunulmadı
            if (r.changed) await backend.writeNote(file, r.content);
          } catch (e) {
            failure ??= e; // bir dosya yazılamazsa diğerleri yine denenir
          }
        }
        await loadFromBackend();
        if (failure !== undefined) await notifyError(i18n.t("errors.updateTask", { detail: errText(failure) }));
        else if (stale) await notifyError(i18n.t("errors.taskStale"));
      }),

    // Görevi tek yazımda kaydet: satır yaması + (varsa) girintili çocuk bloğu (alt görevler + notlar).
    saveTask: async (id, patch, notes, subtasks) =>
      queueFileOp(async () => {
        const sep = id.lastIndexOf(":");
        const file = id.slice(0, sep);
        const line = Number(id.slice(sep + 1));
        // Takvim maddesi: yalnız metin yazılır; notlar ve alt görevler yok sayılır.
        if (isGcalTaskFile(file)) return gcalPatchItem(file, line, () => gcalTextPatch(patch));
        // Açık notun yazılmamış hali önce diske: yoksa görev yazması "dış değişiklik"
        // sayılıp çakışma sorulur ya da taslak görev değişikliğini ezer (LOM-5).
        await flushDraft();
        const s = get();
        const task = s.parsedTasks.find((p) => p.file === file && p.line === line);
        if (!task) return;
        try {
          const content = await backend.readNote(file);
          // KRİTİK: satır kaymışsa applyTaskPatch reddediyor ama setTaskChildren
          // bundan habersiz çalışıyordu. O satırda artık BAŞKA bir görev
          // duruyorsa kullanıcının alt görev/not bloğu onun altına yazılıyor ve
          // onun mevcut alt satırları siliniyordu — geri alınamaz veri kaybı.
          if (!taskLineMatches(content, line, task.raw)) {
            await loadFromBackend();
            await notifyError(i18n.t("errors.taskStale"));
            return;
          }
          let next = applyTaskPatch(content, line, task, patch);
          // Alt görevler ve notlar aynı çocuk bloğunu paylaşır — tek seferde birlikte yazılır.
          if (notes !== undefined || subtasks !== undefined) {
            const subs = subtasks ?? getSubtasks(next, line).map((x) => ({ text: x.text, done: x.done }));
            const nts = notes ?? getTaskNotes(next, line);
            next = setTaskChildren(next, line, subs, nts);
          }
          await backend.writeNote(file, next);
        } catch (e) {
          await notifyError(i18n.t("errors.saveTask", { detail: errText(e) }));
          return;
        }
        await loadFromBackend();
      }),

    // Görev sırasını değiştir (sürükle-bırak): sürüklenen görevi hedefin ÖNÜNE/ARKASINA tam yerleştir.
    // Uygulama düzeyi manuel sıra (dosyadan bağımsız, dosyalar arası çalışır, kalıcı).
    // Farklı bir gün grubuna bırakılırsa görev o güne yeniden planlanır (tarih dosyaya yazılır).
    reorderTask: async (fromId, toId, position) =>
      queueFileOp(async () => {
        // Açık notun yazılmamış hali önce diske: yoksa görev yazması "dış değişiklik"
        // sayılıp çakışma sorulur ya da taslak görev değişikliğini ezer (LOM-5).
        await flushDraft();
        const s = get();
        const parse = (id: string) => {
          const sep = id.lastIndexOf(":");
          return { file: id.slice(0, sep), line: Number(id.slice(sep + 1)) };
        };
        const d = parse(fromId);
        const tg = parse(toId);
        const dTask = findTask(d.file, d.line);
        const tTask = findTask(tg.file, tg.line);
        if (!dTask || !tTask) return;
        if (dTask.file === tTask.file && dTask.line === tTask.line) return;

        // Günlük nottan gün alan tarihsiz görev de o günün grubunda (LOM-47).
        const tDate = planDate(tTask);
        const dDate = planDate(dTask);
        // Takvim maddesinin günü etkinliğe ait: başka güne taşınmaz, yalnız gün içinde sıralanır.
        if (isGcalTaskFile(dTask.file) && tDate !== dDate) return;

        // 1) Farklı güne sürüklendiyse görevi hedefin gününe taşı (kullandığı tarih alanını koru).
        let parsedTasks = s.parsedTasks;
        let rescheduled = false;
        if (tDate && dDate !== tDate) {
          const field: "scheduled" | "due" = dTask.scheduled && !dTask.due ? "scheduled" : "due";
          const content = await backend.readNote(dTask.file);
          // Satır kaymışsa yazma hiç olmuyor ama aşağıda `rescheduled` true
          // yapılıp yerel liste güncelleniyordu: ekranda taşınmış görünen görev
          // diskte eski gününde kalıyordu.
          if (!taskLineMatches(content, dTask.line, dTask.raw)) {
            await loadFromBackend();
            await notifyError(i18n.t("errors.taskStale"));
            return;
          }
          await backend.writeNote(dTask.file, applyTaskPatch(content, dTask.line, dTask, { [field]: tDate }));
          // Yerel kopyayı güncelle ki gruplama yeni günü hemen yansıtsın.
          parsedTasks = s.parsedTasks.map((p) =>
            p.file === dTask.file && p.line === dTask.line ? { ...p, [field]: tDate } : p
          );
          rescheduled = true;
        }

        // 2) Hedef grubun (aynı gün; tarihsizse aynı kaynak not) sıralı, açık kardeşleri —
        //    sürüklenen hariç. Komşuların değerleri arasından midpoint ile kesin yerleştir.
        const inTargetGroup = (p: (typeof parsedTasks)[number]) => {
          const pd = planDate(p);
          return tDate ? pd === tDate : !pd && p.file === tTask.file;
        };
        const sibs = [...parsedTasks, ...s.gcalTasks]
          .filter(
            (p) =>
              !p.done &&
              inTargetGroup(p) &&
              !(p.file === dTask.file && p.line === dTask.line)
          )
          .sort((x, y) => taskSortVal(x, s.taskOrder) - taskSortVal(y, s.taskOrder));

        const tIdx = sibs.findIndex((p) => p.file === tTask.file && p.line === tTask.line);
        const insertIdx = position === "after" ? tIdx + 1 : tIdx;
        const prev = sibs[insertIdx - 1];
        const next = sibs[insertIdx];
        const prevVal = prev ? taskSortVal(prev, s.taskOrder) : undefined;
        const nextVal = next ? taskSortVal(next, s.taskOrder) : undefined;
        let newVal: number;
        if (prevVal != null && nextVal != null) newVal = (prevVal + nextVal) / 2;
        else if (nextVal != null) newVal = nextVal - 1;
        else if (prevVal != null) newVal = prevVal + 1;
        else newVal = 0;

        const taskOrder = { ...s.taskOrder, [taskOrderKey(dTask.file, dTask.description)]: newVal };
        if (rescheduled) {
          set({ taskOrder });
          await loadFromBackend();
        } else {
          set({ taskOrder, parsedTasks, ...taskViews(parsedTasks, get().gcalTasks, taskOrder) });
        }
      }),

    // — GitHub —
    ghBeginAuth: async () => {
      // Kodu göster; GitHub'a yönlendirme yalnız kullanıcı "kodu kopyala" butonuna
      // basınca olur (bkz GitHubDeviceModal) — kopyalamadan sayfaya atlamasın.
      set({ ghStatus: null });
      const d = await gh.deviceStart();
      set({ ghDevice: d });
    },
    /** Kodu panoya kopyala, ardından GitHub onay sayfasını aç (bkz ghBeginAuth notu). */
    ghCopyCodeAndOpen: async () => {
      const d = get().ghDevice;
      if (!d) return;
      try {
        await navigator.clipboard.writeText(d.user_code);
      } catch {
        /* pano izinsiz olabilir — yine de GitHub'a yönlendir */
      }
      gh.openUrl(d.verification_uri).catch(() => {});
    },
    ghCancelAuth: () => set({ ghDevice: null }),
    ghPoll: async () => {
      const d = get().ghDevice;
      if (!d) return "no_device";
      const res = await gh.devicePoll(d.device_code);
      if (res.status === "ok" && res.access_token) {
        const token = res.access_token;
        const user = await gh.user(token);
        set({ ghToken: token, ghUser: user, ghDevice: null, ghStatus: null });
        return "ok";
      }
      return res.status;
    },
    ghDisconnect: () =>
      set({ ghToken: null, ghUser: null, ghRepo: null, ghDevice: null, ghStatus: null }),
    ghLoadRepos: async () => {
      const token = get().ghToken;
      if (!token) return [];
      return gh.listRepos(token);
    },
    ghCreateRepo: async (name, priv_) => {
      const token = get().ghToken;
      if (!token) return;
      const repo = await gh.createRepo(token, name, priv_);
      const s = get();
      if (s.vaultPath) get().setVaultRepo(s.vaultPath, repo);
      else set({ ghRepo: repo });
    },
    // Aktif kasaya repo ata (kasaya bağlı saklanır); kasa yoksa global ghRepo.
    ghSelectRepo: (repo) => {
      const s = get();
      if (s.vaultPath) get().setVaultRepo(s.vaultPath, repo);
      else set({ ghRepo: repo });
      // Yeni repo → aktif kasanın senkron temeli sıfırlanır (temel başka repoya ait sayılır, ayrıca silinir).
      const vp = get().vaultPath;
      if (vp) set((st) => ({ vaults: withVaultBase(st.vaults, vp, null, null) }));
    },
    ghSync: () => {
      if (ghSyncInFlight) return ghSyncInFlight;
      const run = async () => {
        const s = get();
        if (!s.ghToken || !s.ghRepo) {
          set({ ghStatus: "Bağlantı ve depo gerekli" });
          return;
        }
        if (!s.vaultPath) {
          set({ ghStatus: "needVault" });
          return;
        }
        set({ ghSyncing: true, ghStatus: null, ghLastAttempt: Date.now() });
        // Senkron bitti mi: sonra gelen kasa yenilemesi hata verirse senkron başarısız sayılmaz.
        let synced = false;
        try {
          // Açık notun son yazılanları önce diske: senkron diski okur, yazılmamış metin gönderilmez.
          await flushDraft();
          // Bekleyen kalınan yer de önce kitap kaydına (LOM-92): senkron diski okur, 2 sn gecikmeyle
          // bekleyen konum yazılmamışsa gönderilmez ve son saniyelerin ilerlemesi kaybolurdu.
          await get().libraryFlushPosition();
          if (s.platformMobile) {
            // Mobil: git2 yok → GitHub REST (Git Data API) ile senkron.
            const [owner, repo] = s.ghRepo.full_name.split("/");
            const branch = s.ghRepo.default_branch || "main";
            // Temel KASA başına (LOM-114): başka kasanın temeli asla kullanılmaz; yoksa temelsiz (güvenli) senkron.
            const syncBase = getVaultBase(s.vaults, s.vaultPath, s.ghRepo.full_name);
            const syncPath = s.vaultPath;
            const res = await gh.apiSync(s.vaultPath, owner, repo, branch, s.ghToken, syncBase);
            set({
              ghSyncing: false,
              ghSyncFailed: false,
              ghLastSync: new Date().toISOString(),
              // Sonuç, senkron başladığı kasaya yazılır (süren senkronda kasa değişmiş olabilir).
              vaults: withVaultBase(get().vaults, syncPath, s.ghRepo.full_name, res.base_sha ?? null),
              ghStatus: res.merged.length
                ? `merged:${res.merged.length}`
                : res.pulled
                  ? "pulledPushed"
                  : "pushed",
            });
            synced = true;
            await get().reloadVault();
          } else {
            // Masaüstü: git2 tabanlı senkron.
            const login = s.ghUser?.login ?? "loomen";
            const res = await gh.sync(
              s.vaultPath,
              s.ghRepo.clone_url,
              s.ghToken,
              login,
              `${login}@users.noreply.github.com`
            );
            set({
              ghSyncing: false,
              ghSyncFailed: false,
              ghLastSync: new Date().toISOString(),
              ghStatus: res.merged.length ? `merged:${res.merged.length}` : res.pulled ? "pulledPushed" : "pushed",
            });
            synced = true;
            await get().reloadVault();
          }
        } catch (e) {
          console.error("GitHub senkronu başarısız", e);
          set({ ghSyncing: false, ghSyncFailed: !synced, ghStatus: String(e) });
        } finally {
          // Hangi yoldan çıkılırsa çıkılsın düğmeler kilitli kalmasın.
          if (get().ghSyncing) set({ ghSyncing: false });
        }
      };
      const p = run().finally(() => {
        if (ghSyncInFlight === p) ghSyncInFlight = null;
      });
      ghSyncInFlight = p;
      return p;
    },
    ghSetAutoSync: (ghAutoSync) => set({ ghAutoSync }),

    // ---------- Google Takvim ----------
    gcalConnect: async () => {
      const mobile = get().platformMobile;
      const clientId = mobileClientId(get().platformOs); // iOS/Android'e göre
      // Mobil: platform client id yeter (secret yok). Masaüstü: client id + secret.
      if (mobile ? !clientId : !GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) {
        set({ gcalStatus: "noClientId" });
        return;
      }
      set({ gcalConnecting: true, gcalStatus: null });
      try {
        const tokens = mobile ? await gcal.mobileLogin(clientId) : await gcal.login();
        // Etkinlik izni işaretlenmeden dönüldüyse bağlı görünmesin; ne yapacağı söylensin.
        if (!hasGcalEventScope(tokens.scope)) {
          set({ gcalConnecting: false, gcalStatus: "missingScope" });
          return;
        }
        set({ gcalTokens: tokens, gcalExpiresAt: Date.now() + tokens.expires_in * 1000 });
        const user = await gcal.userinfo(tokens.access_token);
        set((s) => ({
          gcalUser: user,
          gcalConnecting: false,
          gcalCalendarId: s.gcalCalendarId ?? "primary",
          gcalCalendarName: s.gcalCalendarName ?? "primary",
        }));
        // Bağlanınca ilk senkron: etkinlikler görsel takvimde + ajandada hemen görünsün.
        void get().gcalSync();
      } catch (e) {
        set({ gcalConnecting: false, gcalStatus: String(e) });
      }
    },
    gcalDisconnect: () => {
      gcalCalendarGen++;
      gcalViewMonth = null;
      gcalPullQueued = false;
      set({
        gcalTokens: null,
        gcalExpiresAt: null,
        gcalUser: null,
        gcalCalendarId: null,
        gcalCalendarName: null,
        gcalLastPullAt: null,
        gcalStatus: null,
      });
      applyGcalEvents([]);
    },
    gcalLoadCalendars: async () => {
      const token = await ensureGcalAccess();
      if (!token) return [];
      return gcal.listCalendars(token);
    },
    gcalSelectCalendar: (id, name) => {
      const changed = id !== (get().gcalCalendarId ?? "primary");
      if (changed) gcalCalendarGen++;
      set({ gcalCalendarId: id, gcalCalendarName: name });
      if (changed) {
        applyGcalEvents([]);
        gcalPullQueued = true;
      }
      void get().gcalPull();
    },
    gcalSetViewMonth: (month) => {
      if (gcalViewMonth?.y === month.y && gcalViewMonth.m === month.m) return;
      gcalViewMonth = month;
      gcalPullQueued = true;
      void get().gcalPull();
    },
    gcalPull: () => {
      if (gcalPullInFlight) {
        if (get().gcalLastPullAt === null) gcalPullQueued = true;
        return gcalPullInFlight;
      }
      gcalPullInFlight = Promise.resolve().then(async () => {
        try {
          do {
            gcalPullQueued = false;
            await pullGcalEvents();
          } while (gcalPullQueued);
        } finally {
          gcalPullInFlight = null;
        }
      });
      return gcalPullInFlight;
    },
    gcalSync: () => {
      // Çakışan çağrılar (aralık, bağlanma, açılış) birlikte koşmaz: çalışan sözü paylaşılır.
      if (gcalSyncInFlight) return gcalSyncInFlight;
      gcalSyncInFlight = (async () => {
        const calendarGen = gcalCalendarGen;
        const token = await ensureGcalAccess();
        if (calendarGen !== gcalCalendarGen) return;
        if (!token) {
          if (!get().gcalTokens) {
            set({ gcalStatus: "needAuth" });
          }
          return;
        }
        const s0 = get();
        const vault = s0.vaultPath;
        if (!vault) {
          set({ gcalStatus: "needVault" });
          return;
        }
        // Görevler bu kasa için okunmadan çalışma: parsedTasks boşken yetim-silme bütün etkinlikleri silerdi.
        if (tasksLoadedBackend !== backend) return;
        const calId = s0.gcalCalendarId ?? "primary";
        set((s) => ({ gcalSyncing: true, gcalStatus: s.gcalStatus === "authExpired" ? s.gcalStatus : null }));
        try {
          const tz = localTimeZone();
          // PUSH: tarihli + tamamlanmamış görevler → etkinlik (oluştur/güncelle).
          const desired = s0.parsedTasks.filter((t) => t.due && !t.done && t.description.trim());
          const prevMap = s0.gcalMap[vault] ?? {};
          const nextMap: Record<string, string> = {};
          const desiredKeys = new Set<string>(); // istenen tüm anahtarlar (başarısız upsert dahil)
          let pushFailed = 0;
          let firstPushError: string | null = null;
          let authAbort = false;
          for (const t of desired) {
            const key = `${t.file}::${t.description}`;
            if (desiredKeys.has(key)) continue; // aynı dosyada birebir aynı görev → tek etkinlik
            desiredKeys.add(key);
            const payload = taskToEventPayload({
              summary: t.description,
              due: t.due!,
              time: t.time,
              loomenKey: key,
              timeZone: tz,
            });
            try {
              const res = await gcal.upsertEvent(token, calId, prevMap[key] ?? null, payload);
              nextMap[key] = res.id;
            } catch (e1) {
              if (isGcalAuthError(e1)) {
                pushFailed++;
                firstPushError ??= String(e1);
                authAbort = true;
                break;
              }
              // Güncellenecek etkinlik silinmişse (404/410) → yeniden oluştur.
              try {
                const res = await gcal.upsertEvent(token, calId, null, payload);
                nextMap[key] = res.id;
              } catch (e2) {
                pushFailed++;
                firstPushError ??= String(e2);
                // Geçici hata → eski eşlemeyi koru ki yetim-silme bu etkinliği silmesin / kopya açılmasın.
                if (prevMap[key]) nextMap[key] = prevMap[key];
                if (isGcalAuthError(e2)) {
                  authAbort = true;
                  break;
                }
              }
            }
          }
          // Yetki hatasında denenmeyen anahtarların eşlemesi korunur; hiçbir şey silinmez, çekme atlanır.
          if (authAbort) for (const [k, id] of Object.entries(prevMap)) if (!(k in nextMap)) nextMap[k] = id;
          // Yetim etkinlikleri sil: yalnızca artık İSTENMEYEN anahtarlar (başarısız upsert'ler değil).
          // Güvenlik ağı: istenen liste boşken eski eşleme doluysa silme, eşlemeyi koru.
          const skipOrphans = authAbort || shouldSkipOrphanDelete(desiredKeys.size, Object.keys(prevMap).length);
          if (!authAbort && skipOrphans)
            for (const [k, id] of Object.entries(prevMap)) if (!(k in nextMap)) nextMap[k] = id;
          for (const [key, id] of skipOrphans ? [] : Object.entries(prevMap)) {
            if (!desiredKeys.has(key)) {
              try {
                await gcal.deleteEvent(token, calId, id);
              } catch {
                /* yoksay */
              }
            }
          }
          // PULL: normal aralığı ve açık ayı çek (kendi görevlerimizi hariç tut).
          const viewMonth = gcalViewMonth;
          const { timeMin, timeMax } = gcalWindow();
          const gen = gcalEventsGen;
          let events: GEvent[] | null = null;
          let pullError: string | null = null;
          if (!authAbort && calendarGen === gcalCalendarGen) {
            try {
              events = (await gcal.listEvents(token, calId, timeMin, timeMax)).filter((e) => !e.loomen);
            } catch (e) {
              pullError = String(e);
              // push sonucu yine de kaydedilir; eldeki etkinlikler/maddeler kalır
            }
          }
          const res = gcalSyncStatus({
            pushTotal: desiredKeys.size,
            pushFailed,
            firstPushError,
            pullError,
          });
          const currentCalendar = calendarGen === gcalCalendarGen;
          const status = res.code === "partial" ? i18n.t("gcal.partial", { detail: res.detail ?? "" }) : res.code;
          set((s) => ({
            gcalSyncing: false,
            ...(currentCalendar && res.code === "synced" && { gcalLastSync: new Date().toISOString() }),
            ...(currentCalendar && res.code !== "authExpired" && { gcalStatus: status }),
            gcalMap: { ...s.gcalMap, [vault]: nextMap },
          }));
          if (calendarGen !== gcalCalendarGen) return;
          if (res.code === "authExpired") reportGcalAuthExpired();
          // Yalnız okuma başarısızsa uyarıyı sonraki başarılı okuma kaldırabilsin.
          if (res.code === "partial" && pushFailed === 0) gcalPullError = status;
          // Çekme sürerken bir madde Google'a yazıldıysa bu (daha eski) liste uygulanmaz.
          if (events && gen === gcalEventsGen && viewMonth === gcalViewMonth) applyGcalEvents(events);
        } catch (e) {
          set({ gcalSyncing: false, ...(calendarGen === gcalCalendarGen && { gcalStatus: String(e) }) });
        }
      })().finally(() => {
        gcalSyncInFlight = null;
      });
      return gcalSyncInFlight;
    },
    gcalSetAutoSync: (gcalAutoSync) => set({ gcalAutoSync }),

    // ---------------------------------------------------------------- AI asistanı

    // Asistan ilk kez açıldığında hazır bir Gemini sağlayıcısı kurulur: Google'ın ücretsiz
    // kotası bu iş için yeterli, kullanıcıya yalnızca anahtarı yapıştırmak kalır.
    aiSetEnabled: (aiEnabled) => {
      set({ aiEnabled });
      if (aiEnabled && get().aiProviders.length === 0) get().aiAddProvider("gemini");
    },

    aiSetExcluded: (aiExcluded) => set({ aiExcluded }),

    aiSetShowContext: (aiShowContext) => set({ aiShowContext }),

    aiSetCanWrite: (aiCanWrite) => set({ aiCanWrite }),

    aiSetVoiceAutoSend: (aiVoiceAutoSend) => set({ aiVoiceAutoSend }),

    aiAddProvider: (kind) => {
      const s = get();
      const id = newProviderId(kind, s.aiProviders);
      // Ad boş bırakılır: arayüz boşsa sağlayıcı türünü gösterir, böylece aynı ad iki kez yazılmaz.
      const provider: AiProvider = { id, kind, label: "", model: DEFAULT_MODEL[kind] };
      set({
        aiProviders: [...s.aiProviders, provider],
        aiActiveProviderId: s.aiActiveProviderId ?? id,
      });
      return id;
    },

    aiUpdateProvider: (id, patch) =>
      set((s) => ({ aiProviders: s.aiProviders.map((p) => (p.id === id ? { ...p, ...patch } : p)) })),

    aiRemoveProvider: async (id) => {
      // Sağlayıcı silinince anahtarı da işletim sistemi deposundan sil — artık sahipsiz kalmasın.
      await aiKeys.remove(id).catch(() => {});
      set((s) => {
        const aiProviders = s.aiProviders.filter((p) => p.id !== id);
        const active = s.aiActiveProviderId === id ? (aiProviders[0]?.id ?? null) : s.aiActiveProviderId;
        return { aiProviders, aiActiveProviderId: active };
      });
    },

    aiSetActiveProvider: (aiActiveProviderId) => set({ aiActiveProviderId }),

    aiSaveKey: async (id, key) => {
      await aiKeys.set(id, key);
    },

    aiClearKey: async (id) => {
      await aiKeys.remove(id);
    },

    aiTestProvider: async (id) => {
      const p = get().aiProviders.find((x) => x.id === id);
      if (!p) throw new Error("Sağlayıcı bulunamadı");
      return testProvider(p);
    },

    aiSend: async (text) => {
      const body = text.trim();
      if (!body) return;
      const s0 = get();
      if (s0.aiBusy) return;
      const provider = s0.aiProviders.find((p) => p.id === s0.aiActiveProviderId);
      if (!provider) {
        set({
          aiMessages: [
            ...s0.aiMessages,
            { id: `err-${Date.now()}`, role: "assistant", content: "", error: "Önce ayarlardan bir sağlayıcı ekleyin." },
          ],
        });
        return;
      }
      // Kütüphane (LOM-87): raf henüz okunmadıysa önce okunur (kitap soruları boş raf görmesin).
      if (s0.features.library && (!s0.booksLoaded || libraryVaultOf !== backend)) {
        set({ aiBusy: true });
        try {
          await get().libraryLoad();
        } catch (e) {
          console.error("[ai] kütüphane okunamadı:", e);
          void notifyError(i18n.t("ai.library.loadError", { detail: errText(e) }), "info");
        } finally {
          set({ aiBusy: false });
        }
      }
      const s = get();

      // Bağlam: kasadaki notlarda arama (RAG). Yalnızca okuma yapılır, diske dokunulmaz.
      // Editördeki kaydedilmemiş taslak da hesaba katılır ki kullanıcının EKRANDA GÖRDÜĞÜ
      // metin sorulabilsin — aksi hâlde yeni yazdığı satır asistana görünmezdi.
      const contents: Record<string, string> = { ...s.noteContents };
      if (s.draftPath && s.draftPath === s.activeNote) contents[s.draftPath] = s.draft;

      const noteHits = retrieve(contents, body, { k: 6, excluded: s.aiExcluded });
      // Kütüphane (LOM-87): soruda geçen kitabın çizimleri not parçalarının önüne konur (kaynak =
      // kitabın notu); soru kitapla ilgiliyse raf özeti sistem metnine girer. Notu hariç tutulan
      // klasördeki kitap asistana verilmez.
      const shelf = s.features.library ? s.books.filter((b) => !isExcluded(b.notePath, s.aiExcluded)) : [];
      const lib = libraryPromptContext(shelf, body, {
        labels: libraryNoteLabels(),
        heading: i18n.t("ai.library.heading"),
      });
      // Kitap notunun kendi parçaları da kalır: kullanıcının nota yazdığı düşünceler orada.
      const hits = [...lib.hits, ...noteHits];
      const context = buildContext(hits);
      const system = buildSystemPrompt({
        activeNote: s.activeNote,
        context,
        canWrite: s.aiCanWrite,
        library: lib.library || null,
      });

      const stamp = Date.now();
      const userMsg: AiMessage = { id: `u-${stamp}`, role: "user", content: body };
      const replyId = `a-${stamp}`;
      const history = [...s.aiMessages, userMsg];
      set({
        aiMessages: [
          ...history,
          {
            id: replyId,
            role: "assistant",
            content: "",
            streaming: true,
            citations: context.citations,
            contextText: s.aiShowContext ? context.text : undefined,
          },
        ],
        aiBusy: true,
      });

      const patchReply = (patch: Partial<AiMessage>) =>
        set((st) => ({
          aiMessages: st.aiMessages.map((m) => (m.id === replyId ? { ...m, ...patch } : m)),
        }));

      try {
        const res = await chatStream(
          provider,
          history.filter((m) => !m.error).map((m) => ({ role: m.role, content: m.content })),
          {
            system,
            onStart: (aiRequestId) => set({ aiRequestId }),
            onDelta: (delta) =>
              set((st) => ({
                aiMessages: st.aiMessages.map((m) =>
                  m.id === replyId ? { ...m, content: m.content + delta } : m
                ),
              })),
          }
        );
        // Öneri blokları cevaptan ayrılır: kullanıcı ham JSON değil, önizlemeli bir kart
        // görür. Blok yalnız bir NİYET beyanıdır; onaylanana kadar diske hiçbir şey gitmez.
        const parsed = splitProposals(res.text);
        patchReply({
          content: res.text,
          streaming: false,
          cancelled: res.cancelled || undefined,
          proposals: parsed.proposals.length ? parsed.proposals.map((pr) => ({ ...pr })) : undefined,
        });
      } catch (e) {
        patchReply({ streaming: false, error: String(e instanceof Error ? e.message : e) });
      } finally {
        set({ aiBusy: false, aiRequestId: null });
      }
    },

    aiCancel: () => {
      const id = get().aiRequestId;
      if (id) cancelChat(id);
    },

    aiTranscribe: async (wav) => {
      const s = get();
      const provider = s.aiProviders.find((p) => p.id === s.aiActiveProviderId);
      if (!provider) throw new Error("Önce ayarlardan bir sağlayıcı ekleyin.");
      set({ aiTranscribing: true });
      try {
        return await transcribe(provider, wav, s.lang);
      } finally {
        set({ aiTranscribing: false });
      }
    },

    // Asistanın not önerisini UYGULA. NOTE_SAFETY:
    //  - yalnız EKLEME ve YENİ NOT var; üzerine yazma/silme hiç yok, veri kaybı mümkün değil,
    //  - yazmadan önce bekleyen taslak diske geçer (autosave sonradan ateşleyip eklemeyi silmesin),
    //  - hedef açık notsa taslak da aynı içerikle güncellenir (draft ⇔ draftPath bağı korunur),
    //  - içerik DİSKTEN okunur; bellekteki kopya bayat olabilir (dış değişiklik/senkron).
    aiApplyProposal: async (messageId, index) => {
      const patch = (p: Partial<ProposalState>) =>
        set((st) => ({
          aiMessages: st.aiMessages.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  proposals: (m.proposals ?? []).map((pr, i) => (i === index ? { ...pr, ...p } : pr)),
                }
              : m,
          ),
        }));

      const msg = get().aiMessages.find((m) => m.id === messageId);
      const prop = msg?.proposals?.[index];
      if (!prop || prop.appliedPath) return; // iki kez uygulanmaz

      // Sıraya alınır: iki öneri aynı nota arka arkaya uygulanırsa ikisi de AYNI içeriği
      // okuyup birbirini ezerdi, ilk ekleme sessizce kaybolurdu.
      await queueFileOp(async () => {
        try {
          if (!(await flushDraft())) throw new Error("Açık not kaydedilemedi");
          const dir = prop.path.includes("/") ? prop.path.slice(0, prop.path.lastIndexOf("/")) : "";

          let target = prop.path;
          if (prop.action === "create") {
            // Çakışan ad ÜZERİNE YAZILMAZ: sıradaki boş ada geçilir.
            target = await uniquePath(target, (x) => backend.exists(x));
            if (dir) await backend.ensureDir(dir);
            await backend.writeNote(target, appendText("", prop.text));
          } else {
            if (!(await backend.exists(target))) {
              // Model olmayan bir nota eklemek isteyebilir; sessizce oluşturmak yerine
              // kullanıcıya söylenir — yanlış yola yazmanın tek çaresi budur.
              throw new Error(`Not bulunamadı: ${target}`);
            }
            const current = await backend.readNote(target);
            await backend.writeNote(target, appendText(current, prop.text));
            // Bellekteki kopya BİLEREK güncellenmiyor: aşağıdaki loadFromBackend, taslak
            // temizken (flushDraft sayesinde öyle) hem taslağı hem editörü yeni içerikle
            // tazeliyor (draftEpoch). Burada elle set edilseydi o tazeleme atlanır,
            // CodeMirror eski metinde kalır ve ilk tuşta autosave eklemeyi geri silerdi.
          }
          await loadFromBackend();
          patch({ appliedPath: target, error: undefined });
        } catch (e) {
          patch({ error: e instanceof Error ? e.message : String(e) });
        }
      });
    },

    aiClearChat: () => set({ aiMessages: [] }),

    // ——— Tekrar (aralıklı tekrar) ———
    // NOTE_SAFETY: buradaki hiçbir kod not dosyasına yazmaz. Yalnız Tekrar/ altındaki
    // üç dosya yazılır: durum.json, gecmis.jsonl, ayarlar.json; bir de tekrar listeleri
    // (Tekrar/Listeler/<id>.txt, LOM-65).

    srsLoad: async () => {
      // Ayar kasa açılırken zaten okunmaya başladı; burada da okunur (önceki okuma düştüyse
      // yeniden dener). Okunamazsa bellekteki ayar kalır, dosya varsayılan sayılmaz (LOM-71).
      await srsReadSettings();
      const src = backend;
      const { states: saved, daily, error: stateError } = await loadStates(backend);
      if (stateError) warnSrsUnreadable("srsStateUnreadable", stateError);
      else srsWarned.delete("srsStateUnreadable");
      const log = await loadLog(backend);
      const sec = avgSeconds(log.slice(-200).map((l) => l.ms));

      await reloadSrsLists(true);
      // Kasa değiştiyse ya da liste başka cihazdan silindiyse açık ayrıntı kapanır.
      const open = get().srsOpenListId;
      if (open && !get().srsLists.some((l) => l.id === open)) set({ srsOpenListId: null });
      const cfg = get().srsSettings;
      // Ayar okunmadıysa toplama yapılmaz, kayıtlı durumlar budanmadan kalır; ayar benimsenince
      // kartlar o ayarla toplanır (LOM-73).
      const r = rebuildSrsCards(cfg, saved, get().srsLists);
      // Oturum sürerken diskten gelen eski kayıt bellektekini ezmesin: daha yeni olan kazanır.
      const mem = get().srsStates;
      const merged: Record<string, SrsState> = r.skipped ? { ...saved } : { ...r.states };
      for (const [id, st] of Object.entries(mem)) {
        const disk = merged[id];
        if (!disk) continue;
        const a = st.last ? Date.parse(st.last) : 0;
        const b = disk.last ? Date.parse(disk.last) : 0;
        if (a > b || (a === b && st.reps > disk.reps)) merged[id] = st;
      }
      srsStatesOf = src;
      set({ srsLoaded: true, srsStates: merged, srsDaily: daily, srsCards: r.cards, srsSecPerCard: sec });
      if (!r.skipped && cfg.enabled && r.changed && r.cards.length > 0) await saveStates(backend, merged, daily);
    },

    srsSetSettings: async (patch) => {
      // Ayar okunmadan yazılmaz (LOM-71): kişinin desteleri ve sınırları varsayılanla ezilmesin.
      // Ekran bu durumda düğmeleri zaten göstermez.
      const src = backend;
      if (get().srsSettingsStatus !== "ready" || srsSettingsOf !== src) {
        console.warn("[srs] Tekrar ayarları okunmadan kayıt istendi; yazılmadı.");
        return;
      }
      const prev = get().srsSettings;
      const next = { ...prev, ...patch };
      set({ srsSettings: next });
      srsSettingsWriting++;
      srsSettingsSeq++;
      const op = srsSettingsOps.then(async () => {
        if (backend !== src || srsSettingsOf !== src) return false; // kasa değişti: eski kasaya yazma
        const raw = await saveSettings(src, next, srsSettingsRaw ?? null);
        if (raw !== null && srsSettingsOf === src) srsSettingsRaw = raw;
        return true;
      });
      srsSettingsOps = op.catch(() => {});
      let saved = false;
      try {
        saved = await op;
      } catch (e) {
        console.error("[srs] Tekrar ayarları kaydedilemedi:", e);
        // İyimser değişikliği geri al ve diskteki doğruyu baştan oku: bilinen metin unutulur ki
        // okuma "değişmedi" deyip bellekte yazılmamış ayarı bırakmasın (art arda iki kayıt).
        // Okunana kadar ayar yine "yükleniyor"dur, bekleyen yazım da okunmamış dosyaya yazmaz.
        if (srsSettingsOf === src) {
          srsSettingsRaw = undefined;
          set({ srsSettingsStatus: "loading", ...(get().srsSettings === next ? { srsSettings: prev } : {}) });
        }
        void notifyError(i18n.t("review.set.saveError", { detail: errText(e) }));
      } finally {
        srsSettingsWriting--;
        srsSettingsSeq++;
      }
      // Kayıt düştüyse (bu ya da öncesindeki) ayar diskten yeniden okunur.
      if (!saved || get().srsSettingsStatus !== "ready") {
        if (backend === src) await srsReadSettings();
        if (!saved) return;
      }
      // İşaretleme biçimleri değiştiyse kart listesi yeniden çıkarılmalı.
      if (patch.syntax || patch.excluded || patch.enabled) await regatherSrsCards(next, src);
    },

    srsRetrySettings: async () => {
      clearSrsSettingsRetry();
      if (srsSettingsOf !== backend) {
        claimSrsSettings();
        return;
      }
      await srsReadSettings();
    },

    srsApplyPreset: async (name) => {
      await get().srsSetSettings(SRS_PRESETS[name]);
    },

    srsStart: (deck) => {
      const s = get();
      const cfg = s.srsSettings;
      const deckId = deck === undefined ? s.srsDeck : deck;
      const d = deckId ? cfg.desteler.find((x) => x.id === deckId) : null;
      let cards = s.srsCards;
      if (d) {
        // Desteler notlardan tanımlanır; tekrar listelerinin kartları desteye girmez.
        cards = cards.filter(
          (c) =>
            !isListFile(c.file) &&
            (!d.folder || c.file === d.folder || c.file.startsWith(d.folder + "/")) &&
            (!d.tag || (s.noteContents[c.file] ?? "").includes("#" + d.tag)),
        );
      }
      const cfg2: SrsSettings = d
        ? { ...cfg, newPerDay: d.newPerDay ?? cfg.newPerDay, maxPerDay: d.maxPerDay ?? cfg.maxPerDay }
        : cfg;
      const now = new Date();
      const caps = d ? undefined : listNewCaps(s.srsLists, s.srsDaily[isoDay(now)], cfg);
      const q = buildQueue(cards, s.srsStates, s.srsDaily, cfg2, now, s.srsSecPerCard, caps);
      set({
        srsQueue: q.items,
        srsIndex: 0,
        srsShow: false,
        srsAnswered: 0,
        srsDeck: deckId ?? null,
        srsShownAt: Date.now(),
        screen: "review",
        // Genel oturum ya da deste bitince eski liste ayrıntısına değil sayfanın başına dönülür.
        srsOpenListId: null,
      });
    },

    srsStartList: (id) => {
      const s = get();
      const list = s.srsLists.find((l) => l.id === id);
      if (!list) return;
      const file = listPath(id);
      const cfg = s.srsSettings;
      const cfg2: SrsSettings = { ...cfg, newPerDay: Math.min(list.newPerDay ?? cfg.newPerDay, cfg.newPerDay) };
      const now = new Date();
      const caps = listNewCaps([list], s.srsDaily[isoDay(now)], cfg);
      const cards = s.srsCards.filter((c) => c.file === file);
      const q = buildQueue(cards, s.srsStates, s.srsDaily, cfg2, now, s.srsSecPerCard, caps);
      set({
        srsQueue: q.items,
        srsIndex: 0,
        srsShow: false,
        srsAnswered: 0,
        srsDeck: null,
        srsShownAt: Date.now(),
        screen: "review",
        // Oturum bitince liste ayrıntısına dönülür.
        srsOpenListId: id,
      });
    },

    srsOpenList: (id) => set({ srsOpenListId: id }),

    srsListSave: async (list) => {
      // Durumlar yüklenmeden yazılırsa durum.json yalnız liste kartlarıyla ezilirdi.
      if (!get().srsLoaded) await get().srsLoad();
      if (!srsListVault) await reloadSrsLists();
      const v = srsListVault;
      if (!v) throw new Error("Tekrar listeleri okunamadı; liste kaydedilmedi");
      await saveList(backend, list, v);
      // Ekrandaki liste dosyadakiyle birebir aynı olsun (temizlenmiş satırlar, boş satır yok).
      const stored = decodeList(list.id, v.raw[list.id]) ?? list;
      const lists = get().srsLists.some((l) => l.id === list.id)
        ? get().srsLists.map((l) => (l.id === list.id ? stored : l))
        : [...get().srsLists, stored];
      set({ srsLists: lists });
      const cfg = get().srsSettings;
      // Ayar okunmadıysa yalnız liste güncellenir; kartlar ayar benimsenince toplanır (LOM-73).
      const r = rebuildSrsCards(cfg, get().srsStates, lists);
      if (r.skipped) return;
      set({ srsCards: r.cards, srsStates: r.states });
      if (cfg.enabled && r.changed) await saveStates(backend, r.states, get().srsDaily);
    },

    srsListDelete: async (id) => {
      if (!get().srsLoaded) await get().srsLoad();
      if (!srsListVault) await reloadSrsLists();
      const v = srsListVault;
      if (!v) throw new Error("Tekrar listeleri okunamadı; liste silinmedi");
      await removeList(backend, id, v);
      const lists = get().srsLists.filter((l) => l.id !== id);
      const states = dropListStates(get().srsStates, listPath(id));
      const file = listPath(id);
      set({
        srsLists: lists,
        srsCards: get().srsCards.filter((c) => c.file !== file),
        srsStates: states,
        srsQueue: get().srsQueue.filter((q, i) => i < get().srsIndex || q.card.file !== file),
        srsOpenListId: get().srsOpenListId === id ? null : get().srsOpenListId,
      });
      if (get().srsSettings.enabled) await saveStates(backend, states, get().srsDaily);
    },

    srsEnsureLists: async () => {
      if (!srsListVault) await reloadSrsLists();
    },

    srsReveal: () => set({ srsShow: true }),

    srsEndSession: () => set({ srsQueue: [], srsIndex: 0, srsShow: false }),

    // ——— Alışkanlıklar (LOM-55) ———
    // NOTE_SAFETY: buradaki hiçbir kod not dosyasına yazmaz. Yalnız Alışkanlık/<id>.json yazılır;
    // silme çöp kutusuna taşır. Okunamayan dosyanın üstüne yazılmaz (core/habit/store.ts).

    habitLoad: async () => {
      const src = backend;
      // Sayaç ÇAĞRI anında alınır: okuma sırada beklerken atılan çentik de onu bayat yapar.
      const gen = habitGen;
      await queueHabitOp(async () => {
        const loaded = await loadHabits(src);
        if (backend !== src) return; // arada kasa değişti
        const { habits: disk, ...vault } = loaded;
        let habits = disk;
        if (gen !== habitGen) {
          // Okuma sürerken bellekte değişiklik oldu → bu sonuç bayat. Bu kasa hiç okunmadıysa
          // (ilk okuma sürerken eklendi) yine de benimsenir: bellekteki yeni kayıtlar diskin
          // üstüne bindirilir, sıradaki yazma onları dosyaya taşır.
          if (habitVaultOf === src && habitVault) return;
          const mem = new Map(get().habits.map((h) => [h.id, h]));
          habits = [...disk.map((h) => mem.get(h.id) ?? h), ...[...mem.values()].filter((h) => !disk.some((d) => d.id === h.id))];
          habits.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
        }
        habitVault = vault;
        habitVaultOf = src;
        const detail = get().habitDetailId;
        set({
          habits,
          habitsLoaded: true,
          habitBroken: vault.broken,
          // Açık tur başka cihazda silindiyse listeye dön.
          habitDetailId: detail && habits.some((h) => h.id === detail) ? detail : null,
        });
      });
    },

    habitAdd: async (input) => {
      const h = newHabit(input, habitToday(), Date.now()); // geçersiz girdi burada hata atar
      return (await habitCommit([h], true)) ? h : null;
    },

    habitToggleDay: async (id, day) => {
      const h = habitById(id);
      if (!h) return;
      const next = habitToggle(h, day, habitToday());
      if (next !== h) await habitCommit([next]);
    },

    habitToggleExcused: async (id, day) => {
      const h = habitById(id);
      if (!h) return;
      const next = habitSetExcused(h, day, !h.excused.includes(day), habitToday());
      if (next !== h) await habitCommit([next]);
    },

    habitQuit: async (id) => {
      const h = habitById(id);
      if (!h) return;
      const next = quitHabit(h, Date.now());
      if (next !== h) await habitCommit([next]);
    },

    habitDelete: async (id) => {
      if (!habitById(id)) return;
      const src = backend;
      habitGen++;
      set((s) => ({
        habits: s.habits.filter((h) => h.id !== id),
        habitDetailId: s.habitDetailId === id ? null : s.habitDetailId,
      }));
      try {
        await queueHabitOp(async () => {
          if (backend !== src || habitVaultOf !== src || !habitVault) throw new HabitVaultChanged("Kasa değişti");
          await removeHabit(src, id, habitVault);
        });
        void refreshTrash();
      } catch (e) {
        await habitFailed(e);
      }
    },

    habitRestart: async (id) => {
      const h = habitById(id);
      if (!h) return null;
      const today = habitToday();
      if (hasNewerLive(h, today)) return null;
      const next = habitRestartRound(h, today, Date.now());
      return (await habitCommit([next, ...retire(h, today)])) ? next : null;
    },

    habitNewRound: async (id, opts) => {
      const h = habitById(id);
      if (!h) return null;
      const today = habitToday();
      if (hasNewerLive(h, today)) return null;
      const next = habitNextRound(h, opts, today, Date.now()); // aralık dışı süre/ileri tarih hata atar
      return (await habitCommit([next, ...retire(h, today)], true)) ? next : null;
    },

    habitOpenDetail: (id) => set(id ? { habitDetailId: id, screen: "habits" } : { habitDetailId: null }),

    habitSetHistoryFilter: (f) => set({ habitHistoryFilter: isHistoryFilter(f) ? f : "all" }),

    habitEdit: async (id, input) => {
      const h = habitById(id);
      if (!h) return null;
      const next = habitEditFields(h, input); // boş ad / geçersiz renk burada hata atar
      if (next === h) return null;
      return (await habitCommit([next], true)) ? next : null;
    },

    habitTrackReading: (bookId, pos, progress, textBytes) => {
      const s = get();
      if (!s.features.library) {
        readingDwell = null;
        return;
      }
      readActivity(bookId);
      const unit = readingPageUnit(pos, progress, textBytes);
      const { next, settled } = readingDwellStep(readingDwell, bookId, unit, Date.now());
      readingDwell = next;
      settleReading(settled);
    },

    habitFlushReading: () => {
      const now = Date.now();
      const settled = readingDwellFinish(readingDwell, now);
      readingDwell = null;
      settleReading(settled);
      addReadSecs(readClockFinish(readClock, now));
      readClock = null;
      commitReadSecs();
    },

    libraryReadActivity: (bookId) => {
      if (get().features.library) readActivity(bookId);
    },

    toggleHabitToday: () => set((s) => ({ habitTodayCollapsed: !s.habitTodayCollapsed })),

    // ——— Kütüphane (LOM-83) ———
    // NOTE_SAFETY: kitap notunda yalnız `<!-- loomen:hl … -->` işaretleri arasına dokunulur.
    libraryLoad: async () => {
      const src = backend;
      const gen = libraryGen;
      await queueLibraryOp(async () => {
        const loaded = await loadBooks(src);
        if (backend !== src) return;
        const { books: disk, ...vault } = loaded;
        let books = disk;
        if (gen !== libraryGen) {
          if (libraryVaultOf === src && libraryVault) return; // okuma sürerken değişiklik oldu: bayat
          const mem = new Map(get().books.map((b) => [b.id, b]));
          // Bellekteki kayıt korunur (okurken yapılan değişiklik), ama diskten gelen daha yeni
          // kalınan yer (başka cihazdan eşitlenen) kaybolmaz (LOM-92).
          books = [...disk.map((b) => { const m = mem.get(b.id); return m ? newerPosition(m, b) : b; }), ...[...mem.values()].filter((b) => !disk.some((d) => d.id === b.id))];
        }
        // Yazılmamış kalem çizgileri diskten okunan eski kayıtla kaybolmaz (LOM-97).
        const ink = pendingInk;
        if (ink) books = books.map((b) => withPendingInk(b, ink));
        libraryVault = vault;
        libraryVaultOf = src;
        const open = get().readerBookId;
        const gone = !!open && !books.some((b) => b.id === open);
        set({
          books,
          booksLoaded: true,
          libraryBroken: vault.broken,
          ...(gone ? { readerBookId: null, readerTarget: null, screen: get().screen === "reader" ? "library" : get().screen } : {}),
        });
      });
    },

    libraryImport: async () => {
      if (get().libraryBusy) return;
      if (!isTauri()) {
        await notifyError(i18n.t("library.appOnly"), "info");
        return;
      }
      let paths: string[];
      try {
        paths = await pickBookFiles(true);
      } catch (e) {
        await notifyError(i18n.t("library.pickError", { detail: errText(e) }));
        return;
      }
      if (paths.length === 0) return;
      set({ libraryBusy: true });
      const src = backend;
      const skipped: string[] = [];
      try {
        if (libraryVaultOf !== src) await get().libraryLoad();
        for (const path of paths) {
          const name = bookBaseName(path);
          try {
            const data = await readPickedFile(path);
            const format = detectFormat(name, data);
            if (!format) {
              skipped.push(i18n.t("library.notBook", { name }));
              continue;
            }
            if (data.length > LARGE_BOOK_BYTES) {
              const { ask } = await import("@tauri-apps/plugin-dialog");
              const mb = Math.round(data.length / (1024 * 1024));
              if (!(await ask(i18n.t("library.largeAsk", { name, mb }), { title: "Loomen", kind: "warning" }))) continue;
            }
            const hash = await sha256Hex(data);
            const id = bookIdFromHash(hash);
            const existing = bookById(id);
            const files = getBookFiles();
            const fileName = bookFileName({ hash, format });
            // Kayıt başka cihazdan gelmiş, dosya bu cihazda yoksa: yalnız dosya kopyalanır.
            if (!(await files.exists(fileName))) await files.write(fileName, data);
            if (existing) {
              skipped.push(i18n.t("library.already", { name: existing.title }));
              continue;
            }
            if (get().libraryBroken.includes(`${id}.json`)) {
              skipped.push(i18n.t("library.brokenRecord", { name }));
              continue;
            }
            // Not yolu başlıktan; syncBookNote diskte doluysa yine boş ada geçer.
            const taken = new Set(get().notes.map((n) => n.path));
            const draft = newBook({ hash, size: data.length, fileName: name, format, notePath: "_.md" }, Date.now());
            const book: Book = { ...draft, notePath: freeNotePath(draft.title, (p) => taken.has(p)) };
            if (!(await bookCommit(book))) break;
            try {
              // Not henüz yok: kitabın notu oluşturulur.
              await syncBookNote(book.id, (text) => text);
            } catch (e) {
              await noteSyncFailed(e);
            }
          } catch (e) {
            console.error("[library] içe aktarılamadı:", e);
            skipped.push(i18n.t("library.importError", { name, detail: errText(e) }));
          }
        }
      } finally {
        set({ libraryBusy: false });
      }
      if (skipped.length) await notifyError(skipped.join("\n"), "info");
      void get().libraryLoadCovers();
    },

    libraryRelink: async (id) => {
      const book = bookById(id);
      if (!book || !isTauri() || !hasBookFile(book)) return false;
      const [path] = await pickBookFiles(false);
      if (!path) return false;
      try {
        const data = await readPickedFile(path);
        const hash = await sha256Hex(data);
        if (hash !== book.hash) {
          await notifyError(i18n.t("library.relinkMismatch", { name: book.title }));
          return false;
        }
        await getBookFiles().write(bookFileName(book), data);
        return true;
      } catch (e) {
        await notifyError(i18n.t("library.importError", { name: bookBaseName(path), detail: errText(e) }));
        return false;
      }
    },

    setOpenLibraryOn: (on) => set({ openLibraryOn: on === true }),

    libraryAddDownloaded: async (draft, opts) => {
      const src = backend;
      if (libraryVaultOf !== src) await get().libraryLoad();
      if (backend !== src) return "failed";
      // Denetimden geçmeyen ya da yerine taşınmamış dosya rafa girmez (K4).
      if (!hasBookFile(draft) || !(await getBookFiles().exists(bookFileName(draft)).catch(() => false))) return "missing";
      if (bookById(draft.id)) return "exists";
      if (get().libraryBroken.includes(`${draft.id}.json`)) return "broken";
      const taken = new Set(get().notes.map((n) => n.path));
      const book: Book = { ...draft, notePath: freeNotePath(draft.title, (p) => taken.has(p)) };
      if (!(await bookCommit(book))) return "failed";
      if (opts?.note !== false) {
        try {
          await syncBookNote(book.id, (text) => text);
        } catch (e) {
          await noteSyncFailed(e);
        }
      }
      return "added";
    },

    librarySetStatus: async (id, status) => {
      const book = bookById(id);
      if (!book) return;
      const next = bookSetStatus(book, status, Date.now());
      if (next !== book) await bookCommit(next);
    },

    libraryRemove: async (id) => {
      const book = bookById(id);
      if (!book) return;
      if (get().readerBookId === id) get().libraryCloseReader();
      const src = backend;
      libraryGen++;
      try {
        await queueLibraryOp(async () => {
          if (backend !== src || libraryVaultOf !== src || !libraryVault) throw new LibraryVaultChanged("Kasa değişti");
          await removeBook(src, id, libraryVault);
        });
      } catch (e) {
        if (e instanceof LibraryVaultChanged) return;
        console.error("[library] kaldırılamadı:", e);
        await notifyError(i18n.t("library.saveError", { detail: errText(e) }));
        void get().libraryLoad().catch(() => {});
        return;
      }
      set((st) => ({ books: st.books.filter((b) => b.id !== id) }));
      // Cihazdaki kopya ve kapak: yeniden üretilebilir, kasada değil.
      const files = getBookFiles();
      // Kindle kitabının cihazda dosyası yok (LOM-84): yalnız kapak adları denenir.
      const names = [coverFileName(id, "image/png"), coverFileName(id, "image/jpeg")];
      if (hasBookFile(book)) names.unshift(bookFileName(book));
      for (const name of names) {
        await files.remove(name).catch((e) => console.warn("[library] dosya silinemedi:", name, e));
      }
      await revokeCover(id);
      await loadFromBackend();
    },

    librarySetFilter: (f) => set({ libraryFilter: isShelfFilter(f) ? f : "all" }),

    libraryLoadCovers: async () => {
      const files = getBookFiles();
      for (const b of get().books) {
        if (get().libraryCovers[b.id]) continue;
        for (const mime of ["image/jpeg", "image/png"]) {
          const name = coverFileName(b.id, mime);
          try {
            if (!(await files.exists(name))) continue;
            const data = await files.read(name);
            const url = URL.createObjectURL(new Blob([data as BlobPart], { type: mime }));
            putCover(b.id, url);
            break;
          } catch (e) {
            console.warn("[library] kapak okunamadı:", name, e);
          }
        }
      }
    },

    libraryProbeKindle: async () => {
      if (kindleProbing) return kindleProbing;
      kindleProbing = (async () => {
        try {
          const path = await findKindleClippings();
          if (path !== get().kindleDevicePath) set({ kindleDevicePath: path });
        } finally {
          kindleProbing = null;
        }
      })();
      return kindleProbing;
    },

    libraryImportKindle: async (source = "auto") => {
      if (get().libraryBusy) return;
      if (!isTauri()) {
        await notifyError(i18n.t("library.appOnly"), "info");
        return;
      }
      let text: string | null = null;
      if (source === "auto") {
        const device = get().kindleDevicePath ?? (await findKindleClippings());
        if (device) {
          try {
            text = await readClippingsText(device);
          } catch (e) {
            // Kindle çıkarılmış olabilir: şerit kalkar, kullanıcı dosyayı seçebilir.
            console.warn("[library] Kindle dosyası okunamadı:", device, e);
            set({ kindleDevicePath: null });
            await notifyError(i18n.t("library.kindle.readError", { detail: errText(e) }));
            return;
          }
        }
      }
      if (text === null) {
        let path: string | null = null;
        try {
          const { open } = await import("@tauri-apps/plugin-dialog");
          const sel = await open({
            multiple: false,
            directory: false,
            title: i18n.t("library.kindle.pickTitle"),
            filters: [{ name: i18n.t("library.kindle.pickFilter"), extensions: ["txt"] }],
          });
          path = typeof sel === "string" ? sel : null;
        } catch (e) {
          await notifyError(i18n.t("library.pickError", { detail: errText(e) }));
          return;
        }
        if (!path) return;
        try {
          text = new TextDecoder("utf-8").decode(await readPickedFile(path));
        } catch (e) {
          await notifyError(i18n.t("library.kindle.readError", { detail: errText(e) }));
          return;
        }
      }
      const groups = groupClippings(parseClippings(text));
      if (groups.books.length === 0) {
        await notifyError(i18n.t("library.kindle.none"), "info");
        return;
      }
      await importExternalBooks(groups.books, groups.skipped, {
        format: "kindle",
        prefix: "library.kindle",
        fallbackTitle: "Kindle",
        hash: (g) => kindleBookHash(g.title, g.author),
        apply: applyKindleBook,
      });
    },

    libraryImportKoreader: async () => {
      if (get().libraryBusy) return;
      if (!isTauri()) {
        await notifyError(i18n.t("library.appOnly"), "info");
        return;
      }
      let path: string | null = null;
      try {
        const { open } = await import("@tauri-apps/plugin-dialog");
        const sel = await open({
          multiple: false,
          directory: false,
          title: i18n.t("library.koreader.pickTitle"),
          filters: [{ name: i18n.t("library.koreader.pickFilter"), extensions: ["lua", "json"] }],
        });
        path = typeof sel === "string" ? sel : null;
      } catch (e) {
        await notifyError(i18n.t("library.pickError", { detail: errText(e) }));
        return;
      }
      if (!path) return;
      let text: string;
      try {
        text = new TextDecoder("utf-8").decode(await readPickedFile(path));
      } catch (e) {
        await notifyError(i18n.t("library.koreader.readError", { detail: errText(e) }));
        return;
      }
      let groups: ReturnType<typeof parseKoreaderFile>;
      try {
        groups = parseKoreaderFile(text, path);
      } catch (e) {
        console.warn("[library] KOReader dosyası çözülemedi:", path, e);
        await notifyError(i18n.t("library.koreader.none"), "info");
        return;
      }
      if (groups.books.length === 0) {
        await notifyError(i18n.t("library.koreader.none"), "info");
        return;
      }
      await importExternalBooks(groups.books, groups.skipped, {
        format: "koreader",
        prefix: "library.koreader",
        fallbackTitle: "KOReader",
        hash: (g) => koreaderBookHash(g.title, g.author),
        apply: applyKoreaderBook,
      });
    },

    libraryProbeKobo: async () => {
      if (koboProbing) return koboProbing;
      koboProbing = (async () => {
        try {
          const path = await findKoboDatabase();
          if (path !== get().koboDevicePath) set({ koboDevicePath: path });
        } finally {
          koboProbing = null;
        }
      })();
      return koboProbing;
    },

    libraryImportKobo: async (source = "auto") => {
      if (get().libraryBusy) return;
      if (!isTauri()) {
        await notifyError(i18n.t("library.appOnly"), "info");
        return;
      }
      let data: Uint8Array | null = null;
      let path: string | null = null;
      if (source === "auto") {
        const device = get().koboDevicePath ?? (await findKoboDatabase());
        if (device) {
          path = device;
          try {
            data = await readKoboDatabase(device);
          } catch (e) {
            // Kobo çıkarılmış olabilir: şerit kalkar, kullanıcı dosyayı seçebilir.
            console.warn("[library] Kobo veritabanı okunamadı:", device, e);
            set({ koboDevicePath: null });
            await notifyError(i18n.t("library.kobo.readError", { detail: errText(e) }));
            return;
          }
        }
      }
      if (data === null) {
        try {
          const { open } = await import("@tauri-apps/plugin-dialog");
          const sel = await open({
            multiple: false,
            directory: false,
            title: i18n.t("library.kobo.pickTitle"),
            filters: [{ name: i18n.t("library.kobo.pickFilter"), extensions: ["sqlite", "sqlite3", "db"] }],
          });
          path = typeof sel === "string" ? sel : null;
        } catch (e) {
          await notifyError(i18n.t("library.pickError", { detail: errText(e) }));
          return;
        }
        if (!path) return;
        try {
          data = await readPickedFile(path);
        } catch (e) {
          await notifyError(i18n.t("library.kobo.readError", { detail: errText(e) }));
          return;
        }
      }
      let groups: ReturnType<typeof parseKoboDatabase>;
      try {
        groups = parseKoboDatabase(data);
      } catch (e) {
        console.warn("[library] Kobo veritabanı çözülemedi:", path, e);
        await notifyError(i18n.t("library.kobo.none"), "info");
        return;
      }
      if (groups.books.length === 0) {
        await notifyError(i18n.t("library.kobo.none"), "info");
        return;
      }
      await importExternalBooks(groups.books, groups.skipped, {
        format: "kobo",
        prefix: "library.kobo",
        fallbackTitle: "Kobo",
        hash: (g) => koboBookHash(g.title, g.author),
        apply: applyKoboBook,
      });
    },

    libraryOpenReader: (id, target) => {
      const s = get();
      const book = bookById(id);
      if (!book) {
        void notifyError(i18n.t("library.missingBook"), "info");
        return;
      }
      // Kindle kitabının metni Loomen'da yok (LOM-84): okuyucu yerine kitabın notu açılır.
      if (!hasBookFile(book)) {
        void get().libraryOpenNote(id);
        return;
      }
      if (s.readerBookId && s.readerBookId !== id) {
        void get().libraryFlushPosition();
        void get().libraryInkFlush();
      }
      let readerTarget: ReaderTarget | null = null;
      if (target?.highlightId) {
        const h = book.highlights.find((x) => x.id === target.highlightId);
        // Paylaşılan alıntının (LOM-96) kitapta yeri yok: kitap kalınan yerden açılır.
        const position = h ? positionOfAnchor(h.anchor) : null;
        if (h && position) readerTarget = { seq: ++readerSeq, anchor: h.anchor, position, highlightId: h.id };
      }
      if (!readerTarget && target?.page && book.format === "pdf") {
        readerTarget = { seq: ++readerSeq, position: { kind: "pdf", page: target.page, offset: 0 } };
      }
      set({
        readerBookId: id,
        readerTarget,
        readerReturn: s.screen === "reader" ? s.readerReturn : s.screen,
        screen: "reader",
      });
      const opened = bookMarkOpened(book, Date.now());
      if (opened !== book) void bookCommit(opened);
    },

    libraryCloseReader: () => {
      void get().libraryFlushPosition();
      void get().libraryInkFlush();
      const s = get();
      if (!s.readerBookId) return;
      const back = s.readerReturn === "reader" ? "library" : s.readerReturn;
      set({ readerBookId: null, readerTarget: null, ...(s.screen === "reader" ? { screen: back } : {}) });
    },

    libraryReadFile: async (id) => {
      const book = bookById(id);
      if (!book) throw new Error(i18n.t("library.missingBook"));
      if (!hasBookFile(book)) throw new Error(i18n.t("library.kindle.noFile"));
      return getBookFiles().read(bookFileName(book));
    },

    libraryAddHighlight: async (input) => {
      const book = bookById(get().readerBookId);
      if (!book) return null;
      let res: { book: Book; highlight: Highlight };
      try {
        const id = newHighlightId(book.highlights.map((h) => h.id));
        res = bookAddHighlight(book, input, Date.now(), id);
      } catch (e) {
        console.warn("[library] çizim eklenemedi:", e);
        return null;
      }
      if (!(await bookCommit(res.book))) return null;
      const order = res.book.highlights.map((h) => h.id);
      try {
        await syncBookNote(book.id, (text, b) => insertHighlightBlock(text, b, res.highlight, order, libraryNoteLabels()));
      } catch (e) {
        await noteSyncFailed(e);
      }
      return res.highlight;
    },

    libraryHighlightToReview: (hlId) => {
      const run = reviewChain.then(() => highlightToReview(hlId));
      reviewChain = run.catch(() => {});
      return run;
    },

    libraryUpdateHighlight: async (hlId, patch) => {
      const book = bookById(get().readerBookId);
      if (!book) return;
      const prev = book.highlights.find((x) => x.id === hlId);
      const next = bookUpdateHighlight(book, hlId, patch, Date.now());
      if (next === book || !(await bookCommit(next))) return;
      const h = next.highlights.find((x) => x.id === hlId);
      if (!h) return;
      const order = next.highlights.map((x) => x.id);
      try {
        let skipped = false;
        await syncBookNote(book.id, (text, b) => {
          const out = updateHighlightBlock(text, b, h, order, libraryNoteLabels(), prev);
          skipped = out === text && blockState(text, hlId) === "ok";
          return out;
        });
        if (skipped) await notifyError(i18n.t("library.blockEdited"), "info");
      } catch (e) {
        await noteSyncFailed(e);
      }
    },

    libraryRemoveHighlight: async (hlId) => {
      const book = bookById(get().readerBookId);
      if (!book) return;
      const prev = book.highlights.find((x) => x.id === hlId);
      const next = bookRemoveHighlight(book, hlId, Date.now());
      if (next === book || !(await bookCommit(next))) return;
      try {
        let skipped = false;
        await syncBookNote(book.id, (text, b) => {
          const out = removeHighlightBlock(text, hlId, prev ? { book: b, h: prev, labels: libraryNoteLabels() } : undefined);
          skipped = out === text && blockState(text, hlId) === "ok";
          return out;
        });
        if (skipped) await notifyError(i18n.t("library.blockEdited"), "info");
      } catch (e) {
        await noteSyncFailed(e);
      }
    },

    libraryJump: (target) => set({ readerTarget: { ...target, seq: ++readerSeq } }),

    librarySavePosition: (pos, progress) => {
      const id = get().readerBookId;
      if (!id) return;
      if (pendingPosition && pendingPosition.id !== id) void get().libraryFlushPosition();
      pendingPosition = { id, pos, progress, at: Date.now() };
      if (positionTimer) clearTimeout(positionTimer);
      positionTimer = setTimeout(() => void get().libraryFlushPosition(), POSITION_SAVE_MS);
    },

    libraryFlushPosition: async () => {
      if (positionTimer) clearTimeout(positionTimer);
      positionTimer = null;
      const p = pendingPosition;
      pendingPosition = null;
      if (!p) return;
      const book = bookById(p.id);
      if (!book) return;
      // Kayıttaki konum bu konum okunduktan SONRA kaydedildiyse (başka cihazdan eşitlenen daha
      // yeni yer) eski bekleyen konum onu ezmez (LOM-92).
      if (!shouldKeepPendingPosition(book, p.at)) return;
      // Kayıt anı konumun OKUNDUĞU an: yazım sürerken okuyucu başka yere geçerse bu konum
      // okuyucunun son bildirdiğinden eski kalır ve "başka cihazdan" sanılmaz.
      const next = bookSetPosition(book, p.pos, p.progress, p.at);
      if (next !== book) await bookCommit(next, true);
    },

    libraryInkAddStroke: (page, points) => {
      const book = bookById(get().readerBookId);
      if (!book) return false;
      let next: Book;
      try {
        next = addInkStroke(book, page, points, Date.now(), newInkStrokeId(book)).book;
      } catch (e) {
        console.warn("[library] kalem çizgisi eklenemedi:", e);
        return false;
      }
      inkSet(next, page);
      return true;
    },

    libraryInkUndo: (page) => {
      const book = bookById(get().readerBookId);
      if (!book) return;
      const next = undoInkStroke(book, page, Date.now());
      if (next !== book) inkSet(next, page);
    },

    libraryInkClear: (page) => {
      const book = bookById(get().readerBookId);
      if (!book) return [];
      const removed = inkForPage(book, page);
      const next = clearInkPage(book, page, Date.now());
      if (next === book) return [];
      inkSet(next, page);
      return [...removed];
    },

    libraryInkRestore: (page, strokes) => {
      const book = bookById(get().readerBookId);
      if (!book) return;
      const next = restoreInkPage(book, page, strokes, Date.now());
      if (next !== book) inkSet(next, page);
    },

    libraryInkFlush: async () => {
      if (inkTimer) clearTimeout(inkTimer);
      inkTimer = null;
      const p = pendingInk;
      pendingInk = null;
      if (!p) return;
      const cur = bookById(p.id);
      if (!cur) return;
      const book = withPendingInk(cur, p);
      const src = backend;
      if (!(await bookCommit(book))) {
        // Yazılamadı (kullanıcıya söylendi): çizgiler bellekte kalır, sonraki çizgide ya da
        // okuyucu kapanınca yeniden denenir. Kasa değiştiyse eski kasanın çizgileri atılır.
        if (backend === src && libraryVaultOf === src && !pendingInk && bookById(p.id)) {
          pendingInk = p;
          set((st) => ({ books: st.books.map((b) => withPendingInk(b, p)) }));
        }
        return;
      }
      // Temizlenen sayfaların (Loomen'ın yazdığı hâldeki) not bloğu kalkar; resmi kasada kalır.
      const cleared = [...p.pages].filter((pg) => !inkForPage(book, pg).length);
      if (!cleared.length) return;
      try {
        let edited = false;
        await syncBookNote(book.id, (text, b) => {
          let out = text;
          for (const pg of cleared) {
            if (inkForPage(b, pg).length) continue; // bu arada yeniden çizildi
            const after = removeInkBlock(out, pg, { book: b, labels: libraryNoteLabels() });
            if (after === out && inkBlockState(out, pg) === "ok") edited = true;
            out = after;
          }
          return out;
        });
        if (edited) await notifyError(i18n.t("library.blockEdited"), "info");
      } catch (e) {
        await noteSyncFailed(e);
      }
    },

    libraryInkSnapshot: (bookId, page, png) => {
      const run = inkChain.then(async () => {
        const src = backend;
        const book = bookById(bookId);
        // Kitap kalktıysa, kasa değiştiyse ya da sayfa bu arada temizlendiyse resim yazılmaz.
        if (!book || !inkForPage(book, page).length) return;
        let path: string;
        try {
          path = inkImagePath(book.id, page);
          const bytes = new Uint8Array(await png.arrayBuffer());
          if (backend !== src) return;
          await src.writeBinary(path, bytes);
        } catch (e) {
          console.error("[library] kalem resmi yazılamadı:", e);
          await notifyError(i18n.t("library.saveError", { detail: errText(e) }));
          return;
        }
        try {
          // Resim her çizgide yenilenir; elle değiştirilmiş blok sessizce korunur (her çizgide uyarı çıkmasın).
          await syncBookNote(book.id, (text, b) => (inkForPage(b, page).length ? insertInkBlock(text, b, page, libraryNoteLabels()) : text));
        } catch (e) {
          await noteSyncFailed(e);
        }
      });
      inkChain = run.catch(() => {});
      return run;
    },

    librarySetMeta: async (meta) => {
      const book = bookById(get().readerBookId);
      if (!book) return;
      const next = bookApplyMeta(book, meta, Date.now());
      if (next !== book) await bookCommit(next, true);
      if (meta.cover && !get().libraryCovers[book.id]) {
        try {
          const mime = meta.cover.type || "image/png";
          const name = coverFileName(book.id, mime);
          const files = getBookFiles();
          if (!(await files.exists(name))) {
            await files.write(name, new Uint8Array(await meta.cover.arrayBuffer()));
          }
          const url = URL.createObjectURL(meta.cover);
          putCover(book.id, url);
        } catch (e) {
          console.warn("[library] kapak yazılamadı:", e);
        }
      }
    },

    libraryOpenLink: (href) => {
      const link = parseBookLink(href);
      if (!link) return false;
      if (!get().features.library) {
        void notifyError(i18n.t("library.featureOff"), "info");
        return true;
      }
      void (async () => {
        // Kasa yeni açıldıysa kayıtlar henüz okunmamış olabilir.
        if (!bookById(link.bookId) && !get().booksLoaded) await get().libraryLoad().catch(() => {});
        get().libraryOpenReader(link.bookId, { highlightId: link.highlightId, page: link.page });
      })();
      return true;
    },

    libraryReceiveShare: async (url) => {
      const payload = parseShareUrl(url);
      if (!payload) return false;
      if (!get().features.library) {
        await notifyError(i18n.t("library.featureOff"), "info");
        return true;
      }
      const parsed = parseSharedText(payload.text, payload.subject, payload.app);
      if (!parsed) {
        await notifyError(i18n.t("library.share.empty"), "info");
        return true;
      }
      // Önceki paylaşım (ör. aynı başlıkla yeni kayıt açan) bitsin: eşleşme güncel rafa göre verilsin.
      await shareChain;
      // Kasa yeni açıldıysa kayıtlar henüz okunmamış olabilir.
      if (!get().booksLoaded || libraryVaultOf !== backend) {
        try {
          await get().libraryLoad();
        } catch (e) {
          // Raf okunamadıysa seçim penceresi boş raf + "Yeni kayıt" gösterip çift kayıt açtırmasın.
          console.error("[library] paylaşım için raf okunamadı:", e);
          await notifyError(i18n.t("library.share.error", { detail: errText(e) }));
          return true;
        }
      }
      const books = get().books;
      const matches = matchBooks(books, parsed);
      if (matches.length === 1) {
        await applyShare(matches[0].id, parsed);
        return true;
      }
      const canCreate = !!parsed.title?.trim();
      const candidates = (matches.length > 1 ? matches : books).map((b) => b.id);
      if (candidates.length === 0 && !canCreate) {
        await notifyError(i18n.t("library.share.needBook"), "info");
        return true;
      }
      set({ pendingShare: { parsed, candidates, canCreate } });
      return true;
    },

    libraryResolveShare: async (choice) => {
      const pending = get().pendingShare;
      set({ pendingShare: null });
      if (!pending || !choice) return; // vazgeç: hiçbir şey değişmez
      await applyShare("bookId" in choice ? choice.bookId : null, pending.parsed);
    },

    libraryOpenNote: async (id) => {
      const book = bookById(id);
      if (!book) return;
      try {
        // Yoksa (silinmiş) çizimleriyle yeniden oluşturulur; varsa dokunulmaz.
        await syncBookNote(id, (text) => text);
      } catch (e) {
        await noteSyncFailed(e);
        return;
      }
      const now = bookById(id);
      if (now) await get().openNote(now.notePath, false);
    },

    libraryOcrPhoto: async (image, mime) => {
      const s = get();
      if (!s.aiEnabled) throw new Error(i18n.t("library.photo.needAi"));
      const provider = s.aiProviders.find((p) => p.id === s.aiActiveProviderId);
      if (!provider) throw new Error(i18n.t("library.photo.needProvider"));
      let raw: string;
      try {
        raw = await ocrImage(provider, image, mime, s.lang);
      } catch (e) {
        if (e instanceof OcrEmptyError) throw new Error(i18n.t("library.photo.empty"));
        console.error("[library] fotoğraf okunamadı:", e);
        throw new Error(i18n.t("library.photo.error", { detail: errText(e) }));
      }
      const text = cleanOcrText(raw);
      if (!text) throw new Error(i18n.t("library.photo.empty"));
      return text;
    },

    libraryAddPhotoQuote: (target, quote, page) => {
      type Out = { status: "added" | "duplicate" | "error"; message?: string };
      const run = async (): Promise<Out> => {
        await waitLibraryIdle();
        const src = backend;
        if (!get().features.library) return { status: "error", message: i18n.t("library.featureOff") };
        set({ libraryBusy: true });
        let openId: string | null = null;
        let out: Out = { status: "error", message: i18n.t("library.missingBook") };
        try {
          if (libraryVaultOf !== src || !get().booksLoaded) await get().libraryLoad();
          if (backend !== src) return { status: "error", message: i18n.t("library.missingBook") };
          let existing: Book | null = null;
          let init: { hash: string; notePath: string } | undefined;
          let title: string | undefined;
          let author: string | undefined;
          if ("bookId" in target) {
            existing = bookById(target.bookId);
            if (!existing) return out;
          } else {
            title = target.title.trim();
            author = target.author?.trim() || undefined;
            if (!title) return { status: "error", message: i18n.t("library.photo.needTitle") };
            const hash = await paperBookHash(title, author);
            const id = bookIdFromHash(hash);
            if (get().libraryBroken.includes(`${id}.json`)) {
              return { status: "error", message: i18n.t("library.brokenRecord", { name: title }) };
            }
            existing = bookById(id);
            if (!existing) {
              const taken = new Set(get().notes.map((n) => n.path));
              init = { hash, notePath: freeNotePath(title, (p) => taken.has(p)) };
            }
          }
          const res = await applyPhotoQuote(existing, { quote, page, title, author }, Date.now(), init);
          if (res.duplicate) {
            // Kayıt yazılmaz; önceki eklemede not yazımı yarıda kaldıysa eksik blok tamamlanır.
            const dup = findSharedDuplicate(res.book, quote);
            if (dup) {
              try {
                const order = res.book.highlights.map((h) => h.id);
                await syncBookNote(res.book.id, (t, b) =>
                  blockState(t, dup.id) === "missing" ? insertHighlightBlock(t, b, dup, order, libraryNoteLabels()) : t,
                );
              } catch (e) {
                await noteSyncFailed(e);
              }
            }
            return { status: "duplicate", message: i18n.t("library.photo.duplicate", { name: res.book.title }) };
          }
          // Sessiz kayıt: hata penceredeki satırda görünür (ayrıntı konsolda), ikinci bildirim çıkmaz.
          if (!(await bookCommit(res.book, true))) {
            return { status: "error", message: i18n.t("library.photo.saveError") };
          }
          const book = res.book;
          try {
            const labels = libraryNoteLabels();
            const order = book.highlights.map((h) => h.id);
            const toInsert = res.created ? book.highlights : res.added ? [res.added] : [];
            await syncBookNote(book.id, (t, b) => {
              let txt = t;
              for (const h of toInsert) {
                if (blockState(txt, h.id) === "missing") txt = insertHighlightBlock(txt, b, h, order, labels);
              }
              return txt;
            });
          } catch (e) {
            // Çizim kayıtta; not yazılamadı. Bildirilir, pencere kapanır (sonraki eklemede tamamlanır).
            await noteSyncFailed(e);
            return { status: "added" };
          }
          openId = book.id;
          out = { status: "added", message: i18n.t("library.photo.added", { name: book.title }) };
          return out;
        } catch (e) {
          console.error("[library] fotoğraftan alıntı eklenemedi:", e);
          return { status: "error", message: i18n.t("library.photo.addError", { detail: errText(e) }) };
        } finally {
          set({ libraryBusy: false });
          if (openId && backend === src && get().features.library) {
            const id = openId;
            const msg = out.message;
            queueMicrotask(() => {
              void get()
                .libraryOpenNote(id)
                .then(() => (msg ? notifyError(msg, "info") : undefined));
            });
          }
        }
      };
      const next = shareChain.then(run, run);
      shareChain = next.catch(() => {});
      return next;
    },

    readerSetPrefs: (patch) => set((s) => ({ readerPrefs: normalizeReaderPrefs({ ...s.readerPrefs, ...patch }) })),

    srsAnswer: async (g) => {
      const s = get();
      const item = s.srsQueue[s.srsIndex];
      if (!item) return;
      const now = new Date();
      const cfg = s.srsSettings;
      const prev = s.srsStates[item.card.id] ?? item.state;

      const next = srsSchedule(prev, g, cfg, now);
      // Aynı güne yığmama: yalnız gün ölçeğindeki aralıklar kaydırılır.
      if (next.days >= 1 && cfg.balance) {
        const d = balanceDays(next.days, cfg, futureLoad(s.srsStates, now), now);
        next.days = d;
        next.minutes = d * 1440;
      }
      let st = srsApply(prev, g, next, now);

      // Çok unutulan kartı işaretle.
      if (st.lapses >= cfg.leechAt && !st.leech) {
        st = { ...st, leech: true, frozen: cfg.leechAction === "freeze" ? true : st.frozen };
      }

      const ms = Math.min(120000, Math.max(0, Date.now() - s.srsShownAt));
      const states = { ...s.srsStates, [item.card.id]: st };

      // Aynı notun diğer kartlarını bugünlük ertele (arka arkaya aynı konuyu sormasın).
      // Liste kartında yalnız ters yönlü eşi ertelenir: listenin geri kalanı aynı "not" değildir.
      const listId = listIdOf(item.card.file);
      const list = listId ? s.srsLists.find((l) => l.id === listId) : undefined;
      if (cfg.burySiblings && listId) {
        const twin = list ? twinId(item.card, list) : null;
        const o = twin ? states[twin] : undefined;
        if (twin && o && o.phase !== "learning" && o.phase !== "relearning") {
          states[twin] = { ...o, postponed: isoDay(now) };
        }
      } else if (cfg.burySiblings) {
        const today = isoDay(now);
        for (const c of s.srsCards) {
          if (c.file !== item.card.file || c.id === item.card.id) continue;
          const o = states[c.id];
          if (o && o.phase !== "learning" && o.phase !== "relearning") states[c.id] = { ...o, postponed: today };
        }
      }

      const day = isoDay(now);
      const dc = s.srsDaily[day] ?? { n: 0, r: 0, ms: 0 };
      const isNew = item.bucket === "new";
      const dayCount: DayCount = { ...dc, n: dc.n + (isNew ? 1 : 0), r: dc.r + 1, ms: dc.ms + ms };
      if (isNew && listId) dayCount.lists = { ...dc.lists, [listId]: (dc.lists?.[listId] ?? 0) + 1 };
      const daily = { ...s.srsDaily, [day]: dayCount };

      const log: SrsLog = {
        id: item.card.id,
        t: now.getTime(),
        g,
        p: prev.phase,
        s: st.stability,
        d: st.difficulty,
        i: next.days,
        pi: prev.stability,
        ms,
      };

      // "Bilemedim" dendiyse kart aynı oturumda tekrar sorulur (öğrenme adımı).
      const queue = [...s.srsQueue];
      if (g === 1 && next.minutes < 1440) queue.push({ ...item, state: st });

      set({
        srsStates: states,
        srsDaily: daily,
        srsQueue: queue,
        srsIndex: s.srsIndex + 1,
        srsShow: false,
        srsAnswered: s.srsAnswered + 1,
        srsShownAt: Date.now(),
      });

      await saveStates(backend, states, daily);
      if (!(await appendLog(backend, [log]))) warnSrsUnreadable("srsLogUnreadable", "gecmis.jsonl");
    },

    srsFreeze: async (id) => {
      const s = get();
      const st = s.srsStates[id];
      if (!st) return;
      const states = { ...s.srsStates, [id]: { ...st, frozen: !st.frozen } };
      set({ srsStates: states, srsQueue: s.srsQueue.filter((q) => q.card.id !== id) });
      await saveStates(backend, states, s.srsDaily);
    },

    srsPostpone: async (id) => {
      const s = get();
      const st = s.srsStates[id];
      if (!st) return;
      const states = { ...s.srsStates, [id]: { ...st, postponed: isoDay(new Date()) } };
      set({ srsStates: states, srsQueue: s.srsQueue.filter((q) => q.card.id !== id) });
      await saveStates(backend, states, s.srsDaily);
    },

    srsSpread: async (days) => {
      const s = get();
      const states = spreadBacklog(s.srsStates, Math.max(1, days));
      set({ srsStates: states });
      await saveStates(backend, states, s.srsDaily);
    },

    srsResetCard: async (id) => {
      const s = get();
      const st = s.srsStates[id];
      if (!st) return;
      const states = {
        ...s.srsStates,
        [id]: { ...st, phase: "new" as const, due: new Date().toISOString(), stability: 0, difficulty: 0, reps: 0, lapses: 0, step: 0, last: null, leech: false, frozen: false },
      };
      set({ srsStates: states });
      await saveStates(backend, states, s.srsDaily);
    },
      };
    },
    {
      name: "loomen.settings",
      /**
       * Kayıtlı ayarları varsayılanların ÜSTÜNE güvenle bindir.
       * Varsayılan (sığ) birleştirme iç içe nesneleri bütün olarak değiştirir: eski sürümden
       * ya da yarım yazılmış bir kayıttan gelen `pomo: { focusMin: 25 }` diğer alanları
       * undefined bırakır → `rounds` undefined → sayaç NaN'a düşer ve uygulama açılmaz.
       * Bu yüzden nesneler alan alan, diziler tür kontrolüyle birleştirilir.
       */
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<AppState>;
        const min = (v: unknown, fb: number) =>
          typeof v === "number" && Number.isFinite(v) && v > 0 ? v : fb;
        const strArr = (v: unknown, fb: string[]) =>
          Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : fb;
        // Yalnız VERİ alanları geri yüklenir. Bozuk/elle düzenlenmiş bir kayıt bir aksiyonun
        // üstüne yazarsa (ör. saveNote: "x") uygulama ilk kullanımda çökerdi.
        const data = Object.fromEntries(
          Object.entries(p).filter(
            ([k]) => typeof (current as unknown as Record<string, unknown>)[k] !== "function",
          ),
        ) as Partial<AppState>;
        return {
          ...current,
          ...data,
          pomo: {
            focusMin: min(p.pomo?.focusMin, current.pomo.focusMin),
            shortBreak: min(p.pomo?.shortBreak, current.pomo.shortBreak),
            longBreak: min(p.pomo?.longBreak, current.pomo.longBreak),
            rounds: min(p.pomo?.rounds, current.pomo.rounds),
          },
          editorSettings: (() => {
            const es = { ...current.editorSettings, ...(p.editorSettings ?? {}) };
            // LOM-90: eski kayıtta alan yoksa ya da bozuksa tam genişlik açık sayılır.
            if (typeof es.fullWidth !== "boolean") es.fullWidth = current.editorSettings.fullWidth;
            return es;
          })(),
          favorites: strArr(p.favorites, current.favorites),
          vaults: Array.isArray(p.vaults)
            ? p.vaults.filter((v): v is VaultEntry => !!v && typeof v.path === "string")
            : current.vaults,
          tabsByVault: p.tabsByVault ?? current.tabsByVault,
          taskOrder: p.taskOrder ?? current.taskOrder,
          pomoHistory: p.pomoHistory ?? current.pomoHistory,
          gcalMap: p.gcalMap ?? current.gcalMap,
          habitHistoryFilter: isHistoryFilter(p.habitHistoryFilter) ? p.habitHistoryFilter : current.habitHistoryFilter,
          // Kütüphane (LOM-83): bozuk kayıt varsayılana döner.
          libraryFilter: isShelfFilter(p.libraryFilter) ? p.libraryFilter : current.libraryFilter,
          readerPrefs: p.readerPrefs === undefined ? current.readerPrefs : normalizeReaderPrefs(p.readerPrefs),
          // Açık Kitaplık (LOM-103): bozuk kayıt varsayılana (açık) döner.
          openLibraryOn: typeof p.openLibraryOn === "boolean" ? p.openLibraryOn : current.openLibraryOn,
          readingLog: normalizeReadingLog(p.readingLog, habitDayKey(new Date())),
          // Okuma istatistiği (LOM-87): bozuk gün/kimlik/sayı atılır, eski günler budanır.
          readingStats: pruneReadingStats(normalizeReadingStats(p.readingStats), habitDayKey(new Date())),
          habitTodayCollapsed:
            typeof p.habitTodayCollapsed === "boolean" ? p.habitTodayCollapsed : current.habitTodayCollapsed,
          // Bozuk/aşırı kayıt paneli ekranı yutacak kadar büyütmesin (LOM-63).
          rightWidth: p.rightWidth === undefined ? current.rightWidth : clampRightWidth(p.rightWidth),
          // Sol panel aynı kural (LOM-80): bozuk/aşırı kayıt sınıra ya da varsayılana çekilir.
          leftWidth: p.leftWidth === undefined ? current.leftWidth : clampLeftWidth(p.leftWidth),
          // Bozuk/eski kayıt temizlenir; eksik kart sona eklenir (LOM-72).
          sideCardOrder:
            p.sideCardOrder === undefined ? current.sideCardOrder : normalizeSideCardOrder(p.sideCardOrder),
          // Özellik bayrakları (LOM-82): bozuk/eksik alan varsayılana (açık) döner.
          features: p.features === undefined ? current.features : normalizeFeatures(p.features),
          // Modüller sayfası (LOM-112): bozuk görünüm ızgaraya, bozuk kurulu listesi boşa döner.
          modulesView: p.modulesView === undefined ? current.modulesView : normalizeModulesView(p.modulesView),
          modulesInstalled:
            p.modulesInstalled === undefined
              ? current.modulesInstalled
              : normalizeModulesInstalled(p.modulesInstalled),
        };
      },
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        // TÜM iş mikrogörevde: localStorage senkron olduğu için bu geri çağrı
        // doğrudan create() çağrısının içinde çalışıyor ve o anda `useAppStore`
        // sabiti HENÜZ TANIMLI DEĞİL. Buradan doğrudan `useAppStore.setState`
        // çağırmak ReferenceError atıyordu; zustand hatayı yutup geri çağrıyı
        // state=undefined ile tekrar çalıştırıyor, o da ilk satırda çıkıyordu.
        // Sonuç: süresi dolmuş sayaç temizlenmiyor VE altındaki kasa geri
        // yükleme adımına hiç sıra gelmiyordu — kullanıcı "Kasa seç" ekranına
        // düşüyordu. Kasa satırı zaten mikrogörevdeydi, sayaç satırları değildi.
        queueMicrotask(() => {
          // Uygulama kapalıyken süresi dolmuş sayaç: kullanıcı masa başında mıydı
          // bilinmiyor, hayalet bir "tamamlandı" kaydı yazma — temiz başlangıca dön.
          if (state.pomoRunning && (state.pomoEndsAt ?? 0) <= Date.now()) {
            useAppStore.setState({
              pomoRunning: false,
              pomoEndsAt: null,
              pomoRemaining: state.pomo.focusMin * 60,
            });
          }
          if (state.pomoBreakRunning && (state.pomoBreakEndsAt ?? 0) <= Date.now()) {
            useAppStore.setState({ pomoBreakRunning: false, pomoBreakEndsAt: null, pomoBreakActive: false });
          }
          // Kayıtlı kasayı backend olarak yeniden aç (HMR/yeniden başlatmada
          // vaultPath kaybolup "Kasa seç"e düşmesin).
          if (state.vaultPath && isTauri()) {
            void useAppStore.getState().reopenVault(state.vaultPath);
          }
        });
      },
      // Yalnızca kullanıcı tercihlerini + seçili kasa yolunu kalıcı yap (vault verisi türetilir).
      partialize: (s) => ({
        theme: s.theme,
        lang: s.lang,
        accent: s.accent,
        editorSettings: s.editorSettings,
        dailyTemplate: s.dailyTemplate,
        vaultPath: s.vaultPath,
        vaults: s.vaults,
        tabsByVault: s.tabsByVault,
        // Platform bayrağı da kalıcı: rehydrate sırasında (bootstrap'tan ÖNCE) kayıtlı kasa
        // yeniden açılıyor ve mobilde yolun tazelenmesi gerekiyor. Bu bilgi bir kurulum için
        // hiç değişmez; bootstrap yine gerçek değeri yazar.
        platformMobile: s.platformMobile,
        leftCollapsed: s.leftCollapsed,
        rightCollapsed: s.rightCollapsed,
        rightWidth: s.rightWidth,
        leftWidth: s.leftWidth,
        sideCardOrder: s.sideCardOrder,
        features: s.features,
        modulesView: s.modulesView,
        modulesInstalled: s.modulesInstalled,
        backlinksCollapsed: s.backlinksCollapsed,
        onThisDayCollapsed: s.onThisDayCollapsed,
        pomo: s.pomo,
        pomoSound: s.pomoSound,
        pomoHistory: s.pomoHistory,
        // Sayaç durumu da kalıcı: uygulama kapanıp açılınca süren seans kaldığı yerden
        // devam eder (bitiş anı saklandığı için kapalı geçen süre de sayılır).
        pomoRunning: s.pomoRunning,
        pomoRemaining: s.pomoRemaining,
        pomoEndsAt: s.pomoEndsAt,
        pomoPhase: s.pomoPhase,
        pomoCompleted: s.pomoCompleted,
        pomoBreakActive: s.pomoBreakActive,
        pomoBreakRunning: s.pomoBreakRunning,
        pomoBreakRemaining: s.pomoBreakRemaining,
        pomoBreakEndsAt: s.pomoBreakEndsAt,
        pomoBreakLong: s.pomoBreakLong,
        taskOrder: s.taskOrder,
        favorites: s.favorites,
        // Girişler anahtar zincirindeyse localStorage'a yazılmaz (LOM-46). Taşınamadıysa
        // (izin reddi, mobil hata) eskisi gibi burada kalır — bağlantı kaybolmasın.
        ghToken: secretsInKeychain ? null : s.ghToken,
        ghUser: s.ghUser,
        ghRepo: s.ghRepo,
        ghLastSync: s.ghLastSync,
        ghAutoSync: s.ghAutoSync,
        gcalTokens: secretsInKeychain ? null : s.gcalTokens,
        gcalExpiresAt: s.gcalExpiresAt,
        gcalUser: s.gcalUser,
        gcalCalendarId: s.gcalCalendarId,
        gcalCalendarName: s.gcalCalendarName,
        gcalLastSync: s.gcalLastSync,
        gcalAutoSync: s.gcalAutoSync,
        gcalMap: s.gcalMap,
        // AI: yalnızca yapılandırma kalıcı. API anahtarları BURAYA ASLA EKLENMEZ —
        // onlar işletim sistemi anahtar zincirinde durur. Sohbet oturumluktur.
        aiEnabled: s.aiEnabled,
        aiProviders: s.aiProviders,
        aiActiveProviderId: s.aiActiveProviderId,
        aiExcluded: s.aiExcluded,
        aiShowContext: s.aiShowContext,
        aiCanWrite: s.aiCanWrite,
        aiVoiceAutoSend: s.aiVoiceAutoSend,
        // Alışkanlıklar: yalnız Geçmiş süzgeci ve Planner kartının daraltması. Alışkanlık verisi BURAYA EKLENMEZ — kasada durur.
        habitHistoryFilter: s.habitHistoryFilter,
        habitTodayCollapsed: s.habitTodayCollapsed,
        // Kütüphane: yalnız raf süzgeci ve okuyucu tercihleri. Kitap kayıtları kasada durur.
        libraryFilter: s.libraryFilter,
        readerPrefs: s.readerPrefs,
        // Açık Kitaplık anahtarı (LOM-103). Liste ve indirme kuyruğu openLibraryStore'da durur.
        openLibraryOn: s.openLibraryOn,
        // Okuma kütüğü (LOM-93): cihaza özel; yalnız bugünün kaydı anlamlı.
        readingLog: s.readingLog,
        // Okuma istatistiği (LOM-87): cihaza özel, kasaya yazılmaz.
        readingStats: s.readingStats,
      }),
    }
  )
);

// ─── Girişlerin anahtar zincirinde saklanması (LOM-46) ───────────────────────────────
// 16 Eki 2026'da Air'de ~/Library/WebKit silinince localStorage'daki GitHub/Google girişleri
// gitmişti; anahtar zinciri etkilenmedi. Akış: açılışta loadSecrets() eski localStorage
// kaydını anahtar zincirine taşır ya da oradan okur; sonra her değişiklik (bağlan, yenile,
// bağlantıyı kes) aşağıdaki abonelikle sırayla yazılır/silinir.

/** Girişler anahtar zincirinde mi? Değilse partialize onları localStorage'da tutmaya devam eder. */
let secretsInKeychain = false;
/** loadSecrets'in kendi setState'i aboneliği tetiklemesin (aynı değeri geri yazmasın). */
let secretsSuppress = false;
let secretsQueue: Promise<void> = Promise.resolve();

/** Hesap bilgisi girişle birlikte kalıcı (gizli değil): ayarlar silinince "kim bağlı" boş kalmasın. */
type SecretProfile = Pick<AppState, "ghUser" | "gcalUser" | "gcalCalendarId" | "gcalCalendarName">;
const PROFILE_KEYS = ["ghUser", "gcalUser", "gcalCalendarId", "gcalCalendarName"] as const;
const profileOf = (s: AppState): SecretProfile => ({
  ghUser: s.ghUser,
  gcalUser: s.gcalUser,
  gcalCalendarId: s.gcalCalendarId,
  gcalCalendarName: s.gcalCalendarName,
});
function parseProfile(raw: string | null): Partial<SecretProfile> {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw) as Partial<SecretProfile>;
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

/**
 * Silinemeyen girişler (bağlantıyı kes sırasında anahtar zinciri hata verdi). Açılışta önce
 * bunlar silinir; yoksa kesilen bağlantı bir sonraki açılışta anahtar zincirinden geri gelirdi.
 */
const PENDING_KEY = "loomen.secretsPendingDelete";
function pendingDeletes(): SecretName[] {
  try {
    const v = JSON.parse(localStorage.getItem(PENDING_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is SecretName => x === "github" || x === "google") : [];
  } catch {
    return [];
  }
}
function setPendingDeletes(list: SecretName[]): void {
  try {
    if (list.length) localStorage.setItem(PENDING_KEY, JSON.stringify([...new Set(list)]));
    else localStorage.removeItem(PENDING_KEY);
  } catch {
    /* localStorage yoksa bekleyen silme tutulamaz */
  }
}

/** Anahtar zinciri yazılamazsa girişleri localStorage'a geri bırak — bağlantı kaybolmasın. */
function secretsFallback(e: unknown): void {
  console.warn("Girişler anahtar zincirine yazılamadı, ayarlarda tutuluyor:", e);
  secretsInKeychain = false;
  useAppStore.setState({}); // persist'i tetikle: partialize token'ları yeniden yazar
}

/** Bir girişin GÜNCEL değerini sıraya alıp anahtar zincirine yaz ya da sil. */
function queueSecret(name: "github" | "google", value: string | null): void {
  secretsQueue = secretsQueue
    .then(async () => {
      if (value) {
        await secretSet(name, value);
        setPendingDeletes(pendingDeletes().filter((n) => n !== name));
      } else {
        await secretDelete(name);
        setPendingDeletes(pendingDeletes().filter((n) => n !== name));
      }
    })
    .catch((e) => {
      if (value) secretsFallback(e);
      else console.warn("Giriş anahtar zincirinden silinemedi, açılışta yeniden denenecek:", e);
    });
}
function queueProfile(p: SecretProfile): void {
  secretsQueue = secretsQueue
    .then(() => secretSet("profile", JSON.stringify(p)))
    .catch((e) => console.warn("Hesap bilgisi anahtar zincirine yazılamadı:", e));
}

export async function loadSecrets(): Promise<void> {
  if (!isTauri()) return;
  const start = useAppStore.getState();
  try {
    // 1) Önceki oturumdan kalan silmeler.
    const pend = pendingDeletes();
    for (const n of pend) await secretDelete(n);
    setPendingDeletes([]);
    // 2) Eski localStorage kaydını taşı; yoksa anahtar zincirinden oku.
    let ghKeychain: string | null = null;
    if (start.ghToken) await secretSet("github", start.ghToken);
    else if (!pend.includes("github")) ghKeychain = await secretGet("github");
    let gKeychain: GoogleTokens | null = null;
    if (start.gcalTokens) await secretSet("google", encodeGoogle(start.gcalTokens));
    else if (!pend.includes("google")) gKeychain = decodeGoogle(await secretGet("google"));
    const stored = parseProfile(await secretGet("profile"));

    // 3) Beklerken kullanıcı bağlanmış/kesmiş olabilir: GÜNCEL durumla birleştir.
    const cur = useAppStore.getState();
    secretsInKeychain = true;
    const patch: Partial<AppState> = {};
    if (cur.ghToken === start.ghToken) {
      if (ghKeychain) patch.ghToken = ghKeychain;
    } else queueSecret("github", cur.ghToken);
    if (cur.gcalTokens === start.gcalTokens) {
      if (gKeychain) patch.gcalTokens = gKeychain;
    } else queueSecret("google", cur.gcalTokens ? encodeGoogle(cur.gcalTokens) : null);
    // Hesap bilgisi yalnız girişi de varsa geri gelir (kesilmiş bağlantının adı görünmesin).
    const hasGh = !!(patch.ghToken ?? cur.ghToken);
    const hasG = !!(patch.gcalTokens ?? cur.gcalTokens);
    for (const k of PROFILE_KEYS) {
      if (!(k === "ghUser" ? hasGh : hasG)) continue;
      if (cur[k] == null && stored[k] != null) (patch as Record<string, unknown>)[k] = stored[k];
    }
    secretsSuppress = true;
    try {
      useAppStore.setState(patch); // boş olsa da persist yazılır → eski token'lar localStorage'dan düşer
    } finally {
      secretsSuppress = false;
    }
    // Anahtar zincirindeki hesap bilgisi güncel değilse (ilk taşıma ya da yeni bağlantı) yaz.
    const merged = profileOf(useAppStore.getState());
    const storedFull = Object.fromEntries(PROFILE_KEYS.map((k) => [k, stored[k] ?? null]));
    if (JSON.stringify(merged) !== JSON.stringify(storedFull)) queueProfile(merged);
  } catch (e) {
    console.warn("Girişler anahtar zincirinden okunamadı, ayarlardaki kayıt kullanılıyor:", e);
  }
}

useAppStore.subscribe((s, prev) => {
  if (secretsSuppress) return;
  // Bağlantı kesildi: silme, yedek moddayken bile (anahtar zincirinde eski kayıt kalmış olabilir)
  // ÖNCE bekleyen listesine yazılır, başarıyla silinince düşer — uygulama arada kapansa da
  // kesilen giriş bir sonraki açılışta geri gelmez.
  const cut = (name: "github" | "google") => {
    setPendingDeletes([...pendingDeletes(), name]);
    queueSecret(name, null);
  };
  if (s.ghToken !== prev.ghToken && !s.ghToken) cut("github");
  if (s.gcalTokens !== prev.gcalTokens && !s.gcalTokens) cut("google");
  if (!secretsInKeychain) return;
  if (s.ghToken !== prev.ghToken && s.ghToken) queueSecret("github", s.ghToken);
  if (s.gcalTokens !== prev.gcalTokens && s.gcalTokens) queueSecret("google", encodeGoogle(s.gcalTokens));
  if (PROFILE_KEYS.some((k) => s[k] !== prev[k])) queueProfile(profileOf(s));
});

/** "Bugüne Odaklan" sayaçları — gerçek vault verisinden. */
export function useFocusCounts(): FocusCounts {
  return useAppStore((s) => s.counts);
}

/**
 * Açık bir pencereyi (modal) Android geri tuşunun katman sayımına kaydeder; kapanınca
 * kaydı düşer. Kaydolmayan pencere açıkken geri tuşu uygulamadan çıkar (bkz `modalLayers`).
 *
 * Durumunu üstündeki ekranda tutan pencereler (görev detayı) buna gerek duymaz — onları
 * App.tsx zaten kendi durumundan sayıyor; iki kez sayılmasınlar.
 */
export function useModalLayer(open = true): void {
  useEffect(() => {
    if (!open) return;
    const add = useAppStore.getState().addModalLayer;
    add(1);
    return () => add(-1);
  }, [open]);
}

// Pomodoro sayacı yerelde değişince (başlat/duraklat/atla/bitir/sıfırla/ayar) kasaya yaz.
// Kalan saniye tik'leri imzayı değiştirmez; uzaktan benimsenen durum yankılanmaz.
useAppStore.subscribe((s) => {
  if (pomoApplying || !pomoReady) return;
  const sig = timerSignature(pomoTimer(s));
  if (sig === pomoSig) return;
  pomoSig = sig;
  pomoPushActive();
});
