[CmdletBinding(SupportsShouldProcess)]
param(
  [string]$CommitMessage,
  [switch]$Commit,
  [switch]$Push
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest

function Invoke-Checked {
  param([Parameter(Mandatory)][string]$Command)
  Write-Host "> $Command"
  Invoke-Expression $Command
  if ($LASTEXITCODE -ne 0) {
    throw "Command failed with exit code $LASTEXITCODE: $Command"
  }
}

$repoRoot = (git rev-parse --show-toplevel).Trim()
if (-not $repoRoot) { throw "Run this script inside the Git repository." }
Set-Location -LiteralPath $repoRoot

$expectedRemote = "https://github.com/ZAMCOD3R/ai-comic-builder.git"
$actualRemote = (git remote get-url origin).Trim()
if ($actualRemote -ne $expectedRemote) {
  throw "Refusing to sync an unexpected origin: $actualRemote"
}

Invoke-Checked "pnpm install --frozen-lockfile"
Invoke-Checked "pnpm audit --prod --audit-level=high"
Invoke-Checked "pnpm test"
Invoke-Checked "pnpm exec tsc --noEmit"
Invoke-Checked "pnpm lint"
$env:DISABLE_STANDALONE = "1"
Invoke-Checked "pnpm build"

if (-not $Commit -and -not $Push) {
  Write-Host "Validation passed. No commit or push was requested."
  git status --short
  exit 0
}

if ($Commit) {
  if ([string]::IsNullOrWhiteSpace($CommitMessage)) {
    throw "-Commit requires a non-empty -CommitMessage."
  }

  Invoke-Checked "git add --all"

  $staged = @(git diff --cached --name-only)
  $forbidden = @($staged | Where-Object {
    $_ -match '(^|/)(\.env($|\.)|node_modules|\.next|data|uploads|test-results|playwright-report|coverage|dist|build|out)(/|$)' -or
    $_ -match '\.(db|sqlite|sqlite3)$'
  })
  if ($forbidden.Count -gt 0) {
    throw "Forbidden staged paths detected: $($forbidden -join ', ')"
  }

  $secretPattern = '(AIza[0-9A-Za-z_-]{30,}|sk-[0-9A-Za-z]{20,}|gh[pousr]_[0-9A-Za-z]{20,}|github_pat_[0-9A-Za-z_]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[0-9A-Za-z-]{10,}|-----BEGIN (RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----|https?://[^\s/:]+:[^\s/@]+@)'
  $secretFiles = @(git grep --cached -I -l -E $secretPattern 2>$null)
  if ($secretFiles.Count -gt 0) {
    throw "Potential credential patterns detected in staged files: $($secretFiles -join ', ')"
  }

  Invoke-Checked "git diff --cached --check"
  Invoke-Checked "git commit -m `"$CommitMessage`""
}

if ($Push) {
  if ((git branch --show-current).Trim() -ne "main") {
    throw "Only the main branch may be pushed by this script."
  }
  if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    throw "GitHub CLI is required to verify private visibility before pushing."
  }

  $visibility = (gh repo view ZAMCOD3R/ai-comic-builder --json visibility --jq .visibility).Trim()
  if ($LASTEXITCODE -ne 0 -or $visibility -ne "PRIVATE") {
    throw "Repository visibility is not verified as PRIVATE. Push blocked."
  }

  Invoke-Checked "git fetch origin main"
  git merge-base --is-ancestor origin/main HEAD
  if ($LASTEXITCODE -ne 0) {
    throw "Local main does not fast-forward origin/main. Resolve divergence without force-pushing."
  }
  Invoke-Checked "git push origin main"
}
