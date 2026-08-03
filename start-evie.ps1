$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$nodeCommand = Get-Command node -ErrorAction SilentlyContinue

if ($nodeCommand) {
  $node = $nodeCommand.Source
} else {
  $candidate = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"
  if (-not (Test-Path $candidate)) {
    throw "Node.js was not found. Install Node.js or run this from Codex with the bundled runtime available."
  }
  $node = $candidate
}

Set-Location $scriptDir
& $node server.js
