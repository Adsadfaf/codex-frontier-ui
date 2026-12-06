$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "[1/3] Bundling CSS, JS, Saira font, and Endfield contours..."
node (Join-Path $root "scripts\build-assets.mjs")
if ($LASTEXITCODE -ne 0) { throw "Asset bundle failed" }

Write-Host "[2/3] Compiling Frontier-Codex-Setup.exe with Windows C# compiler..."
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
if (-not (Test-Path $csc)) { throw "csc.exe not found at $csc" }

$distDir = Join-Path $root "dist"
New-Item -ItemType Directory -Force -Path $distDir | Out-Null
$outExe = Join-Path $distDir "Frontier-Codex-Setup.exe"
$resJs = Join-Path $root "build\frontier-inject.js"
$srcCs = Join-Path $root "src\Program.cs"

& $csc /nologo /target:winexe /optimize+ /platform:x64 `
  /r:System.Web.Extensions.dll `
  /resource:"$resJs,frontier-inject.js" `
  /out:"$outExe" `
  "$srcCs"
if ($LASTEXITCODE -ne 0) { throw "csc compilation failed" }

Copy-Item (Join-Path $root "build\Saira-OFL.txt") (Join-Path $distDir "Saira-OFL.txt") -Force
Copy-Item (Join-Path $root "使用说明.md") (Join-Path $distDir "使用说明.md") -Force

Write-Host "[3/3] Packaging Codex-前沿工控-v1.9.10.zip..."
$zipPath = Join-Path $root "Codex-前沿工控-v1.9.10.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($distDir, $zipPath)

Get-Item $outExe, $zipPath | Select-Object Name, Length
