@echo off
title Carezone Adoption Center - stop
cd /d "%~dp0"

echo Stopping anything left on ports 3333 and 5173...
echo.

call npm run dev:stop

echo.
echo Press any key to close.
pause >nul
