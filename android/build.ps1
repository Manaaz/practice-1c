param(
    [string]$Sdk = $env:ANDROID_SDK_ROOT,
    [string]$Jdk = $env:JAVA_HOME,
    [string]$KeyStore
)

$ErrorActionPreference = 'Stop'
if (!$Sdk) { $Sdk = $env:ANDROID_HOME }
if (!$Sdk) { $Sdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk' }
if (!$Jdk) { throw 'Укажите путь к JDK 17 параметром -Jdk или в JAVA_HOME.' }
$Sdk = (Resolve-Path -LiteralPath $Sdk).Path
$Jdk = (Resolve-Path -LiteralPath $Jdk).Path
$env:JAVA_HOME = $Jdk

$tools = Join-Path $Sdk 'build-tools\34.0.0'
$platform = Join-Path $Sdk 'platforms\android-34\android.jar'
if (!(Test-Path -LiteralPath $platform -PathType Leaf) -or !(Test-Path -LiteralPath (Join-Path $tools 'aapt2.exe'))) {
    throw 'Установите Android SDK Platform 34 и Build Tools 34.0.0.'
}
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$output = Join-Path $root '1C-Practice.apk'
$workspace = Join-Path $PSScriptRoot '.build'
New-Item -ItemType Directory -Force -Path $workspace | Out-Null
if (!$KeyStore) {
    $hostDebug = Join-Path $env:USERPROFILE '.android\debug.keystore'
    $KeyStore = if (Test-Path -LiteralPath $hostDebug) { $hostDebug } else { Join-Path $workspace 'debug.keystore' }
}
if (!(Test-Path -LiteralPath $KeyStore)) {
    & (Join-Path $Jdk 'bin\keytool.exe') -genkeypair -keystore $KeyStore -storepass android -alias androiddebugkey -keypass android -dname 'CN=Android Debug,O=Android,C=US' -keyalg RSA -keysize 2048 -validity 10000
    if ($LASTEXITCODE -ne 0) { throw 'Не удалось создать ключ для локальной сборки.' }
}
$KeyStore = (Resolve-Path -LiteralPath $KeyStore).Path
$run = Join-Path $workspace ('run-' + [Guid]::NewGuid().ToString('N'))
$web = Join-Path $run 'assets\web'
$classes = Join-Path $run 'classes'
$dex = Join-Path $run 'dex'
New-Item -ItemType Directory -Force -Path $web,$classes,$dex | Out-Null

function Run-Tool([string]$Bin, [string[]]$Arguments) {
    & $Bin @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$([IO.Path]::GetFileName($Bin)) завершился с кодом $LASTEXITCODE." }
}

try {
    $assets = @('index.html','style.css','app.mjs','engine.mjs','editor.mjs','view.mjs','screens.mjs','bank.json','hero.webp','practice.ico','source.pdf')
    foreach ($asset in $assets) {
        Copy-Item -LiteralPath (Join-Path $root $asset) -Destination $web
    }
    $bundle = Join-Path $run 'web.zip'
    [IO.Compression.ZipFile]::CreateFromDirectory($web,$bundle,[IO.Compression.CompressionLevel]::Optimal,$false)
    $encoded = [Convert]::ToBase64String([IO.File]::ReadAllBytes($bundle))
    $sourceLines = for ($offset=0; $offset -lt $encoded.Length; $offset += 16000) {
        '        "' + $encoded.Substring($offset,[Math]::Min(16000,$encoded.Length-$offset)) + '",'
    }
    $blob = Join-Path $run 'BundledBytes.java'
    $fileHeader = 'package ru.practice1c.trainer; final class BundledBytes { static final String[] CHUNKS = {'
    $fileFooter = '}; private BundledBytes() { } }'
    [IO.File]::WriteAllLines($blob,(@($fileHeader) + $sourceLines + $fileFooter),[Text.Encoding]::ASCII)
    $compiledResources = Join-Path $run 'resources.zip'
    $javaClasses = Join-Path $run 'classes.jar'
    $unsigned = Join-Path $run 'unsigned.apk'
    $aligned = Join-Path $run 'aligned.apk'
    $signed = Join-Path $run 'signed.apk'
    $sources = Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'src') -Filter '*.java' -File | Select-Object -ExpandProperty FullName

    Run-Tool (Join-Path $tools 'aapt2.exe') @('compile','--dir',(Join-Path $PSScriptRoot 'res'),'-o',$compiledResources)
    Run-Tool (Join-Path $tools 'aapt2.exe') @('link','-I',$platform,'--manifest',(Join-Path $PSScriptRoot 'AndroidManifest.xml'),'-o',$unsigned,$compiledResources)
    Run-Tool (Join-Path $Jdk 'bin\javac.exe') (@('-encoding','UTF-8','--release','11','-classpath',$platform,'-d',$classes) + $sources + $blob)
    Run-Tool (Join-Path $Jdk 'bin\jar.exe') @('cf',$javaClasses,'-C',$classes,'.')
    Run-Tool (Join-Path $tools 'd8.bat') @('--min-api','26','--lib',$platform,'--output',$dex,$javaClasses)
    Push-Location -LiteralPath $dex
    try { Run-Tool (Join-Path $tools 'aapt.exe') @('add',$unsigned,'classes.dex') }
    finally { Pop-Location }
    Run-Tool (Join-Path $tools 'zipalign.exe') @('-f','4',$unsigned,$aligned)

    Run-Tool (Join-Path $tools 'apksigner.bat') @('sign','--ks',$KeyStore,'--ks-key-alias','androiddebugkey','--ks-pass','pass:android','--key-pass','pass:android','--out',$signed,$aligned)
    Run-Tool (Join-Path $tools 'apksigner.bat') @('verify','--verbose',$signed)
    Run-Tool (Join-Path $tools 'zipalign.exe') @('-c','4',$signed)
    Copy-Item -LiteralPath $signed -Destination $output -Force
    Get-Item -LiteralPath $output | Select-Object Name,Length
}
finally {
    if (Test-Path -LiteralPath $run) {
        $resolvedRun = (Resolve-Path -LiteralPath $run).Path
        $expectedParent = (Resolve-Path -LiteralPath $workspace).Path
        if ([IO.Path]::GetDirectoryName($resolvedRun) -eq $expectedParent) {
            Remove-Item -LiteralPath $resolvedRun -Recurse -Force
        }
    }
}
