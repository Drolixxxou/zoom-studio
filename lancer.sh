#!/bin/bash
# Zoom Studio : lance le plugin (./lancer.sh plugin) ou l'application (./lancer.sh)
unset ELECTRON_RUN_AS_NODE
ICI="$(cd "$(dirname "$0")" && pwd)"
ELECTRON="$ICI/app/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
if [ "$1" = "plugin" ]; then
  nohup "$ELECTRON" "$ICI/app" --plugin >/dev/null 2>&1 &
else
  nohup "$ELECTRON" "$ICI/app" >/dev/null 2>&1 &
fi
