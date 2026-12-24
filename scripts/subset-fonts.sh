#!/usr/bin/env bash
# 게임에 쓰인 글자만 추려 public/fonts 에 웹폰트를 만든다 (pip install fonttools brotli 필요)
set -euo pipefail
cd "$(dirname "$0")/.."; mkdir -p public/fonts; T=$(mktemp -d)
find src index.html -type f | xargs cat | python3 -c "import sys;print(''.join(sorted(set(sys.stdin.read()))))" > "$T/chars.txt"
A=(--text-file="$T/chars.txt" --unicodes=U+0020-007E --flavor=woff2 --layout-features='*')
pyftsubset node_modules/galmuri/dist/Galmuri11.ttf "${A[@]}" --output-file=public/fonts/galmuri11.woff2
pyftsubset node_modules/galmuri/dist/Galmuri11-Bold.ttf "${A[@]}" --output-file=public/fonts/galmuri11b.woff2
python3 scripts/merge-blackhan.py "$T/chars.txt" public/fonts/blackhan.woff2
cp node_modules/@fontsource/saira-stencil-one/files/saira-stencil-one-latin-400-normal.woff2 public/fonts/saira.woff2
ls -la public/fonts
