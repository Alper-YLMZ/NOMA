param(
    [Parameter(Mandatory)]
    [string] $SetupPath,
    [switch] $PurgeData
)

$ErrorActionPreference = 'Stop'
$setup = (Resolve-Path -LiteralPath $SetupPath).Path
$repoRoot = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $repoRoot 'package.json') -Raw | ConvertFrom-Json).version
$scratch = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([IO.Path]::DirectorySeparatorChar)
$target = Join-Path $scratch ('noma-release-check-' + [Guid]::NewGuid().ToString('N'))

$process = Start-Process -FilePath $setup -ArgumentList @('--silent', ('"' + $target + '"'), '--no-shortcut') -WindowStyle Hidden -PassThru -Wait
if ($process.ExitCode -ne 0) { throw "Setup failed ($($process.ExitCode))." }

$app = Join-Path $target 'NOMA.exe'
$uninstaller = Join-Path $target 'Uninstall.exe'
$sentinel = Join-Path $target 'data/release-check.txt'
$otherFile = Join-Path $target 'keep-outside-data.txt'
$registration = $null

try {
    if ((Get-Item -LiteralPath $app).VersionInfo.FileVersion -ne "$version.0") {
        throw 'Installed executable version differs from package.json.'
    }

    $registration = Get-ChildItem 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall' |
        ForEach-Object { Get-ItemProperty -LiteralPath $_.PSPath } |
        Where-Object InstallLocation -eq $target
    if (!$registration -or $registration.DisplayVersion -ne $version) {
        throw 'Windows uninstall registration is missing or incorrect.'
    }
    $startMenu = [Environment]::GetFolderPath([Environment+SpecialFolder]::Programs)
    $shell = New-Object -ComObject WScript.Shell
    $shortcuts = Get-ChildItem -LiteralPath $startMenu -Directory -Filter 'NOMA *' |
        ForEach-Object { Join-Path $_.FullName 'NOMA.lnk' } |
        Where-Object { (Test-Path -LiteralPath $_) -and $shell.CreateShortcut($_).TargetPath -eq $app }
    if (!$shortcuts) {
        throw 'The Start menu shortcut does not launch the tested installation.'
    }

    & (Join-Path $target 'runtime/python.exe') -c "import psutil, PIL, backend.server"
    if ($LASTEXITCODE -ne 0) { throw 'Packaged Python runtime cannot import the app.' }

    New-Item -ItemType Directory -Path (Split-Path -Parent $sentinel) -Force | Out-Null
    [IO.File]::WriteAllText($sentinel, 'Preserved by the uninstaller.')
    [IO.File]::WriteAllText($otherFile, 'An unrelated file.')
} finally {
    $args = @('--silent')
    if ($PurgeData) { $args += '--purge-data' }
    $process = Start-Process -FilePath $uninstaller -ArgumentList $args -WindowStyle Hidden -PassThru -Wait
    if ($process.ExitCode -ne 0) { throw "Uninstall failed ($($process.ExitCode))." }
}

if ((Test-Path -LiteralPath $app) -or (Test-Path -LiteralPath $registration.PSPath)) {
    throw 'Uninstall did not remove the registered app.'
}
if (!(Test-Path -LiteralPath $otherFile)) {
    throw 'Uninstall removed a file outside the program and data directories.'
}
if ($PurgeData -and (Test-Path -LiteralPath (Split-Path -Parent $sentinel))) {
    throw 'Explicit purge did not remove the data directory.'
}
if (!$PurgeData -and !(Test-Path -LiteralPath $sentinel)) {
    throw 'Default uninstall did not preserve user data.'
}
Write-Output "Windows package $version passed installation, runtime and uninstall checks (purge: $PurgeData)."
