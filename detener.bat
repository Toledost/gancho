@echo off
title Detener Gancho
cd /d "%~dp0"
node backend\src\lanzar.js --detener
timeout /t 10 >nul 2>nul
