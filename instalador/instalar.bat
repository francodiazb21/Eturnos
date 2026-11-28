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

rem Si E-turno ya esta instalado y abierto (actualizacion), se cierra para poder reemplazar el .exe.
rem Los datos (carpeta data) no vienen en el paquete, asi que se conservan.
taskkill /IM "E-turno.exe" /F >nul 2>&1

if not exist "%DESTINO%" mkdir "%DESTINO%"

echo Copiando archivos...
xcopy "%ORIGEN%\*" "%DESTINO%\" /E /I /Y /Q >nul

echo Creando lanzador oculto (sin ventana de consola)...
(
  echo Set objShell = CreateObject("WScript.Shell"^)
  echo objShell.Run """%DESTINO%\E-turno.exe""", 0, False
) > "%DESTINO%\iniciar-oculto.vbs"

echo Creando acceso directo en el Escritorio...
powershell -NoProfile -Command ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "$lnk = $ws.CreateShortcut([System.IO.Path]::Combine([Environment]::GetFolderPath('Desktop'), 'E-turno.lnk'));" ^
  "$lnk.TargetPath = \"$env:WINDIR\System32\wscript.exe\";" ^
  "$lnk.Arguments = '\"%DESTINO%\iniciar-oculto.vbs\"';" ^
  "$lnk.WorkingDirectory = '%DESTINO%';" ^
  "$lnk.IconLocation = '%DESTINO%\assets\tray-icon.ico';" ^
  "$lnk.Description = 'E-turno - Entrega de turno de enfermeria';" ^
  "$lnk.Save()"

echo Creando acceso directo en el Menu Inicio...
powershell -NoProfile -Command ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "$carpeta = [System.IO.Path]::Combine([Environment]::GetFolderPath('StartMenu'), 'Programs');" ^
  "$lnk = $ws.CreateShortcut([System.IO.Path]::Combine($carpeta, 'E-turno.lnk'));" ^
  "$lnk.TargetPath = \"$env:WINDIR\System32\wscript.exe\";" ^
  "$lnk.Arguments = '\"%DESTINO%\iniciar-oculto.vbs\"';" ^
  "$lnk.WorkingDirectory = '%DESTINO%';" ^
  "$lnk.IconLocation = '%DESTINO%\assets\tray-icon.ico';" ^
  "$lnk.Description = 'E-turno - Entrega de turno de enfermeria';" ^
  "$lnk.Save()"

echo Configurando inicio automatico con Windows...
powershell -NoProfile -Command ^
  "$ws = New-Object -ComObject WScript.Shell;" ^
  "$carpeta = [Environment]::GetFolderPath('Startup');" ^
  "$lnk = $ws.CreateShortcut([System.IO.Path]::Combine($carpeta, 'E-turno.lnk'));" ^
  "$lnk.TargetPath = \"$env:WINDIR\System32\wscript.exe\";" ^
  "$lnk.Arguments = '\"%DESTINO%\iniciar-oculto.vbs\"';" ^
  "$lnk.WorkingDirectory = '%DESTINO%';" ^
  "$lnk.IconLocation = '%DESTINO%\assets\tray-icon.ico';" ^
  "$lnk.Description = 'E-turno - Entrega de turno de enfermeria';" ^
  "$lnk.Save()"

echo.
echo ========================================
echo  Listo. E-turno se inicia sin ventanas y
echo  arrancara automaticamente con Windows.
echo  Para abrirlo o cerrarlo, usa el icono en
echo  la bandeja del sistema (junto al reloj).
echo ========================================
pause
