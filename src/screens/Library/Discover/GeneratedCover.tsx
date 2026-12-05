import { memo, useMemo } from "react";
import { coverDataUrl, generateCover } from "../../../core/openLibrary";

/**
 * Üretilmiş kapak (LOM-103, K7): ad, yazar ve kategoriden SVG; veri adresiyle çizilir, ağa çıkmaz.
 * Keşfet uzak adresten kapak resmi YÜKLEMEZ (kullanıcı basmadan internete çıkmama kuralı).
 */
export const GeneratedCover = memo(function GeneratedCover({
  title,
  author,
  category,
  seed,
  className,
}: {
  title: string;
  author?: string;
  category?: string;
  seed?: string;
  className?: string;
}) {
  const src = useMemo(() => coverDataUrl(generateCover({ title, author, category, seed })), [title, author, category, seed]);
  return <img className={className} src={src} alt="" draggable={false} decoding="async" />;
});
