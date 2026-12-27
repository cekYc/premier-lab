@echo off
rem Premier Lab'i ayni agdaki cihazlara parola ile acar.
setlocal
chcp 65001 >nul
title Premier Lab
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu kurup yeniden deneyin.
) else (
  node "%~dp0scripts\baslat.mjs" --ag
)
pause
