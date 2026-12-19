@echo off
cd /d "%~dp0"
echo Menjalankan Years Book 2026 di http://127.0.0.1:4174/ ...
start "" "http://127.0.0.1:4174/"
node server.mjs
pause
