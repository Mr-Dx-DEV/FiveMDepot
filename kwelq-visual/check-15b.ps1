# Read-only consistency check for this particular four-host checkpoint.
# Local pin only. Independent reviewers must establish their own trusted baseline.
[CmdletBinding()]
param([Parameter(Mandatory=$true)][string]$Workspace)
$ErrorActionPreference = 'Stop'
$pin = '5c814cd7bfafde8dd08ec2d28218102d0cfc4a5ac02d4033e178c24fd1c80174'
function Assert-ReleaseEntry([string]$Path, [bool]$Directory) {
    $entry = Get-Item -LiteralPath $Path -Force
    if ($entry.PSIsContainer -ne $Directory -or ($entry.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        throw 'Unexpected file type or link'
    }
}
function Assert-ReleaseHash([string]$Path, [string]$Expected) {
    Assert-ReleaseEntry $Path $false
    if ((Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash -ne $Expected) {
        throw 'Release digest mismatch'
    }
}
function Assert-ReleaseTree([string]$Base, $Ledger) {
    $set = [System.Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
    foreach ($file in $Ledger.PSObject.Properties) {
        $parts = $file.Name.Split('/')
        $relative = ''
        foreach ($part in $parts) {
            if ($part -notmatch '^[a-zA-Z0-9_.-]+$' -or $part -in @('.', '..')) { throw 'Invalid path' }
            if ($relative) { $relative += '/' }
            $relative += $part
            [void]$set.Add($relative)
        }
    }
    $queue = [System.Collections.Generic.Queue[string]]::new()
    $queue.Enqueue('')
    while ($queue.Count) {
        $prefix = $queue.Dequeue()
        $dir = Join-Path $Base $prefix
        Assert-ReleaseEntry $dir $true
        foreach ($item in Get-ChildItem -LiteralPath $dir -Force) {
            $key = $prefix + $item.Name
            if (-not $set.Remove($key)) { throw 'Unlisted item' }
            if ($item.PSIsContainer) { $queue.Enqueue($key + '/') }
        }
    }
    if ($set.Count) { throw 'Missing entries' }
    foreach ($file in $Ledger.PSObject.Properties) {
        Assert-ReleaseHash (Join-Path $Base $file.Name) $file.Value
    }
    Write-Output ("Verified {0} files in {1}" -f @($Ledger.PSObject.Properties).Count, $Base)
}
Assert-ReleaseEntry $Workspace $true
$index = Join-Path $Workspace 'release-manifest.json'
Assert-ReleaseHash $index $pin
$manifest = Get-Content -LiteralPath $index -Raw -Encoding UTF8 | ConvertFrom-Json
$names = @(Get-ChildItem -LiteralPath $Workspace -Force -Name)
$expected = @('source','candidate','cloudflare-plan.json','routes.json','release-manifest.json','SHA256SUMS.txt')
if (Compare-Object -ReferenceObject $expected -DifferenceObject $names -CaseSensitive) { throw 'Unexpected workspace contents' }
$checksum = Join-Path $Workspace 'SHA256SUMS.txt'
Assert-ReleaseEntry $checksum $false
if ((Get-Content -LiteralPath $checksum -Raw).Trim() -cne "$pin  release-manifest.json") { throw 'Checksum record differs' }
foreach ($file in $manifest.evidence.PSObject.Properties) {
    Assert-ReleaseHash (Join-Path $Workspace $file.Name) $file.Value
}
Assert-ReleaseTree (Join-Path $Workspace 'source') $manifest.source
Assert-ReleaseTree (Join-Path $Workspace 'candidate') $manifest.candidate
Write-Output 'Local checkpoint matches. Release remains on hold.'
