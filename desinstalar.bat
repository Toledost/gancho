@echo off
rem Se ejecuta desde una copia temporal, porque borra esta misma carpeta.
copy /y "%~dp0desinstalar.ps1" "%TEMP%\gancho-desinstalar.ps1" >nul
set "GANCHO_CARPETA=%~dp0"
start "Desinstalar Gancho" /D "%TEMP%" powershell -NoProfile -ExecutionPolicy Bypass -File "%TEMP%\gancho-desinstalar.ps1" & exit
