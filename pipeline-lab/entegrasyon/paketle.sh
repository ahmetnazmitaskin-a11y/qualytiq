#!/usr/bin/env bash
# Entegrasyon paketini oluşturur: bash entegrasyon/paketle.sh <çıktı-klasörü>
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${1:-$ROOT/dist}"
PKG="$OUT/qualytiq-yanit-motoru"
rm -rf "$PKG" && mkdir -p "$PKG"/{core,entegrasyon,test,eval,politikalar,dokumanlar}
cp "$ROOT"/src/{presets,policies,engine,composer,changelog}.js "$PKG/core/"
cp "$ROOT"/entegrasyon/{index.js,ornek-sunucu.js,ornek-kullanim.js,ornek-istek.json,ornek-yanit.json,ENTEGRASYON.md} "$PKG/entegrasyon/"
cp "$ROOT/entegrasyon/paket-package.json" "$PKG/package.json"
cp "$ROOT/entegrasyon/ENTEGRASYON.md" "$PKG/README.md"
# Test ve değerlendirme araçları pakette ../src yerine ../core kullanır
sed "s#'../src/#'../core/#g" "$ROOT/test/engine.test.js" > "$PKG/test/engine.test.js"
for f in run.js regress.js grade-v30.js check12.py kullanici-set12.json regress-temel.json test-dil-tr.json test-dil-en.json test-dil-de.json test-3tur.json test-rapor25.json RUBRIC.md; do
  [ -f "$ROOT/eval/$f" ] && sed "s#/../src/#/../core/#g" "$ROOT/eval/$f" > "$PKG/eval/$f"
done
cp "$ROOT"/policies/*.txt "$PKG/politikalar/"
cp "$ROOT/docs-yanitlama-standardi.md" "$PKG/dokumanlar/yanitlama-standardi.md"
cp "$ROOT/eval/RAPOR-2026-10-11.md" "$PKG/dokumanlar/test-raporu-2026-10-11.md"
cp "$ROOT/eval/RUBRIC.md" "$PKG/dokumanlar/puanlama-rubrigi.md"
(cd "$OUT" && rm -f qualytiq-yanit-motoru.zip && if command -v zip >/dev/null; then zip -qr qualytiq-yanit-motoru.zip qualytiq-yanit-motoru; else 7z a -tzip -bd qualytiq-yanit-motoru.zip qualytiq-yanit-motoru >/dev/null; fi)
echo "$OUT/qualytiq-yanit-motoru.zip"
