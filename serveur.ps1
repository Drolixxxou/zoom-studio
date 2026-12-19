# Zoom Studio — petit serveur local (aucune installation requise)
# Sert l'interface sur http://localhost:8765 et installe les zooms dans le dossier des effets de DaVinci Resolve.
param([int]$Port = 8765, [switch]$SansNavigateur)

$ErrorActionPreference = 'Stop'
$Racine = Join-Path $PSScriptRoot 'studio'
$Effets = Join-Path $env:APPDATA 'Blackmagic Design\DaVinci Resolve\Support\Fusion\Templates\Edit\Effects\Zoom Studio'
$Adresse = "http://localhost:$Port/"

# déjà lancé ? on ouvre juste le navigateur
try {
  $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 1 "$($Adresse)api/etat"
  if (-not $SansNavigateur) { Start-Process $Adresse }
  exit 0
} catch { }

$Types = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'; '.wav' = 'audio/wav'; '.png' = 'image/png'; '.svg' = 'image/svg+xml'
}

$Ecoute = [System.Net.HttpListener]::new()
$Ecoute.Prefixes.Add($Adresse)
$Ecoute.Start()
Write-Host "Zoom Studio : $Adresse  (ferme cette fenêtre pour arrêter)"
if (-not $SansNavigateur) { Start-Process $Adresse }

function Repondre($ctx, [int]$code, [string]$type, [byte[]]$octets) {
  $ctx.Response.StatusCode = $code
  $ctx.Response.ContentType = $type
  $ctx.Response.Headers.Add('Cache-Control', 'no-store')
  $ctx.Response.ContentLength64 = $octets.Length
  $ctx.Response.OutputStream.Write($octets, 0, $octets.Length)
  $ctx.Response.OutputStream.Close()
}
function RepondreJson($ctx, $objet, [int]$code = 200) {
  $json = $objet | ConvertTo-Json -Depth 5 -Compress
  Repondre $ctx $code 'application/json; charset=utf-8' ([Text.Encoding]::UTF8.GetBytes($json))
}
function NomSur([string]$nom) {
  $n = [IO.Path]::GetFileName($nom) -replace '[\\/:*?"<>|]', ''
  if (-not $n.EndsWith('.setting')) { $n += '.setting' }
  return $n
}

while ($Ecoute.IsListening) {
  $ctx = $Ecoute.GetContext()
  try {
    $req = $ctx.Request
    $chemin = [Uri]::UnescapeDataString($req.Url.AbsolutePath)

    if ($chemin -eq '/api/etat') {
      $installes = @()
      if (Test-Path $Effets) { $installes = @(Get-ChildItem $Effets -Filter *.setting | ForEach-Object Name) }
      RepondreJson $ctx @{ ok = $true; dossier = $Effets; installes = $installes }
      continue
    }
    if ($chemin -eq '/api/installer' -and $req.HttpMethod -eq 'POST') {
      $corps = [IO.StreamReader]::new($req.InputStream, [Text.Encoding]::UTF8).ReadToEnd() | ConvertFrom-Json
      New-Item -ItemType Directory -Force $Effets | Out-Null
      $n = 0
      foreach ($f in $corps.fichiers) {
        [IO.File]::WriteAllText((Join-Path $Effets (NomSur $f.nom)), $f.contenu, [Text.UTF8Encoding]::new($false))
        $n++
      }
      RepondreJson $ctx @{ ok = $true; n = $n; dossier = $Effets }
      continue
    }
    if ($chemin -eq '/api/ouvrir-sons' -and $req.HttpMethod -eq 'POST') {
      Start-Process explorer.exe (Join-Path $Racine 'sons')
      RepondreJson $ctx @{ ok = $true }
      continue
    }

    # fichiers statiques
    if ($chemin -eq '/') { $chemin = '/index.html' }
    $fichier = [IO.Path]::GetFullPath((Join-Path $Racine $chemin.TrimStart('/')))
    if (-not $fichier.StartsWith([IO.Path]::GetFullPath($Racine)) -or -not (Test-Path $fichier -PathType Leaf)) {
      Repondre $ctx 404 'text/plain' ([Text.Encoding]::UTF8.GetBytes('Introuvable'))
      continue
    }
    $type = $Types[[IO.Path]::GetExtension($fichier).ToLower()]
    if (-not $type) { $type = 'application/octet-stream' }
    Repondre $ctx 200 $type ([IO.File]::ReadAllBytes($fichier))
  } catch {
    try { RepondreJson $ctx @{ ok = $false; erreur = "$_" } 500 } catch { }
  }
}
