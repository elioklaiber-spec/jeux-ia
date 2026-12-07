# Publie le site "Jeux IA" sur GitHub Pages et met Frostline.zip dans la release.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
git add -A
git commit -m "Mise à jour du site" 2>$null
git push
$zip = Join-Path $PSScriptRoot 'release\Frostline.zip'
if (Test-Path $zip) {
  $tag = (gh release list --limit 1 --json tagName --jq '.[0].tagName')
  if ($tag) { gh release upload $tag $zip --clobber } else { gh release create v1 $zip --title 'Jeux IA' --notes 'Jeux Windows à télécharger.' }
}
Write-Host 'Publié : https://elioklaiber-spec.github.io/jeux-ia/' -ForegroundColor Green
