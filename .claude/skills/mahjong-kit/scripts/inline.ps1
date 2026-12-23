# mahjong-kit：HTML の中の <script data-mj="engine"> / <script data-mj="tiles"> / <script data-mj="profile"> / <script data-mj="furigana"> に最新の assets を流し込む
# 何度実行しても同じ結果になる（中身を置き換えるだけ）。Node がない Windows でも動く。
#   powershell -ExecutionPolicy Bypass -File inline.ps1 path\to\index.html
param([Parameter(Mandatory = $true)][string]$Html)
$kit = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
$text = [IO.File]::ReadAllText((Resolve-Path $Html), $utf8)
$found = 0
foreach ($name in @('engine', 'tiles', 'profile', 'furigana')) {
  $code = [IO.File]::ReadAllText((Join-Path $kit "assets\$name.js"), $utf8)
  $pattern = '(<script data-mj="' + $name + '">)[\s\S]*?(</script>)'
  if ([regex]::IsMatch($text, $pattern)) {
    $found++
    $text = [regex]::Replace($text, $pattern, { param($m) $m.Groups[1].Value + "`n" + $code + "`n" + $m.Groups[2].Value }, 1)
    Write-Output "inlined $name.js"
  }
}
if ($found -eq 0) { Write-Error 'no <script data-mj="engine"> or <script data-mj="tiles"> marker found'; exit 1 }
[IO.File]::WriteAllText((Resolve-Path $Html), $text, $utf8)
