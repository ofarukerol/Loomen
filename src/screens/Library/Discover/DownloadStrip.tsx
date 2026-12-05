import { useTranslation } from "react-i18next";
import { AlertTriangle, CheckCircle2, Loader2, Pause, Play, RotateCcw, X } from "lucide-react";
import { activeItem, formatBytes, queueProgress } from "../../../core/openLibrary";
import { useOpenLibrary } from "../../../store/openLibraryStore";

/**
 * İndirme şeridi (LOM-103, K5): sürenin adı, kitap ve bayt ilerlemesi; Durdur / Sürdür / Yeniden dene
 * / Vazgeç. Uygulama yeniden açıldığında kuyruk "durduruldu" gelir; indirme yalnız "Sürdür" ile sürer.
 */
export function DownloadStrip() {
  const { t, i18n } = useTranslation();
  const queue = useOpenLibrary((s) => s.queue);
  const pause = useOpenLibrary((s) => s.pause);
  const resume = useOpenLibrary((s) => s.resume);
  const retry = useOpenLibrary((s) => s.retry);
  const discard = useOpenLibrary((s) => s.discard);
  if (!queue) return null;

  const p = queueProgress(queue);
  const cur = activeItem(queue);
  const pct = Math.round(p.fraction * 100);
  const size = (n: number) => formatBytes(n, i18n.language);
  const head =
    queue.status === "running"
      ? cur
        ? t("library.discover.strip.running", { title: cur.title })
        : t("library.discover.strip.starting")
      : queue.status === "paused"
        ? t("library.discover.strip.paused")
        : t("library.discover.strip.done");
  const Icon = queue.status === "running" ? Loader2 : queue.status === "paused" ? Pause : p.failed ? AlertTriangle : CheckCircle2;

  return (
    <div className={"lo-disc-strip is-" + queue.status} role="status" aria-live="polite" data-download-strip>
      <Icon size={16} strokeWidth={2} className={queue.status === "running" ? "lo-spin" : undefined} aria-hidden />
      <div className="lo-disc-strip__main">
        <div className="lo-disc-strip__head" dir="auto">
          {head}
        </div>
        <div className="lo-disc-strip__bar" aria-hidden>
          <span style={{ width: `${pct}%` }} />
        </div>
        <div className="lo-disc-strip__sub">
          {t("library.discover.strip.progress", { done: p.done, total: p.total, bytes: size(p.bytesDone), size: size(p.bytesTotal) })}
          {p.failed > 0 && <span className="lo-disc-strip__failed"> · {t("library.discover.strip.failed", { count: p.failed })}</span>}
        </div>
      </div>
      <div className="lo-disc-strip__actions">
        {queue.status === "running" && (
          <button type="button" className="lo-btn lo-disc-btn" onClick={() => pause()}>
            <Pause size={14} strokeWidth={2.2} aria-hidden />
            <span>{t("library.discover.strip.pause")}</span>
          </button>
        )}
        {queue.status === "paused" && (
          <button type="button" className="lo-btn lo-btn--primary lo-disc-btn" onClick={() => resume()}>
            <Play size={14} strokeWidth={2.2} aria-hidden />
            <span>{t("library.discover.strip.resume")}</span>
          </button>
        )}
        {queue.status !== "running" && p.failed > 0 && (
          <button type="button" className="lo-btn lo-disc-btn" onClick={() => retry()}>
            <RotateCcw size={14} strokeWidth={2.2} aria-hidden />
            <span>{t("library.discover.strip.retry")}</span>
          </button>
        )}
        <button
          type="button"
          className="lo-lib-iconbtn"
          onClick={() => discard()}
          title={queue.status === "done" ? t("library.discover.strip.close") : t("library.discover.strip.discard")}
          aria-label={queue.status === "done" ? t("library.discover.strip.close") : t("library.discover.strip.discard")}
        >
          <X size={16} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
