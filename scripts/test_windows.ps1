$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
$testRoot = Join-Path $repoRoot ('validation/windows-transaction-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $testRoot | Out-Null
$compiler = Join-Path $env:SystemRoot 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$executable = Join-Path $testRoot 'InstallTransactionTests.exe'
& $compiler /nologo /codepage:65001 /target:exe "/out:$executable" /reference:System.Web.Extensions.dll (Join-Path $repoRoot 'tests/InstallTransactionTests.cs') (Join-Path $repoRoot 'setup/InstallSupport.cs') (Join-Path $repoRoot 'setup/UiLanguage.cs')
if ($LASTEXITCODE -ne 0) { throw 'Compilation des tests Windows impossible.' }
& $executable (Join-Path $testRoot 'fixtures')
if ($LASTEXITCODE -ne 0) { throw 'Échec du test de restauration.' }
