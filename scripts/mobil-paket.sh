#!/usr/bin/env bash
# Loomen — iPhone (.ipa) ve Android (.aab) mağaza paketlerini TEK seferde üretir. Mağazaya
# hiçbir şey göndermez. Ana checkout'a dokunmaz: ayrı bir çalışma klasöründe derler.
#
# Kullanım (Loomen ana checkout'unda):
#   git fetch origin surum/1.0.10
#   git show origin/surum/1.0.10:scripts/mobil-paket.sh > /private/tmp/mobil-paket.sh
#   nohup bash -l /private/tmp/mobil-paket.sh surum/1.0.10 > /private/tmp/mobil-paket.log 2>&1 &
set -uo pipefail
DAL="${1:?dal adı gerekli, ör. surum/1.0.10}"
ANA="$HOME/Github/Loomen"
KLASOR="$HOME/Github/_wt/loomen-$(basename "$DAL")"
SONUC="$KLASOR-sonuc.txt"
yaz() { echo "$(date '+%H:%M:%S') $*" | tee -a "$SONUC"; }
dur() { yaz "DURDU: $*"; exit 1; }

mkdir -p "$(dirname "$KLASOR")"
: > "$SONUC"
[ -e "$KLASOR" ] && dur "$KLASOR zaten var"
git -C "$ANA" worktree add --detach "$KLASOR" "origin/$DAL" || dur "çalışma klasörü açılamadı"
cd "$KLASOR" || dur "klasöre girilemedi"

# Tauri'nin ürettiği, kayda girmeyen mobil proje dosyaları ana checkout'tan kopyalanır;
# dalda olan (sürümü artmış) dosyaların üstüne yazılmaz. Derleme artıkları alınmaz.
rsync -a --ignore-existing --exclude build/ --exclude .gradle/ --exclude Externals/ --exclude jniLibs/ \
  "$ANA/src-tauri/gen/" src-tauri/gen/ || dur "mobil proje dosyaları kopyalanamadı"
[ -f "$ANA/.env" ] || dur ".env yok; GitHub ve Google girişi kapalı paket üretilmez"
cp "$ANA/.env" .env

npm ci --no-audit --no-fund || dur "paketler kurulamadı"
npm test || dur "testler kırmızı"
yaz "hazırlık tamam"

DURUM=0
if npm run tauri ios build -- --export-method app-store-connect; then
  yaz "iPhone: $(find src-tauri/gen/apple/build -name '*.ipa' | head -1)"
else
  yaz "iPhone: DERLENEMEDİ"; DURUM=1
fi

export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
[ -n "${NDK_HOME:-}" ] || NDK_HOME="$(find "$ANDROID_HOME/ndk" -mindepth 1 -maxdepth 1 -type d 2>/dev/null | sort | tail -1)"
export NDK_HOME
JBR="/Applications/Android Studio.app/Contents/jbr/Contents/Home"
if [ -z "${JAVA_HOME:-}" ] && [ -d "$JBR" ]; then export JAVA_HOME="$JBR"; fi
if npm run tauri android build -- --aab; then
  AAB="$(find src-tauri/gen/android/app/build/outputs/bundle -name '*.aab' | head -1)"
  if unzip -l "$AAB" | grep -qE 'META-INF/.*\.(RSA|EC|DSA)$'; then yaz "Android: $AAB (imzalı)"
  else yaz "Android: $AAB İMZASIZ, mağaza kabul etmez"; DURUM=1; fi
else
  yaz "Android: DERLENEMEDİ"; DURUM=1
fi
[ "$DURUM" = 0 ] && yaz "BİTTİ" || yaz "EKSİK BİTTİ"
exit "$DURUM"
