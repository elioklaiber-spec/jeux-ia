# Construit le site "Jeux IA" à partir des dossiers des jeux.
# À relancer après chaque mise à jour d'un jeu :  clic droit → Exécuter avec PowerShell
# (ou dans un terminal :  powershell -ExecutionPolicy Bypass -File construire-site.ps1)

$ErrorActionPreference = 'Stop'
$racine = $PSScriptRoot
$site   = Join-Path $racine 'docs'      # le site publié (GitHub Pages sert ce dossier)
$release = Join-Path $racine 'release'  # gros fichiers envoyés en « release » GitHub (pas dans le site)
$jeux   = Join-Path $site 'jeux'
$dl     = Join-Path $site 'telechargements'
$tmp    = Join-Path $env:TEMP 'jeux-ia-construction'

# Emplacement de chaque jeu sur ce PC
$FROSTLINE = 'C:\Users\Admin\Documents\Frostline'
$ECHECS    = Join-Path $FROSTLINE 'echecs-4-joueurs'
$AUBEVAL   = Join-Path $FROSTLINE 'index.html'
$CRUISE    = 'C:\Users\Admin\Downloads\CruiseLineManager'
$FROSTEXE  = Join-Path $FROSTLINE 'Build\Windows'

function Nouveau($d) { if (Test-Path $d) { Remove-Item $d -Recurse -Force }; New-Item -ItemType Directory -Force $d | Out-Null }
function Zip($source, $zip) {
  if (Test-Path $zip) { Remove-Item $zip -Force }
  Compress-Archive -Path $source -DestinationPath $zip -CompressionLevel Optimal
}
function Taille($f) {
  $o = (Get-Item $f).Length
  if ($o -ge 1MB) { return ('{0:0} Mo' -f ($o / 1MB)) }
  return ('{0:0} Ko' -f [Math]::Max(1, $o / 1KB))
}

New-Item -ItemType Directory -Force $jeux, $dl, $release | Out-Null
$tailles = [ordered]@{}

# --- Échecs 1v1v1v1 ---
Write-Host 'Échecs 1v1v1v1'
Nouveau (Join-Path $jeux 'echecs')
Copy-Item (Join-Path $ECHECS 'index.html'), (Join-Path $ECHECS 'salon.js') (Join-Path $jeux 'echecs')
Nouveau "$tmp\echecs-4-joueurs"
Copy-Item (Join-Path $ECHECS '*') "$tmp\echecs-4-joueurs" -Exclude '.git', 'classement.json'
Zip "$tmp\echecs-4-joueurs" (Join-Path $dl 'echecs-4-joueurs.zip')
$tailles['echecs'] = Taille (Join-Path $dl 'echecs-4-joueurs.zip')

# --- Les Chroniques d'Aubeval (un seul fichier) ---
Write-Host "Les Chroniques d'Aubeval"
Nouveau (Join-Path $jeux 'aubeval')
Copy-Item $AUBEVAL (Join-Path $jeux 'aubeval\index.html')
Nouveau "$tmp\Chroniques-d-Aubeval"
Copy-Item $AUBEVAL "$tmp\Chroniques-d-Aubeval\Chroniques-d-Aubeval.html"
Zip "$tmp\Chroniques-d-Aubeval" (Join-Path $dl 'chroniques-d-aubeval.zip')
$tailles['aubeval'] = Taille (Join-Path $dl 'chroniques-d-aubeval.zip')

# --- Cruise Line Manager ---
Write-Host 'Cruise Line Manager'
Nouveau (Join-Path $jeux 'cruise-line-manager')
Copy-Item (Join-Path $CRUISE '*') (Join-Path $jeux 'cruise-line-manager')
Nouveau "$tmp\CruiseLineManager"
Copy-Item (Join-Path $CRUISE '*') "$tmp\CruiseLineManager"
Zip "$tmp\CruiseLineManager" (Join-Path $dl 'cruise-line-manager.zip')
$tailles['cruise'] = Taille (Join-Path $dl 'cruise-line-manager.zip')

# --- Frostline (Windows) : le jeu compilé, sans les fichiers de débogage ---
if (Test-Path (Join-Path $FROSTEXE 'Frostline.exe')) {
  Write-Host 'Frostline (Windows)'
  Nouveau "$tmp\Frostline"
  Get-ChildItem $FROSTEXE | Where-Object { $_.Name -notlike '*DoNotShip*' } | Copy-Item -Destination "$tmp\Frostline" -Recurse
  Zip "$tmp\Frostline" (Join-Path $release 'Frostline.zip')
  $tailles['frostline'] = Taille (Join-Path $release 'Frostline.zip')
} else { Write-Host 'Frostline.exe introuvable : compile le jeu dans Unity (menu Frostline → Build Windows Executable).' -ForegroundColor Yellow }

$tailles | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $dl 'tailles.json')
Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
Write-Host ''
Write-Host 'Site prêt dans :' $site -ForegroundColor Green
Write-Host 'Pour publier : publier.ps1 (envoie le site sur GitHub et Frostline.zip dans la release).'
$tailles.GetEnumerator() | ForEach-Object { Write-Host ('  {0}  {1}' -f $_.Value, $_.Key) }
