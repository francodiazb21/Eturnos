@echo off
setlocal
title Instalar E-turno

set "DESTINO=%LOCALAPPDATA%\Programs\E-turno"
set "ORIGEN=%~dp0app"

echo ========================================
echo  Instalando E-turno en:
echo  %DESTINO%
echo ========================================
echo.

if not exist "%DESTINO%" mkdir "%DESTINO%"

echo Copiando archivos...
xcopy "%ORIGEN%\*" "%DESTINO%\" /E /I /Y /Q >nul

echo Creando acceso directo en el Escritorio...
powershell -NoProfile -Command ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "$lnk = $ws.CreateShortcut([System.IO.Path]::Combine([Environment]::GetFolderPath('Desktop'), 'E-turno.lnk'));" ^
  "$lnk.TargetPath = '%DESTINO%\E-turno.exe';" ^
  "$lnk.WorkingDirectory = '%DESTINO%';" ^
  "$lnk.IconLocation = '%DESTINO%\assets\tray-icon.ico';" ^
  "$lnk.Description = 'E-turno - Entrega de turno de enfermeria';" ^
  "$lnk.Save()"

echo Creando acceso directo en el Menu Inicio...
powershell -NoProfile -Command ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "$carpeta = [System.IO.Path]::Combine([Environment]::GetFolderPath('StartMenu'), 'Programs');" ^
  "$lnk = $ws.CreateShortcut([System.IO.Path]::Combine($carpeta, 'E-turno.lnk'));" ^
  "$lnk.TargetPath = '%DESTINO%\E-turno.exe';" ^
  "$lnk.WorkingDirectory = '%DESTINO%';" ^
  "$lnk.IconLocation = '%DESTINO%\assets\tray-icon.ico';" ^
  "$lnk.Description = 'E-turno - Entrega de turno de enfermeria';" ^
  "$lnk.Save()"

echo.
echo ========================================
echo  Listo. Ya puedes abrir "E-turno" desde
echo  el Escritorio o el Menu Inicio.
echo ========================================
pause
