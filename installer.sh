#!/bin/bash
# Zoom Studio — installation dans DaVinci Resolve sur macOS (version gratuite ou Studio)
# Usage : ./installer.sh [cadence]   (24, 25, 30, 50 ou 60 ; 30 par défaut)
set -e
FPS="${1:-30}"
ICI="$(cd "$(dirname "$0")" && pwd)"
SUPPORT="$HOME/Library/Application Support/Blackmagic Design/DaVinci Resolve/Fusion"
if [ ! -d "$SUPPORT" ]; then
  echo "DaVinci Resolve introuvable ($SUPPORT). Lance DaVinci une fois puis recommence."; exit 1
fi
command -v node >/dev/null || { echo "Node.js est requis : https://nodejs.org"; exit 1; }

# 1. l'application (Electron), une seule fois
if [ ! -d "$ICI/app/node_modules/electron/dist" ]; then
  echo "Installation de l'application (une seule fois)..."
  (cd "$ICI/app" && npm install --no-fund --no-audit >/dev/null)
fi

# 2. les 30 zooms
EFFETS="$SUPPORT/Templates/Edit/Effects/Zoom Studio"
mkdir -p "$EFFETS"
node "$ICI/outils/generer-zooms.js" "$FPS" >/dev/null
cp "$ICI"/effets/*.setting "$EFFETS/"
echo "Effets de zoom installés : $(ls "$EFFETS" | wc -l | tr -d ' ')  ->  $EFFETS"

# 3. lanceur + scripts du menu Workspace › Scripts
chmod +x "$ICI/lancer.sh"
SCRIPTS="$SUPPORT/Scripts/Utility"
mkdir -p "$SCRIPTS"
for MODE in plugin application; do
  cat > "$SCRIPTS/Zoom Studio ($MODE).lua" <<EOF
-- Zoom Studio : ouvre le $MODE
os.execute('"$ICI/lancer.sh" $MODE &')
EOF
done
cat > "$SCRIPTS/Zoom Studio - Importer les sons.lua" <<EOF
-- Zoom Studio : importe les whooshs et sons dans le Media Pool (chutier "Zoom Studio - Sons")
local dossier = [[$ICI/studio/sons]]
local NOM = "Zoom Studio - Sons"
local resolve = Resolve()
local projet = resolve:GetProjectManager():GetCurrentProject()
if not projet then print("Ouvre un projet avant d'importer les sons.") return end
local mp = projet:GetMediaPool()
local function sousDossier(parent, nom)
  for _, f in pairs(parent:GetSubFolderList() or {}) do if f:GetName() == nom then return f end end
  return mp:AddSubFolder(parent, nom)
end
local function importer(chutier, source)
  mp:SetCurrentFolder(chutier)
  local deja = {}
  for _, clip in pairs(chutier:GetClipList() or {}) do deja[clip:GetName()] = true end
  local chemins = {}
  local liste = io.popen('ls "' .. source .. '" | grep -i "\\\\.wav$"')
  for nom in liste:lines() do
    if not deja[nom] then table.insert(chemins, source .. "/" .. nom) end
  end
  liste:close()
  if #chemins == 0 then return 0 end
  local items = mp:ImportMedia(chemins)
  return items and #items or 0
end
local cible = sousDossier(mp:GetRootFolder(), NOM)
local n = importer(cible, dossier .. "/mes-sons") + importer(cible, dossier)
local ns = importer(sousDossier(cible, "Surplus"), dossier .. "/surplus")
mp:SetCurrentFolder(cible)
print(n .. " sons importés dans " .. NOM .. ", " .. ns .. " dans Surplus.")
EOF
echo "Scripts installés -> $SCRIPTS"
echo
echo "C'est prêt. Redémarre DaVinci Resolve, puis :"
echo "  - Workspace › Scripts › Zoom Studio (plugin) : petite fenêtre zooms | sons, glisse sur la timeline"
echo "  - Workspace › Scripts › Zoom Studio (application) : le studio complet"
echo "  - Workspace › Scripts › Zoom Studio - Importer les sons : tous les sons dans le Media Pool"
echo "  - Effects › Zoom Studio : les 30 zooms"
