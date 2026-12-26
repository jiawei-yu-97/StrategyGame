@echo off
cd /d "%~dp0"
setlocal
set "STUDIO_NODE="
for %%N in (node.exe) do set "STUDIO_NODE=%%~$PATH:N"
if not defined STUDIO_NODE for /f "usebackq delims=" %%N in (`powershell.exe -NoProfile -Command "Get-AppxPackage OpenAI.CodexPrimaryRuntime* | ForEach-Object { Join-Path $_.InstallLocation 'dependencies\node\bin\node.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1"`) do set "STUDIO_NODE=%%N"
if not defined STUDIO_NODE (
  echo Node.js 20+ is required. Install Node.js and reopen this launcher.
  pause
  exit /b 1
)
"%STUDIO_NODE%" tools/studio.cjs --open
if errorlevel 1 pause
