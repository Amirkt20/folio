@echo off
cd /d "%~dp0"
node -e "if(parseInt(process.versions.node)<24) process.exit(1); require('node:sqlite')" >nul 2>nul
if errorlevel 1 (
  echo Folio Desktop needs Node.js 24 or later. Install it from https://nodejs.org/ and reopen this file.
  pause
  exit /b 1
)
if not exist Folio.html (
  if exist build.mjs (node build.mjs) else (node scripts\build.mjs)
  if errorlevel 1 exit /b 1
)
node server.mjs %*
if errorlevel 1 pause
