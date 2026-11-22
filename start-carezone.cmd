@echo off
title Carezone Adoption Center
cd /d "%~dp0"

echo ============================================
echo   Carezone Adoption Center - starting
echo ============================================
echo.

if not exist "node_modules" (
  echo First time setup: installing backend dependencies...
  call npm install
  if errorlevel 1 goto failed
)

if not exist "frontend\node_modules" (
  echo First time setup: installing web app dependencies...
  call npm install --prefix frontend
  if errorlevel 1 goto failed
)

echo Releasing ports 3333 and 5173 if an old copy is still running...
call npm run dev:stop
echo.

echo Keep this window OPEN while you use the site.
echo Closing this window stops the website.
echo.
echo Open the "Web app" or "Phone" address printed below.
echo.

call npm run dev:all

echo.
echo The server stopped. Press any key to close.
pause >nul
exit /b 0

:failed
echo.
echo Setup failed. Read the error above, then press any key to close.
pause >nul
exit /b 1
