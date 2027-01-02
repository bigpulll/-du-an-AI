@echo off
rem Mo game Gara Hoi Sinh. Bam dup file nay de choi.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Chua thay Node.js. Hay cai Node.js ban 22.13 tro len tu https://nodejs.org
  pause
  exit /b 1
)
start "" /min cmd /c "ping -n 3 127.0.0.1 >nul & start http://127.0.0.1:8790"
node backend\server.js
pause
