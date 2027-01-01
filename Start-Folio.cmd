@echo off
cd /d "%~dp0"
node -e "require('node:sqlite')" >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 24 LTS or later from nodejs.org for ChatGPT sign-in.
  echo Opening Folio in browser-only mode.
  start "" "Folio.html"
  pause
  exit /b
)
node server.mjs
pause
