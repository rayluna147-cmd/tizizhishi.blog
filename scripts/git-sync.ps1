param(
  [string]$Message = ""
)

$ErrorActionPreference = "Stop"

# Guarantee Git NEVER hangs waiting for interactive terminal or GUI prompts
$env:GIT_TERMINAL_PROMPT = "0"
$env:GCM_INTERACTIVE = "never"

$repoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
Push-Location $repoRoot

try {
  $status = git status --porcelain
  if (-not $status) {
    Write-Output "[git-sync] Working tree is clean. Nothing to commit."
    exit 0
  }

  if ([string]::IsNullOrWhiteSpace($Message)) {
    $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
    $Message = "chore: auto sync blog updates ($ts)"
  }

  git add -A
  git commit -m $Message
  if ($LASTEXITCODE -ne 0) {
    throw "git commit failed with exit code $LASTEXITCODE"
  }

  # Non-blocking push with low-speed timeout protection so it never hangs
  git -c credential.interactive=never -c http.lowSpeedLimit=1000 -c http.lowSpeedTime=20 push -u origin main
  if ($LASTEXITCODE -ne 0) {
    throw "git push failed with exit code $LASTEXITCODE (check GitHub auth or network proxy)"
  }

  Write-Output "[git-sync] Successfully committed and pushed to origin/main."
}
finally {
  Pop-Location
}
