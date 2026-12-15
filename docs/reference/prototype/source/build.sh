#!/bin/bash
# Concatenates the CSS, body and js/*.js (sorted) into one self-contained page: ../prototype/index.html
set -e
cd "$(dirname "$0")"
OUT=../prototype/index.html
mkdir -p ../prototype
{
  cat 00-head.html 00p-phone.html 01-body.html
  echo '<script>'
  echo '(() => {'
  echo "'use strict';"
  for f in $(ls js/*.js | sort); do cat "$f"; echo; done
  echo '})();'
  echo '</script>'
  echo '</body>'
  echo '</html>'
} > "$OUT"
wc -l "$OUT"
