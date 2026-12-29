@echo off
title Detener Gancho
cd /d "%~dp0"
node backend\src\lanzar.js --detener
timeout /t 3 >nul 2>nul
