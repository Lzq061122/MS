@echo off
setlocal
pushd "%~dp0"
set "GULL_NODE=%CD%\runtime\node.exe"
if exist "godot\.godot\regz-kit-ready" if exist "godot\.godot\imported\enemy-ms.glb-*.scn" goto play
echo Preparing game assets for the first launch...
start "" /wait "runtime\godot.exe" --headless --path godot --editor --import
if errorlevel 1 goto failed
if not exist "godot\.godot\imported\enemy-ms.glb-*.scn" goto failed
echo imported> "godot\.godot\regz-kit-ready"
:play
start "" "runtime\godot.exe" --path godot %*
popd
exit /b 0
:failed
echo Game asset import failed. Check that the entire ZIP was extracted to a writable folder.
popd
pause
exit /b 1
