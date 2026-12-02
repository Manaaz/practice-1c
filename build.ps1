$ErrorActionPreference = 'Stop'
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
if (!(Test-Path -LiteralPath $compiler)) {
    $compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework\v4.0.30319\csc.exe'
}
if (!(Test-Path -LiteralPath $compiler)) {
    throw 'Для сборки нужен компилятор .NET Framework 4.x.'
}

$stage = Join-Path $PSScriptRoot ('.windows-build-' + [Guid]::NewGuid().ToString('N'))
$build = Join-Path $stage '1C-Practice.exe'
$output = Join-Path $PSScriptRoot '1C-Practice.exe'
$retired = Join-Path $stage 'previous.exe'
New-Item -ItemType Directory -Path $stage | Out-Null
Push-Location -LiteralPath $PSScriptRoot
try {
    $files = @('index.html', 'style.css', 'app.mjs', 'engine.mjs', 'editor.mjs', 'view.mjs', 'screens.mjs', 'bank.json', 'hero.webp', 'practice.ico', 'source.pdf')
    $resources = foreach ($file in $files) {
        if (!(Test-Path -LiteralPath $file -PathType Leaf)) { throw "Отсутствует ресурс $file" }
        "/resource:$file,$file"
    }
    & $compiler /nologo /target:winexe /platform:anycpu /optimize+ /codepage:65001 /win32icon:practice.ico "/out:$build" /reference:System.Windows.Forms.dll /reference:System.Drawing.dll @resources Launcher.cs
    if ($LASTEXITCODE -ne 0) { throw "Не удалось собрать 1C-Practice.exe ($LASTEXITCODE)." }
    $hadPrevious = Test-Path -LiteralPath $output
    if ($hadPrevious) { [IO.File]::Move($output,$retired) }
    try { [IO.File]::Move($build,$output) }
    catch {
        if ($hadPrevious) { [IO.File]::Move($retired,$output) }
        throw
    }
    if ($hadPrevious) { Remove-Item -LiteralPath $retired -ErrorAction SilentlyContinue }
    Get-Item -LiteralPath $output | Select-Object Name, Length
}
finally {
    Pop-Location
    if (Test-Path -LiteralPath $build) { Remove-Item -LiteralPath $build }
    if (!(Get-ChildItem -LiteralPath $stage -Force | Select-Object -First 1)) { Remove-Item -LiteralPath $stage }
}
