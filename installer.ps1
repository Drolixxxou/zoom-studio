# Zoom Studio — installation dans DaVinci Resolve (version gratuite ou Studio)
#  - 30 effets de zoom   -> Bibliothèque d'effets › Effects › Zoom Studio (page Montage)
#  - 2 scripts           -> menu Workspace › Scripts › Zoom Studio / Zoom Studio - Importer les sons
param([int]$Fps = 30)
$ErrorActionPreference = 'Stop'
$Ici = $PSScriptRoot
$Support = Join-Path $env:APPDATA 'Blackmagic Design\DaVinci Resolve\Support\Fusion'
if (-not (Test-Path $Support)) { throw "DaVinci Resolve introuvable ($Support). Lance DaVinci une fois puis recommence." }

# 1. effets de zoom (régénérés à la bonne cadence si Node est là)
$Effets = Join-Path $Support 'Templates\Edit\Effects\Zoom Studio'
New-Item -ItemType Directory -Force $Effets | Out-Null
if (Get-Command node -ErrorAction SilentlyContinue) { node (Join-Path $Ici 'outils\generer-zooms.js') $Fps | Out-Null }
Copy-Item (Join-Path $Ici 'effets\*.setting') $Effets -Force
$n = (Get-ChildItem $Effets -Filter *.setting).Count
Write-Host "Effets de zoom installés : $n  ->  $Effets"

# 2. scripts du menu Workspace › Scripts
$Scripts = Join-Path $Support 'Scripts\Utility'
New-Item -ItemType Directory -Force $Scripts | Out-Null
$Serveur = Join-Path $Ici 'serveur.ps1'
$Sons = Join-Path $Ici 'studio\sons'

$Electron = Join-Path $Ici 'app\node_modules\electron\dist\electron.exe'
$App = Join-Path $Ici 'app'
if (-not (Test-Path $Electron)) {
  Write-Host "Installation de l'application (une seule fois)..."
  Push-Location $App; npm install --no-fund --no-audit | Out-Null; Pop-Location
}
$Lanceur = Join-Path $Ici 'lancer.cmd'
function Lanceur([string]$mode, [string]$quoi) {
@"
-- Zoom Studio : $quoi
local lanceur = [[$Lanceur]]
os.execute('cmd /c ""' .. lanceur .. '" $mode"')
"@
}

$import = @"
-- Zoom Studio : importe les whooshs et sons dans le Media Pool (chutier "Zoom Studio - Sons")
local dossier = [[$Sons]]
local NOM = "Zoom Studio - Sons"
local resolve = Resolve()
local projet = resolve:GetProjectManager():GetCurrentProject()
if not projet then print("Ouvre un projet avant d'importer les sons.") return end
local mp = projet:GetMediaPool()
local racine = mp:GetRootFolder()
local cible = nil
for _, f in pairs(racine:GetSubFolderList() or {}) do
  if f:GetName() == NOM then cible = f end
end
if not cible then cible = mp:AddSubFolder(racine, NOM) end
mp:SetCurrentFolder(cible)

local function importer(chutier, source)
  mp:SetCurrentFolder(chutier)
  local deja = {}
  for _, clip in pairs(chutier:GetClipList() or {}) do deja[clip:GetName()] = true end
  local chemins = {}
  local liste = io.popen('dir /b /on "' .. source .. '\\*.wav"')
  for nom in liste:lines() do
    if not deja[nom] then table.insert(chemins, source .. "\\" .. nom) end
  end
  liste:close()
  if #chemins == 0 then return 0 end
  local items = mp:ImportMedia(chemins)
  return items and #items or 0
end

local n = importer(cible, dossier .. "\\mes-sons") + importer(cible, dossier)
local surplus = nil
for _, f in pairs(cible:GetSubFolderList() or {}) do
  if f:GetName() == "Surplus" then surplus = f end
end
if not surplus then surplus = mp:AddSubFolder(cible, "Surplus") end
local ns = importer(surplus, dossier .. "\\surplus")
mp:SetCurrentFolder(cible)
print(n .. " sons importés dans " .. NOM .. ", " .. ns .. " dans Surplus.")
"@

$utf8 = [Text.UTF8Encoding]::new($false)
Remove-Item (Join-Path $Scripts 'Zoom Studio.lua') -ErrorAction SilentlyContinue
[IO.File]::WriteAllText((Join-Path $Scripts 'Zoom Studio (plugin).lua'), (Lanceur 'plugin' 'petit plugin au-dessus de DaVinci (zooms | sons) a glisser sur la timeline'), $utf8)
[IO.File]::WriteAllText((Join-Path $Scripts 'Zoom Studio (application).lua'), (Lanceur 'application' 'application complete (apercu, courbes, cadence)'), $utf8)

# raccourci sur le bureau pour l'application (pratique sur un deuxième écran)
$wsh = New-Object -ComObject WScript.Shell
$lnk = $wsh.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Zoom Studio.lnk'))
$lnk.TargetPath = $Lanceur
$lnk.Arguments = 'application'
$lnk.WorkingDirectory = $Ici
$lnk.IconLocation = $Electron
$lnk.Description = 'Zoom Studio : zooms et whooshs pour DaVinci Resolve'
$lnk.Save()
[IO.File]::WriteAllText((Join-Path $Scripts 'Zoom Studio - Importer les sons.lua'), $import, $utf8)
Write-Host "Scripts installés -> $Scripts"
Write-Host ""
Write-Host "C'est prêt. Redémarre DaVinci Resolve, puis :"
Write-Host "  - Workspace › Scripts › Zoom Studio (plugin) : petite fenêtre zooms | sons, glisse sur la timeline"
Write-Host "  - Workspace › Scripts › Zoom Studio (application) : le studio complet (aussi sur le bureau)"
Write-Host "  - Workspace › Scripts › Zoom Studio - Importer les sons : tous les sons dans le Media Pool"
Write-Host "  - Effects › Zoom Studio : les 30 zooms, aussi glissables depuis DaVinci"
