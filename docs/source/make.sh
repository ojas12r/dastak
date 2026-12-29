#!/bin/sh
# Turns the two design pages into PDF and PNG. Needs Chrome, and `npm ci` in frontend/ for the fonts.
cd "$(dirname "$0")"
for page in integration flow; do
  google-chrome --headless=new --no-sandbox --disable-gpu --allow-file-access-from-files --no-pdf-header-footer --virtual-time-budget=3000 --print-to-pdf="../$page.pdf" "$page.html" 2>/dev/null
  google-chrome --headless=new --no-sandbox --disable-gpu --allow-file-access-from-files --hide-scrollbars --virtual-time-budget=3000 --window-size=1587,1122 --force-device-scale-factor=1.5 --screenshot="../$page.png" "$page.html" 2>/dev/null
done
