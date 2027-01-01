#!/bin/zsh
set -eu
cd -- "$(dirname -- "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e "require('node:sqlite')" >/dev/null 2>&1; then
  echo 'Install Node.js 24 LTS or later from nodejs.org for ChatGPT sign-in.'
  echo 'Opening Folio in browser-only mode.'
  open ./Folio.html
  exit
fi
exec node ./server.mjs
