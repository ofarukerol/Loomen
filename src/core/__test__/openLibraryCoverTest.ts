// Üretilmiş kapak testi (LOM-103; K7): kararlı, kaçışlı, dış bağlantısız SVG.
import { coverDataUrl, escapeXml, generateCover, hash32, isRtlText, wrapText } from "../openLibrary/cover";

let fails = 0;
function check(name: string, cond: boolean, detail = "") {
  console.log(`${cond ? "✓" : "✗"} ${name}${detail ? " — " + detail : ""}`);
  if (!cond) fails++;
}

const a = generateCover({ title: "Sahîh-i Buhârî", author: "İmam Buhârî", category: "Hadis", seed: "openiti:bukhari" });
check("SVG üretilir", a.startsWith("<svg ") && a.endsWith("</svg>"));
check("aynı girdi aynı kapak", a === generateCover({ title: "Sahîh-i Buhârî", author: "İmam Buhârî", category: "Hadis", seed: "openiti:bukhari" }));
check("başlık ve yazar yazılır", a.includes("Sahîh-i Buhârî") && a.includes("İmam Buhârî"));
check("kategori büyük harfle yazılır", a.includes("HADİS"));
check("aynı kategori aynı zemin rengi", (() => {
  const bg = (svg: string) => /<rect width="300" height="450" fill="(#[0-9a-f]{6})"/.exec(svg)?.[1];
  return bg(a) !== undefined && bg(a) === bg(generateCover({ title: "Başka", category: "Hadis", seed: "x" }));
})());

// Güvenlik: dış adres, resim, betik yok; metin kaçışlı.
const evil = generateCover({ title: `<script>alert(1)</script> & "x" 'y'`, author: `<image href="https://evil.example/a.png"/>`, category: "]]><a>" });
check("betik etiketi kaçışlı", !evil.includes("<script") && evil.includes("&lt;script&gt;"));
check("resim etiketi kaçışlı", !evil.includes("<image") && evil.includes("&lt;image"));
check("dış kaynak öğesi ve bağlantı niteliği yok", !/<(image|use|a|foreignObject|style)\b/.test(evil) && !/<[^>]*\s(?:href|src)=/.test(evil));
check("tırnaklar kaçışlı", evil.includes("&quot;x&quot;") && evil.includes("&apos;y&apos;"));
check("denetim karakteri atılır", escapeXml("a\u0001b") === "ab");

// Kapaksız kitap: yazar ve kategori olmadan da kapak çıkar.
const bare = generateCover({ title: "  " });
check("boş başlıkta da kapak", bare.includes(">?<"));
check("yazarsız kapakta yazar satırı yok", (generateCover({ title: "Tek" }).match(/<text /g) ?? []).length === 1);

// Arapça başlık sağdan sola yazılır.
const ar = generateCover({ title: "صحيح البخاري", author: "البخاري" });
check("Arapça başlık direction=rtl", ar.includes('direction="rtl"'));
check("Latin başlıkta rtl yok", !a.includes('direction="rtl"'));
check("rtl harf tanıma", isRtlText("كتاب") && isRtlText("שלום") && !isRtlText("Kitap"));

// Satır kaydırma.
check("kısa metin tek satır", JSON.stringify(wrapText("Kısa ad", 20, 3)) === JSON.stringify(["Kısa ad"]));
check("kelimeler satıra dizilir", JSON.stringify(wrapText("bir iki üç dört", 7, 5)) === JSON.stringify(["bir iki", "üç dört"]));
check("uzun kelime bölünür", wrapText("abcdefghij", 4, 5).every((l) => [...l].length <= 4));
const capped = wrapText("bir iki üç dört beş altı yedi sekiz", 7, 2);
check("satır sınırı aşılınca üç nokta", capped.length === 2 && capped[1].endsWith("…"), JSON.stringify(capped));
const long = generateCover({ title: "Çok ".repeat(80) + "uzun başlık" });
check("çok uzun başlıkta en fazla 6 satır", (long.match(/<tspan /g) ?? []).length <= 6 && long.includes("…"));

check("FNV-1a kararlı", hash32("") === 0x811c9dc5 && hash32("a") === 0xe40c292c);
check("veri adresi", coverDataUrl("<svg/>") === "data:image/svg+xml;charset=utf-8,%3Csvg%2F%3E");

if (fails) {
  console.error(`\n${fails} kontrol başarısız`);
  process.exit(1);
}
console.log("\nÜretilmiş kapak: tüm kontroller geçti");
