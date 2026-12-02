$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Join-Path $PSScriptRoot '..'
$engine = Join-Path $root 'src-tauri/engine'
New-Item -ItemType Directory -Force -Path $engine | Out-Null
function Get-VerifiedFile($uri, $destination, $expectedHash) {
    if ($expectedHash -notmatch '^[a-fA-F0-9]{64}$') { throw 'Missing or invalid SHA-256 checksum.' }
    Invoke-WebRequest -Uri $uri -OutFile $destination
    $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $destination).Hash
    if ($actual -ine $expectedHash) {
        Remove-Item -LiteralPath $destination -Force
        throw "SHA-256 mismatch for $destination"
    }
}
$ytVersion = '2026.11.23'
$ytRelease = "https://github.com/yt-dlp/yt-dlp/releases/download/$ytVersion"
$ytExe = Join-Path $engine 'yt-dlp.exe'
Get-VerifiedFile "$ytRelease/yt-dlp.exe" $ytExe '622ed48023cac1daa52a3bf3a6ac38f03514de214b5f0fa069389fd0f6d17e5c'
$nodeVersion = '22.23.5'
$nodeBase = "https://nodejs.org/dist/v$nodeVersion"
$checksums = (Invoke-WebRequest -Uri "$nodeBase/SHASUMS256.txt").Content
$nodeLine = ($checksums -split '\r?\n' | Where-Object { $_ -match '^[a-fA-F0-9]{64}\s+\*?win-x64/node\.exe\s*$' } | Select-Object -First 1)
if (!$nodeLine) { throw 'Published Windows x64 Node.js checksum was not found.' }
$nodeHash = ($nodeLine -split '\s+')[0]
$nodeExe = Join-Path $engine 'node.exe'
Get-VerifiedFile "$nodeBase/win-x64/node.exe" $nodeExe $nodeHash
$source = 'https://raw.githubusercontent.com/yt-dlp/yt-dlp/6f73a8d1664a58cdef8c25f01ffb5ab9cf730408'
Invoke-WebRequest -Uri "$source/LICENSE" -OutFile (Join-Path $engine 'yt-dlp-LICENSE.txt')
Invoke-WebRequest -Uri "$source/THIRD_PARTY_LICENSES.txt" -OutFile (Join-Path $engine 'yt-dlp-THIRD_PARTY_LICENSES.txt')
Invoke-WebRequest -Uri "https://raw.githubusercontent.com/nodejs/node/v$nodeVersion/LICENSE" -OutFile (Join-Path $engine 'node-LICENSE.txt')
$actualYt = (& $ytExe --version | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or $actualYt -ne $ytVersion) { throw "Unexpected yt-dlp version: $actualYt" }
$actualNode = (& $nodeExe --version | Out-String).Trim()
if ($LASTEXITCODE -ne 0 -or $actualNode -ne "v$nodeVersion") { throw "Unexpected Node version: $actualNode" }
Write-Host "Verified native engine versions: yt-dlp $actualYt; Node.js $actualNode"
