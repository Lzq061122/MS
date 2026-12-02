@echo off
chcp 65001 >nul
setlocal
if exist "%~dp0Windows版\砾鸥.exe" (
    start "" "%~dp0Windows版\砾鸥.exe"
    exit /b
)
if exist "%~dp0砾鸥.exe" (
    start "" "%~dp0砾鸥.exe"
    exit /b
)
echo 未找到砾鸥.exe。请完整解压「砾鸥-Windows-x64.zip」，再双击其中的「砾鸥.exe」。
pause
exit /b 1

