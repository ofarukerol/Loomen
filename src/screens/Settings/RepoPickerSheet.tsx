import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Github, Search, Lock } from "lucide-react";
import { useAppStore } from "../../store/useAppStore";
import { useIsMobile } from "../../hooks/useIsMobile";
import type { GhRepo } from "../../core/github";

/**
 * Aranabilir depo seçici — alttan açılan sheet (bkz MobileTabsSheet ile aynı .lo-sheet deseni).
 * Masaüstü (VaultManager, çoklu kasa) ve mobil (GitHubSync, tek kasa) tarafından paylaşılır.
 */
export function RepoPickerSheet({
  repos,
  open,
  onClose,
  onSelect,
}: {
  repos: GhRepo[];
  open: boolean;
  onClose: () => void;
  onSelect: (r: GhRepo) => void;
}) {
  const { t } = useTranslation();
  const platformMobile = useAppStore((s) => s.platformMobile);
  const mobile = useIsMobile() || platformMobile;
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  // Sheet kapalıyken de çizili durur; autoFocus bu yüzden Ayarlar açılır açılmaz ekran dışındaki
  // kutuya odaklanıyordu. Odak yalnız açılınca verilir; mobilde verilmez, klavye listeyi örtmesin.
  useEffect(() => {
    if (!open) setQuery("");
    else if (!mobile) inputRef.current?.focus({ preventScroll: true });
  }, [open, mobile]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return repos;
    return repos.filter((r) => r.full_name.toLowerCase().includes(q));
  }, [repos, query]);

  return (
    <>
      <div className={"lo-scrim" + (open ? " is-open" : "")} onClick={onClose} />
      <div className={"lo-sheet lo-sheet--search" + (open ? " is-open" : "")} role="dialog" aria-hidden={!open}>
        <div className="lo-sheet__grip" />
        <div className="lo-repopick__search">
          <Search size={15} strokeWidth={2} />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("github.searchRepo")}
          />
        </div>
        <div className="lo-sheet__list">
          {filtered.length === 0 && <div className="lo-sheet__empty">{t("github.noRepoMatch")}</div>}
          {filtered.map((r) => (
            <div
              key={r.full_name}
              className="lo-sheet__row"
              onClick={() => {
                onSelect(r);
                onClose();
              }}
            >
              <Github size={16} strokeWidth={1.7} />
              <span className="lo-sheet__name">{r.full_name}</span>
              {r.private && <Lock size={13} strokeWidth={2} className="lo-repopick__lock" />}
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
