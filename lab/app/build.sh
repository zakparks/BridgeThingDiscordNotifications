set -e; rm -rf dist; mkdir -p dist/extension
npx esbuild overlay/main.ts --bundle --format=iife --target=es2022 --minify --outfile=dist/overlay.js --log-level=warning
npx esbuild page/main.ts --bundle --format=iife --outfile=dist/page.js --log-level=warning
npx esbuild extension/main.ts --bundle --platform=neutral --main-fields=module,main --conditions=import --external:node:* --format=esm --outfile=dist/extension/desktop.mjs --log-level=warning
cp manifest.json index.html dist/; ls -l dist dist/extension
