@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Instale o Node.js 18 ou superior para abrir a previa local.
  pause
  exit /b 1
)
node "%~dp0tools\serve-build.mjs"
if errorlevel 1 pause
