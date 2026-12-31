// Mobil Ayarlar: satırlar dar ekranda taşmasın, gizli depo araması odak kapmasın.
import { readFileSync } from "node:fs";
import { join } from "node:path";

let pass = 0;
let fail = 0;
function check(name: string, ok: boolean) {
  if (ok) {
    pass++;
    console.log(`✓ ${name}`);
  } else {
    fail++;
    console.error(`✗ ${name}`);
  }
}
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const css = read("src/styles/app.css");
const sheet = read("src/screens/Settings/RepoPickerSheet.tsx");
const rule = (sel: string) => {
  const i = css.indexOf(sel + " {");
  return i < 0 ? "" : css.slice(i, css.indexOf("}", i));
};

console.log("# Mobil ayar satırları");
check(
  "satır sığmayanı alt satıra indirir",
  rule(".lo-app.is-mobile .lo-set__row:not(.lo-set__row--stack, .lo-ai__prow)").includes("flex-wrap: wrap")
);
check(
  "satırdaki kutu ve düğme karttan geniş olamaz",
  rule(".lo-app.is-mobile .lo-set__row > .lo-gh__repoctl").includes("max-width: 100%")
);
check(
  "sağlayıcı ve klasör seçimi daralabilir",
  rule(".lo-app.is-mobile .lo-ai__keyrow > .lo-set__select").includes("min-width: 0")
);
check(
  "modül detayında başlık anahtarın yanında ezilmez",
  rule(".lo-app.is-mobile .lo-mod-detail__title").includes("calc(100% - 82px)")
);
check(
  "Arapçada açık anahtarın topuzu sola kayar",
  rule('[dir="rtl"] .lo-switch.is-on .lo-switch__knob').includes("translateX(-18px)")
);

console.log("\n# Depo arama");
check("kapalıyken odak almaz (autoFocus yok)", !/^\s*autoFocus/m.test(sheet));
check("açılınca yalnız masaüstünde odaklanır", sheet.includes("else if (!mobile) inputRef.current?.focus("));

console.log(`\n${pass}/${pass + fail} geçti`);
if (fail) process.exit(1);
