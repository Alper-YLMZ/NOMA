param(
    [Parameter(Mandatory)]
    [string] $SetupPath,
    [string] $PreviousSetupPath,
    [switch] $PurgeData
)

$ErrorActionPreference = 'Stop'
$setup = (Resolve-Path -LiteralPath $SetupPath).Path
$repoRoot = Split-Path -Parent $PSScriptRoot
$version = (Get-Content -LiteralPath (Join-Path $repoRoot 'package.json') -Raw | ConvertFrom-Json).version
$scratch = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([IO.Path]::DirectorySeparatorChar)
$target = Join-Path $scratch ('noma-release-check-' + [Guid]::NewGuid().ToString('N'))

if (!$PurgeData) {
    $compiler = Join-Path $env:SystemRoot 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
    $layout = Join-Path $scratch ('noma-setup-layout-' + [Guid]::NewGuid().ToString('N') + '.exe')
    try {
        $manifest = Join-Path $repoRoot 'setup/app.manifest'
        & $compiler /nologo /codepage:65001 /target:exe "/out:$layout" "/win32manifest:$manifest" /reference:System.Drawing.dll /reference:System.Windows.Forms.dll (Join-Path $repoRoot 'tests/SetupLayoutTests.cs')
        if ($LASTEXITCODE -ne 0) { throw 'Could not compile installer layout checks.' }
        & $layout $setup
        if ($LASTEXITCODE -ne 0) { throw 'Installer layout checks failed.' }
    } finally {
        if (Test-Path -LiteralPath $layout -PathType Leaf) { Remove-Item -LiteralPath $layout }
    }
}

if ($PreviousSetupPath) {
    $oldSetup = (Resolve-Path -LiteralPath $PreviousSetupPath).Path
    $old = Start-Process -FilePath $oldSetup -ArgumentList @('--silent', ('"' + $target + '"'), '--no-shortcut') -WindowStyle Hidden -PassThru -Wait
    if ($old.ExitCode -ne 0) { throw 'Previous test installation failed.' }
    $data = Join-Path $target 'data'
    New-Item -ItemType Directory -Force -Path $data | Out-Null
    [IO.File]::WriteAllText((Join-Path $data 'ui-language.txt'), 'en', [Text.Encoding]::ASCII)
    & (Join-Path $target 'runtime/python.exe') -c "from pathlib import Path; import sys; from backend.storage import Storage; from backend.studio import Studio; p=Path(sys.argv[1]); s=Storage(p/'noma.sqlite3'); s.save_chat({'messages':[{'role':'user','content':'Migration fixture'}]}); s.set('usage','documents'); Studio(p/'studio.sqlite3').create('Migration fixture'); (p/'models').mkdir(exist_ok=True); (p/'models'/'fixture.gguf').write_bytes(b'NOMA fixture')" $data
    if ($LASTEXITCODE -ne 0) { throw 'Could not seed previous data.' }
}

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

    $shellApp = New-Object -ComObject Shell.Application
    foreach ($linkPath in $shortcuts) {
        $folder = $shellApp.NameSpace((Split-Path -Parent $linkPath))
        $item = $folder.ParseName((Split-Path -Leaf $linkPath))
        if ($item.ExtendedProperty('System.AppUserModel.ID') -ne 'NOMA.Desktop') {
            throw 'The shortcut identity differs from the native window.'
        }
    }

    & (Join-Path $target 'runtime/python.exe') -c "import psutil, PIL, backend.server"
    if ($LASTEXITCODE -ne 0) { throw 'Packaged Python runtime cannot import the app.' }

    & (Join-Path $target 'runtime/python.exe') (Join-Path $PSScriptRoot 'check_installed_app.py') $app
    if ($LASTEXITCODE -ne 0) { throw 'Installed first-run or shutdown check failed.' }

    if ($PreviousSetupPath) {
        if ([IO.File]::ReadAllText((Join-Path $target 'data/ui-language.txt')) -cne 'en') {
            throw 'The Windows update did not preserve the UI language.'
        }
        & (Join-Path $target 'runtime/python.exe') -c "from pathlib import Path; import sys; from backend.storage import Storage; from backend.studio import Studio; p=Path(sys.argv[1]); s=Storage(p/'noma.sqlite3'); assert s.get('usage')=='documents'; assert s.chat(s.chats()[0]['id'])['messages'][0]['content']=='Migration fixture'; assert Studio(p/'studio.sqlite3').list()[0]['title']=='Migration fixture'; assert (p/'models'/'fixture.gguf').read_bytes()==b'NOMA fixture'" (Join-Path $target 'data')
        if ($LASTEXITCODE -ne 0) { throw 'Previous data did not survive the upgrade.' }
    }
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
