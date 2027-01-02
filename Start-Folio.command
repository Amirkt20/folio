#!/bin/zsh
set -eu
cd -- "$(dirname -- "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null || ! node -e "if(parseInt(process.versions.node)<24) process.exit(1); require('node:sqlite')" >/dev/null 2>&1; then
  echo 'Folio Desktop needs Node.js 24 or later. Install it from https://nodejs.org/ and reopen this file.'
  exit 1
fi
if [[ ! -f Folio.html ]]; then
  if [[ -f build.mjs ]]; then node build.mjs; else node scripts/build.mjs; fi
fi
exec node ./server.mjs "$@"
