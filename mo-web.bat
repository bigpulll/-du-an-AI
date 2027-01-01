@echo off
title Cong ty AI
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Chua co Node.js. Hay cai o https://nodejs.org roi chay lai.
  pause
  exit /b 1
)
node scripts\mo-web.mjs
if errorlevel 1 pause
