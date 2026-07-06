@echo off
setlocal
cd /d "%~dp0"
title Premier Lab

where node >nul 2>nul
if errorlevel 1 (
  echo [HATA] Node.js bulunamadi. https://nodejs.org adresinden LTS surumunu kurup tekrar deneyin.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Bagimliliklar kuruluyor - ilk calistirmada bir kez, birkac dakika surebilir...
  call npm install
  if errorlevel 1 ( pause & exit /b 1 )
)

if not exist .next (
  echo Uygulama derleniyor - ilk calistirmada bir kez...
  call npm run build
  if errorlevel 1 ( pause & exit /b 1 )
)

echo.
echo ============================================================
echo  Premier Lab calisiyor:  http://localhost:3000
echo.
echo  Telefondan erisim: ayni Wi-Fi agindayken asagidaki
echo  IPv4 adresini kullanin, ornegin http://192.168.1.5:3000
echo ------------------------------------------------------------
ipconfig | findstr /i "IPv4"
echo ============================================================
echo  Kapatmak icin bu pencereyi kapatin veya Ctrl+C basin.
echo.

start "" http://localhost:3000
call npx next start -H 0.0.0.0 -p 3000
pause
