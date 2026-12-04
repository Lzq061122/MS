@echo off
setlocal
set "GULL_PROJECT=%~dp0"
if not defined GULL_GODOT set "GULL_GODOT=E:\SteamLibrary\steamapps\common\Godot Engine\godot.windows.opt.tools.64.exe"
if not defined GULL_NODE set "GULL_NODE=node"
if not exist "%GULL_GODOT%" (
  echo Godot executable not found: "%GULL_GODOT%"
  pause
  exit /b 1
)
pushd "%GULL_PROJECT%.."
if not exist node_modules\three\package.json call npm ci
if errorlevel 1 goto failed
"%GULL_NODE%" tools\build-godot.mjs --prepare
if errorlevel 1 goto failed
start "" "%GULL_GODOT%" --path "%GULL_PROJECT:~0,-1%"
popd
exit /b 0
:failed
popd
pause
exit /b 1
