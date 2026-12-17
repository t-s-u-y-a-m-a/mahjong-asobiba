# mahjong-kit：エンジンのテストを Node なしで実行する（Windows 標準の Edge をヘッドレスで使う）
#   powershell -ExecutionPolicy Bypass -File run_tests.ps1
#   powershell -ExecutionPolicy Bypass -File run_tests.ps1 -Quiz ..\..\mahjong-yaku-quiz\index.html   # 役当てクイズ全問と照合
#   powershell -ExecutionPolicy Bypass -File run_tests.ps1 -Questions my-questions.js                 # 手書きの問題配列（QUESTIONS 形式）を照合
# 終了コード：0 = 全部成功、1 = 失敗あり
param([string]$Quiz, [string]$Questions)
$kit = Split-Path -Parent $PSScriptRoot
$utf8 = New-Object System.Text.UTF8Encoding($false)
$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { Write-Error 'Microsoft Edge が見つかりません。scripts/test_engine.html をブラウザで開いてください。'; exit 1 }

$quizText = ''
if ($Quiz) {
  $html = [IO.File]::ReadAllText((Resolve-Path $Quiz), $utf8)
  $m = [regex]::Match($html, 'const QUESTIONS = \[[\s\S]*?\n\];')
  if (-not $m.Success) { Write-Error 'QUESTIONS が見つかりません'; exit 1 }
  $quizText = $m.Value
}
if ($Questions) {
  $q = [IO.File]::ReadAllText((Resolve-Path $Questions), $utf8).Trim()
  if ($q -notmatch '^const QUESTIONS') { $q = "const QUESTIONS = [`n" + ($q -replace '^\[', '' -replace '\];?$', '') + "`n];" }
  $quizText = $q
}
$page = "<!doctype html><meta charset=`"utf-8`"><pre id=`"out`"></pre><script type=`"text/plain`" id=`"quiz`">" + $quizText + "</script><script>" +
  [IO.File]::ReadAllText((Join-Path $kit 'assets\engine.js'), $utf8) +
  "</script><script>var q=document.getElementById('quiz').textContent; if(q) globalThis.MJ_QUIZ_HTML=q;</script><script>" +
  [IO.File]::ReadAllText((Join-Path $kit 'scripts\test_engine.js'), $utf8) +
  "</script><script>document.getElementById('out').textContent = (typeof MJ_TEST_RESULT!=='undefined' && MJ_TEST_RESULT) ? MJ_TEST_RESULT.log : 'ERROR: test script failed to run';</script>"
$tmp = Join-Path $env:TEMP ('mjkit-test-' + [guid]::NewGuid().ToString('N') + '.html')
[IO.File]::WriteAllText($tmp, $page, $utf8)
$profile = Join-Path $env:TEMP 'mjkit-edge'
$dom = & $edge --headless=new --disable-gpu --no-first-run --user-data-dir="$profile" --virtual-time-budget=10000 --dump-dom ('file:///' + ($tmp -replace '\\', '/')) 2>$null | Out-String
Remove-Item $tmp -ErrorAction SilentlyContinue
$m = [regex]::Match($dom, '<pre id="out">([\s\S]*?)</pre>')
if (-not $m.Success) { Write-Error 'テスト結果を読み取れませんでした'; exit 1 }
$text = [System.Net.WebUtility]::HtmlDecode($m.Groups[1].Value)
Write-Output $text
if ($text -match ' 0 件失敗') { exit 0 } else { exit 1 }
