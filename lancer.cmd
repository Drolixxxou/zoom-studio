@echo off
rem Zoom Studio : lance le plugin (lancer.cmd plugin) ou l'application (lancer.cmd)
set ELECTRON_RUN_AS_NODE=
set "ICI=%~dp0"
if /i "%~1"=="plugin" (
  start "" "%ICI%app\node_modules\electron\dist\electron.exe" "%ICI%app" --plugin
) else (
  start "" "%ICI%app\node_modules\electron\dist\electron.exe" "%ICI%app"
)
