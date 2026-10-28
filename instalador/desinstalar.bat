@echo off
setlocal
title Desinstalar E-turno

set "DESTINO=%LOCALAPPDATA%\Programs\E-turno"

echo Esto eliminara E-turno y SUS DATOS (pacientes, historial, etc).
echo Carpeta: %DESTINO%
set /p CONFIRMAR="Escribe SI para continuar: "
if /i not "%CONFIRMAR%"=="SI" (
  echo Cancelado.
  pause
  exit /b
)

taskkill /IM "E-turno.exe" /F >nul 2>&1

if exist "%DESTINO%" rmdir /S /Q "%DESTINO%"
del "%USERPROFILE%\Desktop\E-turno.lnk" >nul 2>&1
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\E-turno.lnk" >nul 2>&1
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\E-turno.lnk" >nul 2>&1

echo Listo, E-turno fue desinstalado.
pause
