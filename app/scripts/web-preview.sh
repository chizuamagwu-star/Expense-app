#!/usr/bin/env bash
# Builds the browser preview into dist-preview/: one bundle, relative paths,
# and starts at the Spending screen wherever the page is hosted.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf dist dist-preview
EXPO_OFFLINE=1 npx expo export -p web
cp -r dist dist-preview
mv dist-preview/_expo dist-preview/static
python3 - <<'PY'
import re
p = 'dist-preview/index.html'
s = open(p).read()
s = s.replace('href="/favicon.ico"', 'href="favicon.ico"').replace('src="/_expo/', 'src="./static/')
shim = ("<script>try{var b=document.createElement('base');b.href=location.href;document.head.appendChild(b);"
        "if(location.pathname.replace(/\\/index\\.html$/,'/')!=='/'){history.replaceState(null,'','/')}}catch(e){}</script>")
s = s.replace('<head>', '<head>' + shim, 1)
open(p, 'w').write(s)
PY
echo "Preview built in dist-preview/"
