@echo off
title Gancho
cd /d "%~dp0"
rem El .exe trae su propio Node; con el ZIP se usa el instalado en Windows.
if exist "%~dp0node\node.exe" set "PATH=%~dp0node;%PATH%"

where node >nul 2>nul
if errorlevel 1 (
  echo Falta instalar Node.js 22 o superior: https://nodejs.org
  pause
  exit /b 1
)

if not exist ".env" copy ".env.example" ".env" >nul

if not exist "node_modules" (
  echo Instalando por primera vez, puede tardar unos minutos...
  call npm install
  if errorlevel 1 goto error
)

if not exist "frontend\dist\index.html" (
  echo Preparando la interfaz...
  call npm run build
  if errorlevel 1 goto error
)

node backend\src\lanzar.js %*
if errorlevel 1 goto error
exit /b 0

:error
echo.
echo Gancho no pudo iniciar. Si hay un error arriba, sacale una foto y mandasela a soporte.
pause
exit /b 1
