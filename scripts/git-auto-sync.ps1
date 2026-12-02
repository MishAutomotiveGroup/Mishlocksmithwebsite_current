$ErrorActionPreference = 'Stop'
$env:GIT_TERMINAL_PROMPT = '0'
$env:GCM_INTERACTIVE = 'Never'
$repo = Split-Path -Parent $PSScriptRoot
$git = 'C:\Program Files\Git\cmd\git.exe'
Set-Location -LiteralPath $repo
$log = Join-Path $repo '.git\auto-sync.log'
$lock = $null
function Invoke-Git {
    param([string[]]$GitArgs)
    $ErrorActionPreference = 'Continue'
    $output = & $git @GitArgs 2>&1
    if ($LASTEXITCODE -ne 0) { throw "git $($GitArgs -join ' '): $output" }
    return $output
}
try {
    $lock = [System.IO.File]::Open((Join-Path $repo '.git\auto-sync.lock'), 'OpenOrCreate', 'ReadWrite', 'None')
    if ((Invoke-Git @('remote', 'get-url', 'origin')) -ne 'https://github.com/MishAutomotiveGroup/Mishlocksmithwebsite_current.git') { throw 'Unexpected origin; sync stopped.' }
    if ((Invoke-Git @('branch', '--show-current')) -ne 'main') { throw 'Sync only runs on main.' }
    foreach ($marker in @('MERGE_HEAD', 'rebase-merge', 'rebase-apply', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'index.lock')) {
        if (Test-Path -LiteralPath (Join-Path $repo ".git\$marker")) { throw 'Another Git operation needs attention.' }
    }
    Invoke-Git @('fetch', 'origin') | Out-Null
    $remote = Invoke-Git @('branch', '-r', '--list', 'origin/main')
    if ($remote) {
        & $git merge-base --is-ancestor origin/main HEAD
        if ($LASTEXITCODE -ne 0) {
            if (Invoke-Git @('status', '--porcelain')) { throw 'Remote changes and local edits need manual reconciliation.' }
            Invoke-Git @('merge', '--ff-only', 'origin/main') | Out-Null
        }
    }
    if (Invoke-Git @('status', '--porcelain')) {
        Invoke-Git @('add', '--all') | Out-Null
        Invoke-Git @('commit', '-m', "Auto-sync: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')") | Out-Null
    }
    Invoke-Git @('push', '--porcelain', '-u', 'origin', 'main') | Out-Null
    "$(Get-Date -Format o) Sync succeeded" | Add-Content -LiteralPath $log
} catch {
    "$(Get-Date -Format o) Sync stopped: $_" | Add-Content -LiteralPath $log
    exit 1
} finally {
    if ($lock) { $lock.Dispose() }
}
