@echo off
title Detener Gancho
cd /d "%~dp0"
rem El .exe trae su propio Node; con el ZIP se usa el instalado en Windows.
if exist "%~dp0node\node.exe" set "PATH=%~dp0node;%PATH%"
node backend\src\lanzar.js --detener
timeout /t 10 >nul 2>nul
